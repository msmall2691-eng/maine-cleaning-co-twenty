import { DAY_OF_WEEK_INDEX, DayOfWeek, JobStatus, ServiceFrequency } from 'src/constants/domain';
import { occurrencesInWindow } from 'src/lib/recurrence';
import { addDaysToIsoDate } from 'src/lib/time';

/**
 * Moving a standing appointment, not just one visit.
 *
 * "They're away this Thursday" and "they've switched to Fridays" are different
 * requests that look identical on a calendar. Doing the second when someone
 * meant the first leaves a client's whole schedule wrong; doing the first when
 * they meant the second rewrites months of work over a one-off. The caller
 * says which; this module only handles the harder case.
 *
 * The later visits are **re-spaced onto the plan's own cadence** counting from
 * the moved visit, rather than nudged by however many days it happened to
 * move. Shifting by a delta is the tempting implementation and it cannot work
 * everywhere: dragging a card on Twenty's own calendar changes the date in
 * place, so by the time anything can react, where the visit *used to be* is
 * gone. Re-spacing needs only where it is now, which is knowable from any
 * entry point — and it is closer to what the request means anyway, since
 * "every other Friday from this one" is the thing the client actually said.
 */

/** Statuses a series move is allowed to touch. Finished work is history. */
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

export type SeriesJob = {
  id: string;
  scheduledStart?: string | null;
  status?: string | null;
};

export type SeriesMove = { jobId: string; fromIsoDate: string; toIsoDate: string };

export type SeriesRespaceResult = {
  moves: SeriesMove[];
  /** Visits with no date left to sit on, because the plan ran out of occurrences. */
  unplaced: string[];
};

/**
 * Where each later visit lands once this one becomes the pattern.
 *
 * Occurrences come from the same recurrence engine the nightly scheduler uses,
 * so a re-spaced series and a freshly generated one cannot disagree — which
 * would otherwise show up as duplicate or missing visits the next morning.
 */
export const respaceSeries = ({
  jobs,
  movedJobId,
  anchorIsoDate,
  frequency,
  isoDateOf,
}: {
  jobs: SeriesJob[];
  movedJobId: string;
  anchorIsoDate: string;
  frequency: ServiceFrequency;
  isoDateOf: (isoInstant: string) => string;
}): SeriesRespaceResult => {
  const later = jobs
    .filter((job) => job.id !== movedJobId && job.scheduledStart)
    .filter((job) => MOVEABLE_STATUSES.includes(job.status ?? ''))
    .map((job) => ({ job, from: isoDateOf(job.scheduledStart as string) }))
    // Strictly after the moved visit. Anything earlier belongs to the old
    // arrangement and stays where the client expects it.
    .filter((entry) => entry.from > anchorIsoDate)
    .sort((a, b) => a.from.localeCompare(b.from));

  if (later.length === 0) {
    return { moves: [], unplaced: [] };
  }

  // Ask for a window wide enough to cover every visit even if the cadence
  // stretches: a year past the last one is slack no real plan uses up.
  const through = addDaysToIsoDate(later[later.length - 1].from, 400);

  const dates = occurrencesInWindow(
    { frequency, firstServiceDate: anchorIsoDate, dayOfWeek: weekdayOfIsoDate(anchorIsoDate) },
    { from: anchorIsoDate, through },
  ).filter((date) => date > anchorIsoDate);

  const moves: SeriesMove[] = [];
  const unplaced: string[] = [];

  later.forEach((entry, index) => {
    const to = dates[index];

    if (!to) {
      unplaced.push(entry.job.id);

      return;
    }

    if (to !== entry.from) {
      moves.push({ jobId: entry.job.id, fromIsoDate: entry.from, toIsoDate: to });
    }
  });

  return { moves, unplaced };
};
