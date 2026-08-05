import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineLogicFunction } from 'twenty-sdk/define';
import { jsonSchemaToInputSchema, type InputJsonSchema } from 'twenty-sdk/logic-function';

import {
  DayOfWeek,
  JobStatus,
  ServiceFrequency,
  ServicePlanStatus,
} from 'src/constants/domain';
import { FN_GENERATE_RECURRING_JOBS_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import { buildOccurrenceKey, occurrencesInWindow } from 'src/lib/recurrence';
import {
  addDaysToIsoDate,
  isoDateInZone,
  parseTimeOfDay,
  zonedWallTimeToUtc,
} from 'src/lib/time';

const DEFAULT_HORIZON_DAYS = 56;
const DEFAULT_DURATION_MINUTES = 120;
const PLAN_PAGE_SIZE = 100;
const MAX_PLAN_PAGES = 50;
const KEY_LOOKUP_CHUNK_SIZE = 50;

type ServicePlanRecord = {
  id: string;
  name?: string | null;
  frequency?: string | null;
  dayOfWeek?: string | null;
  startTime?: string | null;
  durationMinutes?: number | null;
  crewSize?: number | null;
  serviceType?: string | null;
  status?: string | null;
  autoGenerate?: boolean | null;
  firstServiceDate?: string | null;
  endDate?: string | null;
  generatedThrough?: string | null;
  checklist?: string | null;
  price?: { amountMicros?: string | number | null; currencyCode?: string | null } | null;
  serviceLocationId?: string | null;
  crewId?: string | null;
  serviceLocation?: { id: string; name?: string | null; clientId?: string | null } | null;
};

type GenerationSummary = {
  plansConsidered: number;
  plansSkipped: number;
  jobsCreated: number;
  jobsAlreadyPresent: number;
  horizonThrough: string;
  errors: string[];
};

const inputSchema: InputJsonSchema = {
  type: 'object',
  properties: {
    horizonDays: {
      type: 'number',
      label: 'Days ahead',
      description:
        'How far into the future to fill the calendar. Defaults to the app setting (8 weeks).',
    },
    servicePlanId: {
      type: 'string',
      label: 'Service plan',
      description:
        'Generate for one plan only. Leave empty to run across every active plan.',
    },
  },
};

/**
 * Fill the calendar forward from every active Service Plan.
 *
 * Runs nightly, and is safe to run again at any time: each visit carries an
 * `occurrenceKey` of `<planId>:<date>`, and the function reads the keys that
 * already exist in the window before writing anything. Re-running after a
 * crash, or running twice in one night, creates nothing new.
 *
 * A plan is skipped rather than failed when it is missing the pieces needed to
 * schedule (no property, no start date) — one badly filled-in plan must never
 * stop the rest of the calendar being built.
 */
const handler = async (
  params: { horizonDays?: number; servicePlanId?: string } = {},
): Promise<GenerationSummary> => {
  const client = new CoreApiClient();

  const timeZone = process.env.BUSINESS_TIMEZONE || 'America/New_York';
  const horizonDays =
    Number(params.horizonDays) > 0
      ? Number(params.horizonDays)
      : Number(process.env.SCHEDULING_HORIZON_DAYS) || DEFAULT_HORIZON_DAYS;
  const fallbackDuration =
    Number(process.env.DEFAULT_JOB_DURATION_MINUTES) || DEFAULT_DURATION_MINUTES;

  const today = isoDateInZone(new Date(), timeZone);
  const horizonThrough = addDaysToIsoDate(today, horizonDays);

  const summary: GenerationSummary = {
    plansConsidered: 0,
    plansSkipped: 0,
    jobsCreated: 0,
    jobsAlreadyPresent: 0,
    horizonThrough,
    errors: [],
  };

  const { plans, truncated } = await loadPlans(client, params.servicePlanId);
  const clientNames = await loadClientNames(client, plans);

  if (truncated) {
    summary.errors.push(
      `Only the first ${MAX_PLAN_PAGES * PLAN_PAGE_SIZE} service plans were processed. ` +
        'Raise MAX_PLAN_PAGES so the rest get scheduled.',
    );
  }

  for (const plan of plans) {
    summary.plansConsidered += 1;

    // A plan the office has paused, switched off, or not finished filling in is
    // skipped quietly. Anything noisier would mean one bad row blocks the run.
    if (
      plan.status !== ServicePlanStatus.ACTIVE ||
      plan.autoGenerate === false ||
      !plan.firstServiceDate ||
      !plan.serviceLocationId
    ) {
      summary.plansSkipped += 1;
      continue;
    }

    try {
      const dates = occurrencesInWindow(
        {
          frequency: (plan.frequency as ServiceFrequency) ?? ServiceFrequency.BIWEEKLY,
          firstServiceDate: plan.firstServiceDate,
          dayOfWeek: (plan.dayOfWeek as DayOfWeek | null) ?? null,
          endDate: plan.endDate ?? null,
        },
        { from: today, through: horizonThrough },
      );

      if (dates.length === 0) {
        continue;
      }

      const candidateKeys = dates.map((date) => buildOccurrenceKey(plan.id, date));
      const existingKeys = await loadExistingOccurrenceKeys(client, candidateKeys);

      const [hour, minute] = parseTimeOfDay(plan.startTime);
      const durationMinutes = plan.durationMinutes ?? fallbackDuration;

      for (const date of dates) {
        const occurrenceKey = buildOccurrenceKey(plan.id, date);

        if (existingKeys.has(occurrenceKey)) {
          summary.jobsAlreadyPresent += 1;
          continue;
        }

        const start = zonedWallTimeToUtc(
          date,
          `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
          timeZone,
        );
        const end = new Date(start.getTime() + durationMinutes * 60_000);

        try {
          await client.mutation({
            createCleaningJob: {
              __args: {
                data: {
                  name: buildJobName(plan, date, clientNames),
                  scheduledStart: start.toISOString(),
                  scheduledEnd: end.toISOString(),
                  status: JobStatus.SCHEDULED,
                  serviceType: plan.serviceType ?? undefined,
                  durationMinutes,
                  crewSize: plan.crewSize ?? undefined,
                  clientNotes: plan.checklist ?? undefined,
                  isRecurringInstance: true,
                  occurrenceKey,
                  servicePlanId: plan.id,
                  serviceLocationId: plan.serviceLocationId,
                  // Denormalised on purpose. Whoever is looking at a job wants
                  // the person to call, not a second click through the
                  // property — and the client can change hands without
                  // rewriting the history of visits already done here.
                  clientId: plan.serviceLocation?.clientId ?? undefined,
                  crewId: plan.crewId ?? undefined,
                  ...(plan.price?.amountMicros
                    ? {
                        price: {
                          amountMicros: String(plan.price.amountMicros),
                          currencyCode: plan.price.currencyCode ?? 'USD',
                        },
                      }
                    : {}),
                },
              },
              id: true,
            },
          });

          summary.jobsCreated += 1;
        } catch (error) {
          // Caught per date, not per plan. The unique index on `occurrenceKey`
          // is doing its job here: a collision means that visit already exists
          // in some form the read above couldn't see — most often because
          // somebody deleted it in the UI and the soft-deleted row still holds
          // the key. Letting that abort the whole plan would mean one deleted
          // visit quietly stops the other seven weeks being scheduled, every
          // night, for as long as the plan lives.
          summary.jobsAlreadyPresent += 1;
          summary.errors.push(
            `${plan.name ?? plan.id} ${date}: ${
              error instanceof Error ? error.message : String(error)
            }`,
          );
        }

        existingKeys.add(occurrenceKey);
      }

      // Written last, only on success, and only ever forwards.
      //
      // This is a display field — it is what the Active Plans view shows as
      // "Generated Through", and the thing to look at when you want to confirm
      // the scheduler is still running. Nothing reads it to decide what to
      // generate: the window always starts at today, so correctness never
      // depends on it.
      //
      // Which is exactly why it must not move backwards. A one-off targeted run
      // (`{ servicePlanId, horizonDays: 7 }`) would otherwise overwrite a date
      // eight weeks out with one a week out, and the column would report a gap
      // in coverage that does not exist.
      if (!plan.generatedThrough || plan.generatedThrough < horizonThrough) {
        await client.mutation({
          updateServicePlan: {
            __args: { id: plan.id, data: { generatedThrough: horizonThrough } },
            id: true,
          },
        });
      }
    } catch (error) {
      summary.errors.push(
        `${plan.name ?? plan.id}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  return summary;
};

/**
 * Load every active plan, or just the one the caller named.
 *
 * Paginated rather than capped. A single `first: 200` looks harmless and reads
 * as "nobody has that many plans" — right up until somebody does, at which
 * point the 201st plan silently stops being scheduled and the run still reports
 * zero errors. A cursor loop costs one extra request per hundred plans and
 * removes that failure mode entirely; `MAX_PLAN_PAGES` is only a runaway
 * backstop, and hitting it is surfaced to the caller.
 */
const loadPlans = async (
  client: CoreApiClient,
  servicePlanId?: string,
): Promise<{ plans: ServicePlanRecord[]; truncated: boolean }> => {
  const selection = {
    id: true,
    name: true,
    frequency: true,
    dayOfWeek: true,
    startTime: true,
    durationMinutes: true,
    crewSize: true,
    serviceType: true,
    status: true,
    autoGenerate: true,
    firstServiceDate: true,
    endDate: true,
    generatedThrough: true,
    checklist: true,
    price: { amountMicros: true, currencyCode: true },
    serviceLocationId: true,
    crewId: true,
    // `clientId` rather than the nested Person: Twenty resolves relations one
    // level deep, so `servicePlan → serviceLocation → client` would come back
    // null. The scalar foreign key survives the second hop, and it is all the
    // job needs to point at the right person.
    serviceLocation: { id: true, name: true, clientId: true },
  };

  const filter = servicePlanId
    ? { id: { eq: servicePlanId } }
    : { status: { eq: ServicePlanStatus.ACTIVE } };

  const plans: ServicePlanRecord[] = [];
  let after: string | undefined;

  for (let page = 0; page < MAX_PLAN_PAGES; page += 1) {
    const { servicePlans } = await client.query({
      servicePlans: {
        __args: { filter, first: PLAN_PAGE_SIZE, ...(after ? { after } : {}) },
        pageInfo: { hasNextPage: true, endCursor: true },
        edges: { node: selection },
      },
    });

    const edges = servicePlans?.edges ?? [];

    for (const edge of edges) {
      plans.push(edge.node as ServicePlanRecord);
    }

    // A missing cursor on a "there's more" response would otherwise re-fetch
    // page one until the page cap, duplicating every plan on the way.
    if (
      !servicePlans?.pageInfo?.hasNextPage ||
      edges.length === 0 ||
      !servicePlans.pageInfo.endCursor
    ) {
      return { plans, truncated: false };
    }

    after = servicePlans.pageInfo.endCursor;
  }

  // Hitting the page cap returns what was collected rather than throwing.
  // Throwing here would discard every plan already loaded and generate nothing
  // at all — turning "we didn't reach the last few plans" into "nobody's
  // calendar was filled tonight". The shortfall is reported instead.
  return { plans, truncated: true };
};

/**
 * Which of these occurrence keys already exist.
 *
 * Queried by **key**, not by date range. That distinction is the whole point:
 * `reschedule-job` moves a visit's `scheduledStart` and deliberately leaves its
 * `occurrenceKey` alone, so the two drift apart the first time anyone moves a
 * clean. A date-range query would then fail to see the moved visit and helpfully
 * recreate it on the day the client had asked to skip — every night, until the
 * horizon rolled past it.
 *
 * Keys are looked up in chunks because Twenty's API caps how much one request
 * can carry, and a long horizon on a weekly plan is easily dozens of dates.
 */
const loadExistingOccurrenceKeys = async (
  client: CoreApiClient,
  candidateKeys: string[],
): Promise<Set<string>> => {
  const found = new Set<string>();

  for (let index = 0; index < candidateKeys.length; index += KEY_LOOKUP_CHUNK_SIZE) {
    const chunk = candidateKeys.slice(index, index + KEY_LOOKUP_CHUNK_SIZE);

    const { cleaningJobs: jobs } = await client.query({
      cleaningJobs: {
        __args: {
          filter: { occurrenceKey: { in: chunk } },
          first: chunk.length,
        },
        edges: { node: { id: true, occurrenceKey: true } },
      },
    });

    for (const edge of jobs?.edges ?? []) {
      const key = (edge.node as { occurrenceKey?: string | null }).occurrenceKey;

      if (key) {
        found.add(key);
      }
    }
  }

  return found;
};

/**
 * The client's name, keyed by Person id, for every plan in this run.
 *
 * One query for the whole batch, and none at all when no plan has a client.
 */
const loadClientNames = async (
  client: CoreApiClient,
  plans: ServicePlanRecord[],
): Promise<Map<string, string>> => {
  const ids = [
    ...new Set(
      plans
        .map((plan) => plan.serviceLocation?.clientId)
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
    // Names are cosmetic here — a job named after the property is still a
    // perfectly good job. Never fail a scheduling run over a label.
    return new Map();
  }
};

type RawPerson = {
  id: string;
  name?: { firstName?: string | null; lastName?: string | null } | null;
};

/**
 * What the visit is called.
 *
 * Named after the *client*, not the address, because the address is already a
 * clickable Service Location chip on every card and row that shows a job —
 * naming the job after it too meant the calendar printed the same street twice
 * and still never said whose house it was. Falls back to the property when a
 * job has no client, which beats a column of identical dates.
 */
const buildJobName = (
  plan: ServicePlanRecord,
  isoDate: string,
  clientNames: Map<string, string>,
): string => {
  const clientId = plan.serviceLocation?.clientId;
  const who =
    (clientId ? clientNames.get(clientId) : '') ||
    plan.serviceLocation?.name ||
    plan.name ||
    'Cleaning';

  return `${who} — ${isoDate}`;
};

export default defineLogicFunction({
  universalIdentifier: FN_GENERATE_RECURRING_JOBS_UNIVERSAL_IDENTIFIER,
  name: 'generate-recurring-jobs',
  description:
    'Fill the schedule forward from active Service Plans, creating any visits that ' +
    'are missing between today and the scheduling horizon. Safe to run repeatedly — ' +
    'it never creates a duplicate visit.',
  timeoutSeconds: 120,
  handler,
  // 05:15 UTC — a little after 1am in Maine, so the board is ready before anyone
  // looks at it, and clear of midnight-hour maintenance windows.
  cronTriggerSettings: { pattern: '15 5 * * *' },
  toolTriggerSettings: { inputSchema },
  workflowActionTriggerSettings: {
    label: 'Generate Recurring Jobs',
    icon: 'IconCalendarRepeat',
    inputSchema: jsonSchemaToInputSchema(inputSchema),
    outputSchema: [
      {
        type: 'object',
        properties: {
          plansConsidered: { type: 'number' },
          plansSkipped: { type: 'number' },
          jobsCreated: { type: 'number' },
          jobsAlreadyPresent: { type: 'number' },
          horizonThrough: { type: 'string' },
        },
      },
    ],
  },
});
