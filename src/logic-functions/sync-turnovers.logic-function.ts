import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineLogicFunction } from 'twenty-sdk/define';
import { jsonSchemaToInputSchema, type InputJsonSchema } from 'twenty-sdk/logic-function';

import { JobStatus, ServiceType } from 'src/constants/domain';
import { FN_SYNC_TURNOVERS_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import { parseIcs, turnoversFrom } from 'src/lib/ics';
import { addDaysToIsoDate, isoDateInZone, parseTimeOfDay, zonedWallTimeToUtc } from 'src/lib/time';
import { triggerParams } from 'src/lib/trigger-payload';

const DEFAULT_HORIZON_DAYS = 90;
const FETCH_TIMEOUT_MS = 15_000;
const MAX_FEED_BYTES = 2_000_000;

type LocationRow = {
  id: string;
  name?: string | null;
  bookingCalendarUrl?: string | null;
  turnoverStartTime?: string | null;
  turnoverMinutes?: number | null;
  clientId?: string | null;
};

type SyncSummary = {
  propertiesChecked: number;
  created: number;
  alreadyPresent: number;
  horizonThrough: string;
  perProperty: Array<{ property: string; created: number; existing: number; error?: string }>;
  errors: string[];
};

const inputSchema: InputJsonSchema = {
  type: 'object',
  properties: {
    horizonDays: {
      type: 'number',
      label: 'Days ahead',
      description: 'How far into the future to schedule turnovers. Defaults to 90.',
    },
    serviceLocationId: {
      type: 'string',
      label: 'Property',
      description: 'Sync one property only. Leave empty for all of them.',
    },
  },
};

/**
 * Turn short-term rental bookings into turnover cleans.
 *
 * Airbnb, VRBO and every channel manager publish an .ics feed of when a
 * property is occupied. The moment that matters is the **checkout**: a guest
 * leaves at ten and the next arrives at four, and whoever can guarantee that
 * window gets the work. Reading the feed means the schedule fills itself as
 * bookings appear, instead of someone re-reading a calendar every week and
 * eventually missing one.
 *
 * Nothing is written back to the booking platform — this only ever reads.
 *
 * De-duplication is by `occurrenceKey`, the same unique index the recurring
 * scheduler uses, so re-running is free and a booking that gets modified does
 * not produce a second visit.
 */
const handler = async (payload: unknown): Promise<SyncSummary> => {
  const params = triggerParams<{ horizonDays?: number; serviceLocationId?: string }>(payload);
  const client = new CoreApiClient();
  const timeZone = process.env.BUSINESS_TIMEZONE || 'America/New_York';

  const horizonDays =
    Number.isFinite(params.horizonDays) && Number(params.horizonDays) > 0
      ? Math.min(Number(params.horizonDays), 365)
      : DEFAULT_HORIZON_DAYS;

  const today = isoDateInZone(new Date(), timeZone);
  const horizonThrough = addDaysToIsoDate(today, horizonDays);

  const summary: SyncSummary = {
    propertiesChecked: 0,
    created: 0,
    alreadyPresent: 0,
    horizonThrough,
    perProperty: [],
    errors: [],
  };

  const { serviceLocations } = await client.query({
    serviceLocations: {
      __args: {
        filter: params.serviceLocationId
          ? { id: { eq: params.serviceLocationId } }
          : { isActive: { eq: true } },
        first: 200,
      },
      edges: {
        node: {
          id: true,
          name: true,
          bookingCalendarUrl: true,
          turnoverStartTime: true,
          turnoverMinutes: true,
          clientId: true,
        },
      },
    },
  });

  const locations = ((serviceLocations?.edges ?? []) as Array<{ node: LocationRow }>)
    .map((edge) => edge.node)
    .filter((location) => (location.bookingCalendarUrl ?? '').trim().length > 0);

  for (const location of locations) {
    summary.propertiesChecked += 1;

    const label = location.name ?? location.id;
    let created = 0;
    let existing = 0;

    try {
      const events = parseIcs(await fetchFeed(location.bookingCalendarUrl as string));

      const turnovers = turnoversFrom(events, { locationId: location.id, from: today }).filter(
        (turnover) => turnover.checkoutDate <= horizonThrough,
      );

      if (turnovers.length === 0) {
        summary.perProperty.push({ property: label, created: 0, existing: 0 });
        continue;
      }

      const known = await existingKeys(
        client,
        turnovers.map((turnover) => turnover.key),
      );

      const [hour, minute] = parseTimeOfDay(location.turnoverStartTime ?? '10:00');
      const minutes = location.turnoverMinutes ?? 180;

      for (const turnover of turnovers) {
        if (known.has(turnover.key)) {
          existing += 1;
          continue;
        }

        const start = zonedWallTimeToUtc(
          turnover.checkoutDate,
          `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
          timeZone,
        );

        await client.mutation({
          createCleaningJob: {
            __args: {
              data: {
                name: `Turnover — ${label} — ${turnover.checkoutDate}`,
                scheduledStart: start.toISOString(),
                scheduledEnd: new Date(start.getTime() + minutes * 60_000).toISOString(),
                status: JobStatus.SCHEDULED,
                serviceType: ServiceType.TURNOVER,
                durationMinutes: minutes,
                occurrenceKey: turnover.key,
                // Not a recurring instance: it came from a booking, not from a
                // plan, and the nightly generator must never think it owns it.
                isRecurringInstance: false,
                serviceLocationId: location.id,
                ...(location.clientId ? { clientId: location.clientId } : {}),
              },
            },
            id: true,
          },
        });

        created += 1;
      }

      summary.perProperty.push({ property: label, created, existing });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);

      summary.perProperty.push({ property: label, created, existing, error: message });
      summary.errors.push(`${label}: ${message}`);
    }

    summary.created += created;
    summary.alreadyPresent += existing;
  }

  return summary;
};

/**
 * Read a feed defensively.
 *
 * These URLs point at someone else's infrastructure and are pasted by hand.
 * A hung request, an HTML error page served with a 200, or a feed that is
 * somehow enormous all have to fail as one property's problem rather than as
 * the whole run's.
 */
const fetchFeed = async (url: string): Promise<string> => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(url.trim(), {
      signal: controller.signal,
      headers: { accept: 'text/calendar, text/plain' },
    });

    if (!response.ok) {
      throw new Error(`the calendar URL returned ${response.status}`);
    }

    const text = await response.text();

    if (text.length > MAX_FEED_BYTES) {
      throw new Error('the calendar is unexpectedly large; check the URL');
    }

    if (!text.includes('BEGIN:VCALENDAR')) {
      throw new Error('that URL did not return a calendar — check it ends in .ics');
    }

    return text;
  } finally {
    clearTimeout(timeout);
  }
};

/** Which of these turnovers are already on the board. */
const existingKeys = async (client: CoreApiClient, keys: string[]): Promise<Set<string>> => {
  const found = new Set<string>();

  for (let index = 0; index < keys.length; index += 50) {
    const { cleaningJobs } = await client.query({
      cleaningJobs: {
        __args: { filter: { occurrenceKey: { in: keys.slice(index, index + 50) } }, first: 50 },
        edges: { node: { occurrenceKey: true } },
      },
    });

    for (const edge of (cleaningJobs?.edges ?? []) as Array<{
      node: { occurrenceKey?: string | null };
    }>) {
      if (edge.node.occurrenceKey) {
        found.add(edge.node.occurrenceKey);
      }
    }
  }

  return found;
};

export default defineLogicFunction({
  universalIdentifier: FN_SYNC_TURNOVERS_UNIVERSAL_IDENTIFIER,
  name: 'sync-turnovers',
  description:
    'Read each property\'s Airbnb/VRBO booking calendar and put a turnover clean on the board ' +
    'for every checkout. Read-only against the booking platform; safe to run repeatedly.',
  timeoutSeconds: 120,
  handler,
  // Twice a day. Bookings appear and change through the day, and a same-day
  // cancellation is worth catching before a crew sets off.
  cronTriggerSettings: { pattern: '20 6,17 * * *' },
  toolTriggerSettings: { inputSchema },
  workflowActionTriggerSettings: {
    label: 'Sync Rental Turnovers',
    icon: 'IconCalendarShare',
    inputSchema: jsonSchemaToInputSchema(inputSchema),
    outputSchema: [
      {
        type: 'object',
        properties: {
          propertiesChecked: { type: 'number' },
          created: { type: 'number' },
          alreadyPresent: { type: 'number' },
        },
      },
    ],
  },
});
