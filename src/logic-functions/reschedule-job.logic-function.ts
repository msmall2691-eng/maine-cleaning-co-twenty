import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineLogicFunction } from 'twenty-sdk/define';
import { jsonSchemaToInputSchema, type InputJsonSchema } from 'twenty-sdk/logic-function';

import { ACTIVE_JOB_STATUSES, JobStatus, ServiceFrequency } from 'src/constants/domain';
import { FN_RESCHEDULE_JOB_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import {
  addDaysToIsoDate,
  formatTimeInZone,
  isoDateInZone,
  parseTimeOfDay,
  zonedWallTimeToUtc,
} from 'src/lib/time';
import { respaceSeries, weekdayOfIsoDate, type SeriesJob } from 'src/lib/reschedule-series';
import { triggerParams } from 'src/lib/trigger-payload';

type RescheduleResult = {
  ok: boolean;
  jobId?: string;
  scheduledStart?: string;
  /** Non-blocking notes, e.g. the crew now being over capacity that day. */
  warnings: string[];
  error?: string;
};

const inputSchema: InputJsonSchema = {
  type: 'object',
  properties: {
    jobId: { type: 'string', label: 'Job' },
    date: { type: 'string', label: 'New date', description: 'YYYY-MM-DD, in local time.' },
    startTime: { type: 'string', label: 'New start time', description: '24-hour HH:mm.' },
    crewId: { type: 'string', label: 'Crew', description: 'Leave empty to keep the current crew.' },
    scope: {
      type: 'string',
      label: 'Apply to',
      description:
        '"this" (default) moves only this visit. "future" also moves every later visit in the ' +
        'same plan by the same amount and changes the standing day and time.',
    },
  },
  required: ['jobId'],
};

/**
 * Move one visit to a new day, time or crew.
 *
 * Moves one visit by default. "They're away this Thursday" and "they've
 * switched to Fridays" look identical in a calendar, and guessing wrong in
 * either direction is expensive — so `scope: 'future'` is what carries a move
 * through the rest of the standing appointment, and the default stays the
 * reversible one. The original time is kept in `originalStart` so the change is
 * visible on the record afterwards.
 *
 * Over-booking a crew is reported as a warning, not an error. Small-team
 * scheduling is full of legitimate exceptions, and a tool that refuses the move
 * outright just gets worked around in a spreadsheet.
 */
const handler = async (payload: unknown): Promise<RescheduleResult> => {
  const params = triggerParams<{
    jobId?: string;
    date?: string;
    startTime?: string;
    crewId?: string | null;
    scope?: string;
  }>(payload);
  const jobId = params.jobId?.trim();
  const movesWholeSeries = (params.scope ?? 'this').toLowerCase() === 'future';

  if (!jobId) {
    return { ok: false, warnings: [], error: 'A job is required.' };
  }

  const client = new CoreApiClient();
  const timeZone = process.env.BUSINESS_TIMEZONE || 'America/New_York';

  const { cleaningJobs: jobs } = await client.query({
    cleaningJobs: {
      __args: { filter: { id: { eq: jobId } }, first: 1 },
      edges: {
        node: {
          id: true,
          name: true,
          scheduledStart: true,
          scheduledEnd: true,
          durationMinutes: true,
          originalStart: true,
          status: true,
          crewId: true,
          servicePlanId: true,
        },
      },
    },
  });

  const job = jobs?.edges?.[0]?.node as
    | {
        id: string;
        scheduledStart?: string | null;
        scheduledEnd?: string | null;
        durationMinutes?: number | null;
        originalStart?: string | null;
        status?: string | null;
        crewId?: string | null;
        servicePlanId?: string | null;
      }
    | undefined;

  if (!job) {
    return { ok: false, warnings: [], error: 'Job not found.' };
  }

  const currentStart = job.scheduledStart ? new Date(job.scheduledStart) : null;
  const targetDate =
    params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date)
      ? params.date
      : currentStart
        ? isoDateInZone(currentStart, timeZone)
        : null;

  if (!targetDate) {
    return { ok: false, warnings: [], error: 'This job has no date to move.' };
  }

  // `||`, not `??`. An empty string arrives whenever a form field was left
  // untouched, and `??` would let it through to `parseTimeOfDay`, which falls
  // back to 09:00 — so "move this 2pm clean to Thursday" would silently make it
  // a 9am clean. Empty means "keep the current time".
  const currentTimeOfDay = currentStart
    ? new Intl.DateTimeFormat('en-GB', {
        timeZone,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(currentStart)
    : '09:00';

  const requestedTime = params.startTime?.trim();

  // Validated against `parseTimeOfDay` itself rather than against a lookalike
  // regex. A shape-only check would pass "25:00" and "12:75", which
  // `parseTimeOfDay` then quietly turns into 09:00 — reintroducing the silent
  // time change this guard exists to stop.
  if (requestedTime && !isParsableTimeOfDay(requestedTime)) {
    return {
      ok: false,
      warnings: [],
      error: `"${params.startTime}" is not a valid time. Use 24-hour HH:mm, e.g. 14:30.`,
    };
  }

  const targetTime = requestedTime || currentTimeOfDay;

  const newStart = zonedWallTimeToUtc(targetDate, targetTime, timeZone);

  const durationMinutes =
    job.durationMinutes ??
    (job.scheduledStart && job.scheduledEnd
      ? Math.round(
          (new Date(job.scheduledEnd).getTime() - new Date(job.scheduledStart).getTime()) / 60_000,
        )
      : 120);

  const newEnd = new Date(newStart.getTime() + durationMinutes * 60_000);

  // Three distinct intentions, and an empty string is not one of them:
  //   omitted / empty  → keep the current crew
  //   an id            → assign that crew
  //   explicit null    → unassign
  // Collapsing '' into "unassign" means an untouched dropdown silently strips
  // the crew off a job, and the response gives no hint that it happened.
  const crewId =
    params.crewId === null
      ? null
      : params.crewId
        ? params.crewId
        : job.crewId ?? null;

  const warnings = await collectCapacityWarnings(client, {
    crewId,
    jobId,
    jobStatus: job.status ?? null,
    isoDate: targetDate,
    timeZone,
  });

  await client.mutation({
    updateCleaningJob: {
      __args: {
        id: jobId,
        data: {
          scheduledStart: newStart.toISOString(),
          scheduledEnd: newEnd.toISOString(),
          // Only stamped the first time, so it keeps pointing at where the
          // visit was originally meant to happen however often it is moved.
          ...(job.originalStart || !job.scheduledStart
            ? {}
            : { originalStart: job.scheduledStart }),
          ...(crewId === job.crewId ? {} : { crewId }),
          ...(job.status === JobStatus.NEEDS_RESCHEDULE
            ? { status: JobStatus.SCHEDULED }
            : {}),
        },
      },
      id: true,
      scheduledStart: true,
    },
  });

  const seriesNotes = movesWholeSeries
    ? await moveRestOfSeries(client, { job, targetDate, targetTime, timeZone })
    : [];

  return {
    ok: true,
    jobId,
    scheduledStart: newStart.toISOString(),
    warnings: [
      ...warnings,
      `Moved to ${targetDate} at ${formatTimeInZone(newStart, timeZone)}.`,
      ...seriesNotes,
    ],
  };
};

/**
 * Carry the move through the rest of the standing appointment.
 *
 * Two things have to change together or the schedule contradicts itself: the
 * visits already on the calendar, and the plan that keeps making more. Updating
 * only the visits means the next nightly run puts the old day back; updating
 * only the plan leaves the next two months sitting on the old day.
 *
 * Failures are reported as warnings rather than thrown. The visit the client
 * actually rang about has already moved by this point, and losing that to a
 * half-applied series update would be the worse outcome.
 */
const moveRestOfSeries = async (
  client: CoreApiClient,
  {
    job,
    targetDate,
    targetTime,
    timeZone,
  }: {
    job: { id: string; servicePlanId?: string | null; durationMinutes?: number | null };
    targetDate: string;
    targetTime: string;
    timeZone: string;
  },
): Promise<string[]> => {
  if (!job.servicePlanId) {
    return ['This is a one-off visit, so there was no future series to move.'];
  }

  try {
    const [{ cleaningJobs }, { servicePlans }] = await Promise.all([
      client.query({
        cleaningJobs: {
          __args: {
            filter: { servicePlanId: { eq: job.servicePlanId } },
            first: 300,
            orderBy: [{ scheduledStart: 'AscNullsLast' }],
          },
          edges: { node: { id: true, scheduledStart: true, status: true } },
        },
      }),
      client.query({
        servicePlans: {
          __args: { filter: { id: { eq: job.servicePlanId } }, first: 1 },
          edges: { node: { id: true, frequency: true } },
        },
      }),
    ]);

    const frequency =
      (servicePlans?.edges?.[0]?.node?.frequency as ServiceFrequency) ?? ServiceFrequency.BIWEEKLY;

    const { moves, unplaced } = respaceSeries({
      jobs: ((cleaningJobs?.edges ?? []) as Array<{ node: SeriesJob }>).map((edge) => edge.node),
      movedJobId: job.id,
      anchorIsoDate: targetDate,
      frequency,
      isoDateOf: (instant) => isoDateInZone(new Date(instant), timeZone),
    });

    for (const move of moves) {
      const start = zonedWallTimeToUtc(move.toIsoDate, targetTime, timeZone);
      const minutes = job.durationMinutes ?? 120;

      await client.mutation({
        updateCleaningJob: {
          __args: {
            id: move.jobId,
            data: {
              scheduledStart: start.toISOString(),
              scheduledEnd: new Date(start.getTime() + minutes * 60_000).toISOString(),
            },
          },
          id: true,
        },
      });
    }

    // The plan's anchor becomes this visit, so the nightly scheduler generates
    // from the same starting point the re-spacing used. Leaving it behind would
    // have tomorrow's run quietly recreating the old pattern.
    await client.mutation({
      updateServicePlan: {
        __args: {
          id: job.servicePlanId,
          data: {
            dayOfWeek: weekdayOfIsoDate(targetDate),
            startTime: targetTime,
            firstServiceDate: targetDate,
          },
        },
        id: true,
      },
    });

    return [
      moves.length > 0
        ? `Lined up ${moves.length} later visit${moves.length === 1 ? '' : 's'} with this one.`
        : 'The later visits were already in line with this one.',
      `The plan now runs ${weekdayOfIsoDate(targetDate).toLowerCase()}s at ${targetTime}.`,
      ...(unplaced.length > 0
        ? [`${unplaced.length} visit(s) had no place in the new pattern and were left alone.`]
        : []),
    ];
  } catch (error) {
    return [
      `This visit moved, but the rest of the series did not: ${error instanceof Error ? error.message : String(error)}`,
    ];
  }
};

/**
 * True when `parseTimeOfDay` will read this string as the time it looks like,
 * rather than falling back to its 09:00 default.
 */
const isParsableTimeOfDay = (value: string): boolean => {
  const [hour, minute] = parseTimeOfDay(value);

  return `${hour}:${String(minute).padStart(2, '0')}` === normaliseTimeText(value);
};

/** "0930" / "9:30" / "09:30" all reduce to "9:30" for the comparison above. */
const normaliseTimeText = (value: string): string => {
  const match = /^(\d{1,2}):?(\d{2})$/.exec(value.trim());

  return match ? `${Number(match[1])}:${match[2]}` : value.trim();
};

/** Flag, but never block, a crew day that is now over its stated capacity. */
const collectCapacityWarnings = async (
  client: CoreApiClient,
  {
    crewId,
    jobId,
    jobStatus,
    isoDate,
    timeZone,
  }: {
    crewId: string | null;
    jobId: string;
    jobStatus: string | null;
    isoDate: string;
    timeZone: string;
  },
): Promise<string[]> => {
  // A cancelled or skipped visit is nobody's workload, so moving one around
  // must not raise a capacity alarm — the count below only ever considers
  // active jobs, and the job being moved is held to the same test.
  //
  // NEEDS_RESCHEDULE counts as active here even though it is absent from
  // ACTIVE_JOB_STATUSES, because this handler flips it back to SCHEDULED as
  // part of the same move. Testing the status it arrived with would silence the
  // warning on the single most common reason anyone reschedules anything.
  const isWorkloadAfterMove =
    ACTIVE_JOB_STATUSES.includes((jobStatus ?? '') as JobStatus) ||
    jobStatus === JobStatus.NEEDS_RESCHEDULE;

  if (!crewId || !isWorkloadAfterMove) {
    return [];
  }

  try {
    const { crews } = await client.query({
      crews: {
        __args: { filter: { id: { eq: crewId } }, first: 1 },
        edges: { node: { id: true, name: true, capacityPerDay: true } },
      },
    });

    const crew = crews?.edges?.[0]?.node as
      | { id: string; name?: string | null; capacityPerDay?: number | null }
      | undefined;
    const capacity = crew?.capacityPerDay ?? 0;

    if (!crew || capacity <= 0) {
      return [];
    }

    const { cleaningJobs: jobs } = await client.query({
      cleaningJobs: {
        __args: {
          filter: {
            crewId: { eq: crewId },
            // See get-dispatch-board: a range needs two single-operator filters.
            and: [
              { scheduledStart: { gte: `${addDaysToIsoDate(isoDate, -1)}T00:00:00.000Z` } },
              { scheduledStart: { lte: `${addDaysToIsoDate(isoDate, 2)}T00:00:00.000Z` } },
            ],
          },
          first: 100,
        },
        edges: { node: { id: true, scheduledStart: true, status: true } },
      },
    });

    const sameDay = (jobs?.edges ?? []).filter((edge: { node: { id: string; scheduledStart?: string | null; status?: string | null } }) => {
      const node = edge.node;

      return (
        node.id !== jobId &&
        !!node.scheduledStart &&
        isoDateInZone(new Date(node.scheduledStart), timeZone) === isoDate &&
        ACTIVE_JOB_STATUSES.includes((node.status ?? '') as JobStatus)
      );
    });

    // +1 for the job being moved in.
    const total = sameDay.length + 1;

    return total > capacity
      ? [`${crew.name ?? 'This crew'} now has ${total} jobs on ${isoDate} (capacity ${capacity}).`]
      : [];
  } catch {
    // Capacity checking is advisory. If the query fails, the move still happens.
    return [];
  }
};

export default defineLogicFunction({
  universalIdentifier: FN_RESCHEDULE_JOB_UNIVERSAL_IDENTIFIER,
  name: 'reschedule-job',
  description:
    'Move a single cleaning visit to a new date, time or crew, without changing the ' +
    'recurring plan behind it.',
  timeoutSeconds: 30,
  handler,
  httpRouteTriggerSettings: {
    path: '/dispatch/reschedule',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  toolTriggerSettings: { inputSchema },
  workflowActionTriggerSettings: {
    label: 'Reschedule Job',
    icon: 'IconCalendarCog',
    inputSchema: jsonSchemaToInputSchema(inputSchema),
    outputSchema: [
      {
        type: 'object',
        properties: {
          ok: { type: 'boolean' },
          jobId: { type: 'string' },
          scheduledStart: { type: 'string' },
        },
      },
    ],
  },
});
