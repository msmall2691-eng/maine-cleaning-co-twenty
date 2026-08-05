import { DAY_OF_WEEK_INDEX, DayOfWeek, JobStatus } from 'src/constants/domain';
import { addDaysToIsoDate, daysBetweenIsoDates } from 'src/lib/time';

/**
 * Moving a standing appointment, not just one visit.
 *
 * "They've switched to Fridays" and "they're away this Thursday" are different
 * requests that look identical in a calendar. Doing the second when someone
 * meant the first leaves a client's whole schedule wrong; doing the first when
 * they meant the second rewrites months of work over a one-off. So the caller
 * says which, and this module only handles the harder case.
 *
 * The whole series is *shifted* by the same number of days rather than deleted
 * and regenerated. Regenerating is the obvious implementation and it is worse:
 * it throws away the crew assignment, the notes and the status on every future
 * visit to arrive at the same dates a shift would have produced.
 */

/** Statuses that a series move is allowed to touch. Finished work is history. */
export const MOVEABLE_STATUSES: string[] = [
  JobStatus.SCHEDULED,
  JobStatus.CONFIRMED,
  JobStatus.NEEDS_RESCHEDULE,
];

const WEEKDAY_BY_INDEX = Object.fromEntries(
  Object.entries(DAY_OF_WEEK_INDEX).map(([day, index]) => [index, day as DayOfWeek]),
) as Record<number, DayOfWeek>;

/** The DayOfWeek a "YYYY-MM-DD" falls on. */
export const weekdayOfIsoDate = (isoDate: string): DayOfWeek =>
  WEEKDAY_BY_INDEX[new Date(`${isoDate}T00:00:00Z`).getUTCDay()];

/** Whole days from one calendar date to another. Negative when moving earlier. */
export const dayDelta = (fromIsoDate: string, toIsoDate: string): number =>
  daysBetweenIsoDates(fromIsoDate, toIsoDate);

export type SeriesJob = {
  id: string;
  scheduledStart?: string | null;
  status?: string | null;
  durationMinutes?: number | null;
};

export type SeriesShift = {
  jobId: string;
  fromIsoDate: string;
  toIsoDate: string;
};

/**
 * Which later visits move, and to when.
 *
 * `anchorIsoDate` is where the moved visit *was*, so a series that has already
 * been part-rescheduled by hand still shifts by the intended amount rather than
 * by the distance from whatever today happens to be.
 */
export const planSeriesShift = ({
  jobs,
  movedJobId,
  anchorIsoDate,
  delta,
  isoDateOf,
}: {
  jobs: SeriesJob[];
  movedJobId: string;
  anchorIsoDate: string;
  delta: number;
  /** Renders a job's UTC start as a calendar date in the business's timezone. */
  isoDateOf: (isoInstant: string) => string;
}): SeriesShift[] => {
  if (delta === 0) {
    return [];
  }

  const shifts: SeriesShift[] = [];

  for (const job of jobs) {
    if (job.id === movedJobId || !job.scheduledStart) {
      continue;
    }

    if (!MOVEABLE_STATUSES.includes(job.status ?? '')) {
      continue;
    }

    const from = isoDateOf(job.scheduledStart);

    // Strictly later than the visit that was moved. A visit earlier in the
    // series belongs to the old arrangement and stays where the client expects.
    if (from <= anchorIsoDate) {
      continue;
    }

    shifts.push({ jobId: job.id, fromIsoDate: from, toIsoDate: addDaysToIsoDate(from, delta) });
  }

  return shifts;
};
