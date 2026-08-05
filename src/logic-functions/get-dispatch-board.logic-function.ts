import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineLogicFunction } from 'twenty-sdk/define';
import type { RoutePayload } from 'twenty-sdk/logic-function';

import { FN_GET_DISPATCH_BOARD_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import { addDaysToIsoDate, formatTimeInZone, isoDateInZone } from 'src/lib/time';

const MAX_JOBS_PER_WINDOW = 500;

export type DispatchJob = {
  id: string;
  name: string;
  isoDate: string;
  startLabel: string;
  scheduledStart: string;
  scheduledEnd?: string | null;
  status: string;
  serviceType?: string | null;
  durationMinutes?: number | null;
  crewSize?: number | null;
  crewId?: string | null;
  locationId?: string | null;
  locationName?: string | null;
  addressLine?: string | null;
  entryMethod?: string | null;
  entryCode?: string | null;
  accessNotes?: string | null;
  pets?: string | null;
  clientName?: string | null;
  clientId?: string | null;
  clientNotes?: string | null;
};

export type DispatchCrew = {
  id: string;
  name: string;
  colorHex: string;
  capacityPerDay: number;
};

export type DispatchBoard = {
  timeZone: string;
  /** Today's date in the business's own timezone — see the note in the handler. */
  todayIsoDate: string;
  weekStart: string;
  days: string[];
  crews: DispatchCrew[];
  jobs: DispatchJob[];
  truncated: boolean;
};

/**
 * Everything the dispatch board needs for one week, in a single round trip.
 *
 * The board is assembled server-side rather than by the front component,
 * because front components run sandboxed in a Web Worker where a chatty query
 * pattern is both slow and awkward. One call, one shape, and the component
 * stays a pure rendering concern.
 */
const handler = async (event: RoutePayload): Promise<DispatchBoard> => {
  const client = new CoreApiClient();
  const timeZone = process.env.BUSINESS_TIMEZONE || 'America/New_York';

  const body = (event.body ?? {}) as { weekStart?: string; days?: number };
  const dayCount = clamp(Number(body.days) || 7, 1, 14);
  const weekStart = normaliseWeekStart(body.weekStart, timeZone);

  const days = Array.from({ length: dayCount }, (_, index) =>
    addDaysToIsoDate(weekStart, index),
  );
  const windowEnd = addDaysToIsoDate(weekStart, dayCount);

  // A day's worth of padding either side of the UTC window: a job at 8am in
  // Maine is 12:00 UTC, and one late in the evening rolls over to the next UTC
  // date. Filtering tightly on UTC would drop those from the edges of the week.
  const [{ cleaningJobs: jobs }, { crews }] = await Promise.all([
    client.query({
      cleaningJobs: {
        __args: {
          filter: {
            // Two single-operator filters combined with `and` — Twenty refuses
            // `{ gte, lte }` on one field with "must have exactly one operator".
            and: [
              { scheduledStart: { gte: `${addDaysToIsoDate(weekStart, -1)}T00:00:00.000Z` } },
              { scheduledStart: { lte: `${addDaysToIsoDate(windowEnd, 1)}T00:00:00.000Z` } },
            ],
          },
          first: MAX_JOBS_PER_WINDOW,
          orderBy: [{ scheduledStart: 'AscNullsLast' }],
        },
        edges: {
          node: {
            id: true,
            name: true,
            scheduledStart: true,
            scheduledEnd: true,
            status: true,
            serviceType: true,
            durationMinutes: true,
            crewSize: true,
            clientNotes: true,
            crewId: true,
            clientId: true,
            // One hop from the job, so this resolves. The nested Person under
            // serviceLocation does not — see the note there.
            client: { id: true, name: { firstName: true, lastName: true } },
            serviceLocationId: true,
            serviceLocation: {
              id: true,
              name: true,
              entryMethod: true,
              entryCode: true,
              accessNotes: true,
              pets: true,
              serviceAddress: {
                addressStreet1: true,
                addressCity: true,
                addressState: true,
                addressPostcode: true,
              },
              // Only the id, not the Person itself. Twenty resolves relations
              // one level deep, so `job → serviceLocation → client` comes back
              // null however it is asked for. This is the fallback for a job
              // created by hand against a property but with no client set on
              // the job itself; those names are looked up separately below.
              clientId: true,
            },
          },
        },
      },
    }),
    client.query({
      crews: {
        __args: { filter: { isActive: { eq: true } }, first: 50 },
        edges: { node: { id: true, name: true, colorHex: true, capacityPerDay: true } },
      },
    }),
  ]);

  const edges = jobs?.edges ?? [];
  const clientsById = await fetchClientNames(client, edges);

  const mapped: DispatchJob[] = edges
    .map((edge: { node: RawJob }) => toDispatchJob(edge.node, timeZone, clientsById))
    .filter((job: DispatchJob | null): job is DispatchJob => job !== null)
    // Trim the padding back off — only the days actually on the board survive.
    .filter((job: DispatchJob) => job.isoDate >= weekStart && job.isoDate < windowEnd);

  return {
    timeZone,
    // Sent from the server on purpose. The browser's idea of "today" is its own
    // local date, and after 8pm in Maine that is already tomorrow in UTC — so a
    // board that computed this client-side would highlight the wrong column for
    // the last few hours of every working day.
    todayIsoDate: isoDateInZone(new Date(), timeZone),
    weekStart,
    days,
    crews: (crews?.edges ?? []).map((edge: { node: RawCrew }) => ({
      id: edge.node.id,
      name: edge.node.name ?? 'Crew',
      colorHex: edge.node.colorHex || '#4C7DE0',
      capacityPerDay: edge.node.capacityPerDay ?? 3,
    })),
    jobs: mapped,
    truncated: edges.length >= MAX_JOBS_PER_WINDOW,
  };
};

/**
 * Names for jobs that carry no client of their own, keyed by Person id.
 *
 * Jobs the scheduler creates get a client copied onto them, so this normally
 * finds nothing to do and costs no round trip at all. It exists for a job
 * someone added by hand against a property without naming a client: the
 * property knows who owns it, but `job → serviceLocation → client` will not
 * resolve, so the ids are collected and looked up in one extra query.
 *
 * A failure here is not worth losing the board over — those cards simply fall
 * back to the address, which is what a crew navigates by anyway.
 */
const fetchClientNames = async (
  client: CoreApiClient,
  edges: Array<{ node: RawJob }>,
): Promise<Map<string, string>> => {
  const ids = [
    ...new Set(
      edges
        .filter((edge) => !edge.node.client?.name)
        .map((edge) => edge.node.serviceLocation?.clientId)
        .filter((id): id is string => typeof id === 'string' && id.length > 0),
    ),
  ];

  if (ids.length === 0) {
    return new Map();
  }

  try {
    const { people } = await client.query({
      people: {
        __args: { filter: { id: { in: ids } }, first: ids.length },
        edges: { node: { id: true, name: { firstName: true, lastName: true } } },
      },
    });

    return new Map(
      (people?.edges ?? []).map((edge: { node: RawPerson }) => [
        edge.node.id,
        [edge.node.name?.firstName, edge.node.name?.lastName].filter(Boolean).join(' ').trim(),
      ]),
    );
  } catch {
    return new Map();
  }
};

type RawPerson = {
  id: string;
  name?: { firstName?: string | null; lastName?: string | null } | null;
};

type RawCrew = {
  id: string;
  name?: string | null;
  colorHex?: string | null;
  capacityPerDay?: number | null;
};

type RawJob = {
  id: string;
  name?: string | null;
  scheduledStart?: string | null;
  scheduledEnd?: string | null;
  status?: string | null;
  serviceType?: string | null;
  durationMinutes?: number | null;
  crewSize?: number | null;
  clientNotes?: string | null;
  crewId?: string | null;
  clientId?: string | null;
  client?: { id?: string; name?: { firstName?: string | null; lastName?: string | null } | null } | null;
  serviceLocationId?: string | null;
  serviceLocation?: {
    id?: string;
    name?: string | null;
    entryMethod?: string | null;
    entryCode?: string | null;
    accessNotes?: string | null;
    pets?: string | null;
    serviceAddress?: {
      addressStreet1?: string | null;
      addressCity?: string | null;
      addressState?: string | null;
      addressPostcode?: string | null;
    } | null;
    clientId?: string | null;
  } | null;
};

const toDispatchJob = (
  node: RawJob,
  timeZone: string,
  clientsById: Map<string, string>,
): DispatchJob | null => {
  if (!node.scheduledStart) {
    return null;
  }

  const start = new Date(node.scheduledStart);
  const location = node.serviceLocation;

  // The job's own client wins; the property's owner is the fallback for jobs
  // created by hand that never got one.
  const clientId = node.clientId ?? location?.clientId ?? null;
  const ownName = [node.client?.name?.firstName, node.client?.name?.lastName]
    .filter(Boolean)
    .join(' ')
    .trim();
  const clientName = ownName || (clientId ? (clientsById.get(clientId) ?? '') : '');

  return {
    id: node.id,
    name: node.name ?? 'Job',
    isoDate: isoDateInZone(start, timeZone),
    startLabel: formatTimeInZone(start, timeZone),
    scheduledStart: node.scheduledStart,
    scheduledEnd: node.scheduledEnd ?? null,
    status: node.status ?? 'SCHEDULED',
    serviceType: node.serviceType ?? null,
    durationMinutes: node.durationMinutes ?? null,
    crewSize: node.crewSize ?? null,
    crewId: node.crewId ?? null,
    locationId: node.serviceLocationId ?? location?.id ?? null,
    locationName: location?.name ?? null,
    addressLine: formatAddress(location?.serviceAddress),
    entryMethod: location?.entryMethod ?? null,
    entryCode: location?.entryCode ?? null,
    accessNotes: location?.accessNotes ?? null,
    pets: location?.pets ?? null,
    clientName: clientName || null,
    clientId,
    clientNotes: node.clientNotes ?? null,
  };
};

type RawAddress = {
  addressStreet1?: string | null;
  addressCity?: string | null;
  addressState?: string | null;
  addressPostcode?: string | null;
};

/** "12 Ocean Ave, Portland, ME" — enough for a crew to find the door. */
const formatAddress = (address: RawAddress | null | undefined): string | null => {
  if (!address) {
    return null;
  }

  const line = [address.addressStreet1, address.addressCity, address.addressState]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(', ');

  return line || null;
};

const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

/** Snap to the Monday of the week containing the requested (or current) date. */
const normaliseWeekStart = (requested: string | undefined, timeZone: string): string => {
  const isoDate =
    requested && /^\d{4}-\d{2}-\d{2}$/.test(requested)
      ? requested
      : isoDateInZone(new Date(), timeZone);

  const [year, month, day] = isoDate.split('-').map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  // getUTCDay() is 0 for Sunday, so Sunday steps back six days, not zero.
  const offsetToMonday = weekday === 0 ? -6 : 1 - weekday;

  return addDaysToIsoDate(isoDate, offsetToMonday);
};

export default defineLogicFunction({
  universalIdentifier: FN_GET_DISPATCH_BOARD_UNIVERSAL_IDENTIFIER,
  name: 'get-dispatch-board',
  description: 'Returns one week of jobs, grouped by day and crew, for the dispatch board.',
  timeoutSeconds: 30,
  handler,
  httpRouteTriggerSettings: {
    path: '/dispatch/board',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
