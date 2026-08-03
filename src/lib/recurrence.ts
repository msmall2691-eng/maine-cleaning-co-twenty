/**
 * The recurrence engine behind Service Plans.
 *
 * Everything here is a pure function of its inputs — no API client, no clock,
 * no environment. That is deliberate: the nightly scheduler is the one piece of
 * this app that silently creates records while nobody is watching, so it needs
 * to be the piece that is easiest to unit test. See
 * `src/__tests__/recurrence.test.ts`.
 */

import {
  DAY_OF_WEEK_INDEX,
  DayOfWeek,
  FREQUENCY_INTERVAL_DAYS,
  ServiceFrequency,
} from 'src/constants/domain';
import {
  addDaysToIsoDate,
  addMonthsToIsoDate,
  advanceToWeekday,
  daysBetweenIsoDates,
  monthsBetweenIsoDates,
} from 'src/lib/time';

export type RecurrenceRule = {
  frequency: ServiceFrequency;
  /** The anchor. Every future visit is counted forward from this date. */
  firstServiceDate: string;
  /** Optional: pins the visit to a weekday, shifting the anchor forward if needed. */
  dayOfWeek?: DayOfWeek | null;
  /** Optional: no visits are produced after this date. */
  endDate?: string | null;
};

export type OccurrenceWindow = {
  /** Inclusive first date to consider, "YYYY-MM-DD". */
  from: string;
  /** Inclusive last date to consider, "YYYY-MM-DD". */
  through: string;
};

/** Hard stop so a bad rule can never spin the scheduler forever. */
const MAX_OCCURRENCES_PER_RUN = 400;

/**
 * The date the series actually starts on.
 *
 * When a plan names a `dayOfWeek`, the anchor moves forward to the first
 * matching weekday. That way "starting the 3rd, every other Tuesday" produces
 * Tuesdays even if the 3rd was a Sunday, instead of quietly generating Sundays
 * forever.
 */
export const resolveSeriesStart = (rule: RecurrenceRule): string => {
  if (!rule.dayOfWeek) {
    return rule.firstServiceDate;
  }

  return advanceToWeekday(rule.firstServiceDate, DAY_OF_WEEK_INDEX[rule.dayOfWeek]);
};

/**
 * Every date this rule lands on inside `window`, in ascending order.
 *
 * Dates are calendar dates in the business's own timezone — the caller pairs
 * each one with the plan's start time to get a real instant.
 */
export const occurrencesInWindow = (
  rule: RecurrenceRule,
  window: OccurrenceWindow,
): string[] => {
  const seriesStart = resolveSeriesStart(rule);
  const lastAllowed = earlierOf(window.through, rule.endDate);

  if (lastAllowed === null || lastAllowed < window.from) {
    return [];
  }

  if (rule.frequency === ServiceFrequency.ONE_TIME) {
    return seriesStart >= window.from && seriesStart <= lastAllowed ? [seriesStart] : [];
  }

  const intervalDays = FREQUENCY_INTERVAL_DAYS[rule.frequency];

  return intervalDays !== undefined
    ? dayIntervalOccurrences(seriesStart, intervalDays, window.from, lastAllowed)
    : monthIntervalOccurrences(
        seriesStart,
        rule.frequency === ServiceFrequency.QUARTERLY ? 3 : 1,
        window.from,
        lastAllowed,
      );
};

/**
 * Fixed day-step frequencies (weekly, fortnightly, three-weekly).
 *
 * The first candidate is computed arithmetically rather than by stepping from
 * the anchor, so a plan that started three years ago costs the same as one that
 * started last week.
 */
const dayIntervalOccurrences = (
  seriesStart: string,
  intervalDays: number,
  from: string,
  through: string,
): string[] => {
  const elapsed = daysBetweenIsoDates(seriesStart, from);
  const stepsToSkip = elapsed <= 0 ? 0 : Math.ceil(elapsed / intervalDays);

  const occurrences: string[] = [];
  let cursor = addDaysToIsoDate(seriesStart, stepsToSkip * intervalDays);

  while (cursor <= through && occurrences.length < MAX_OCCURRENCES_PER_RUN) {
    if (cursor >= from) {
      occurrences.push(cursor);
    }
    cursor = addDaysToIsoDate(cursor, intervalDays);
  }

  return occurrences;
};

/**
 * Calendar-month frequencies (monthly, quarterly).
 *
 * Stepping by months rather than by 30 days is what keeps "the 15th of every
 * month" on the 15th. `addMonthsToIsoDate` clamps to the end of short months,
 * so a plan anchored on the 31st still fires in February.
 */
const monthIntervalOccurrences = (
  seriesStart: string,
  intervalMonths: number,
  from: string,
  through: string,
): string[] => {
  const elapsedMonths = monthsBetweenIsoDates(seriesStart, from);
  const stepsToSkip =
    elapsedMonths <= 0 ? 0 : Math.floor(elapsedMonths / intervalMonths);

  const occurrences: string[] = [];
  let step = stepsToSkip;
  let cursor = addMonthsToIsoDate(seriesStart, step * intervalMonths);

  // The floor above can land one step early; walking forward from there is
  // cheap and keeps the boundary logic in one place.
  while (cursor <= through && occurrences.length < MAX_OCCURRENCES_PER_RUN) {
    if (cursor >= from) {
      occurrences.push(cursor);
    }
    step += 1;
    cursor = addMonthsToIsoDate(seriesStart, step * intervalMonths);
  }

  return occurrences;
};

/** The earlier of two dates, tolerating a missing end date. */
const earlierOf = (a: string, b: string | null | undefined): string | null => {
  if (!b) {
    return a;
  }

  return b < a ? b : a;
};

/**
 * The de-duplication key written to `Job.occurrenceKey`.
 *
 * The nightly scheduler looks up existing keys before writing, so a run that
 * crashes halfway through, or one that overlaps with the previous run, can be
 * repeated without producing a single duplicate visit.
 */
export const buildOccurrenceKey = (servicePlanId: string, isoDate: string): string =>
  `${servicePlanId}:${isoDate}`;
