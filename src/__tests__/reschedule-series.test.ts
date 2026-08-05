import { describe, expect, it } from 'vitest';

import { DayOfWeek, JobStatus } from 'src/constants/domain';
import {
  dayDelta,
  planSeriesShift,
  weekdayOfIsoDate,
  type SeriesJob,
} from 'src/lib/reschedule-series';

/** Every visit here is 13:00 UTC = 9am in Maine on daylight time. */
const at = (isoDate: string) => `${isoDate}T13:00:00.000Z`;
const isoDateOf = (instant: string) => instant.slice(0, 10);

// Casey Allison's real series: biweekly Wednesdays from 2026-08-05.
const series: SeriesJob[] = [
  { id: 'aug05', scheduledStart: at('2026-08-05'), status: JobStatus.COMPLETED },
  { id: 'aug19', scheduledStart: at('2026-08-19'), status: JobStatus.SCHEDULED },
  { id: 'sep02', scheduledStart: at('2026-09-02'), status: JobStatus.SCHEDULED },
  { id: 'sep16', scheduledStart: at('2026-09-16'), status: JobStatus.CONFIRMED },
];

describe('weekdayOfIsoDate', () => {
  it('reads the weekday off a date', () => {
    expect(weekdayOfIsoDate('2026-08-05')).toBe(DayOfWeek.WEDNESDAY);
    expect(weekdayOfIsoDate('2026-08-21')).toBe(DayOfWeek.FRIDAY);
    expect(weekdayOfIsoDate('2026-08-09')).toBe(DayOfWeek.SUNDAY);
  });
});

describe('dayDelta', () => {
  it('counts forward and backward', () => {
    expect(dayDelta('2026-08-19', '2026-08-21')).toBe(2);
    expect(dayDelta('2026-08-19', '2026-08-17')).toBe(-2);
  });

  it('crosses a month boundary', () => {
    expect(dayDelta('2026-08-31', '2026-09-02')).toBe(2);
  });
});

describe('planSeriesShift', () => {
  const shift = (overrides = {}) =>
    planSeriesShift({
      jobs: series,
      movedJobId: 'aug19',
      anchorIsoDate: '2026-08-19',
      delta: 2,
      isoDateOf,
      ...overrides,
    });

  it('moves every later visit by the same number of days', () => {
    expect(shift()).toEqual([
      { jobId: 'sep02', fromIsoDate: '2026-09-02', toIsoDate: '2026-09-04' },
      { jobId: 'sep16', fromIsoDate: '2026-09-16', toIsoDate: '2026-09-18' },
    ]);
  });

  it('preserves the cadence — Wednesdays become Fridays, still 14 days apart', () => {
    const dates = shift().map((s) => s.toIsoDate);

    expect(dates.every((d) => weekdayOfIsoDate(d) === DayOfWeek.FRIDAY)).toBe(true);
    expect(dayDelta(dates[0], dates[1])).toBe(14);
  });

  it('leaves the past alone', () => {
    // aug05 is already done and is before the move. Rewriting history to keep a
    // pattern tidy would be worse than an uneven pattern.
    expect(shift().some((s) => s.jobId === 'aug05')).toBe(false);
  });

  it('does not move the visit that was moved', () => {
    expect(shift().some((s) => s.jobId === 'aug19')).toBe(false);
  });

  it.each([JobStatus.COMPLETED, JobStatus.CANCELLED, JobStatus.SKIPPED, JobStatus.IN_PROGRESS])(
    'never touches a %s visit even when it is in the future',
    (status) => {
      const shifts = planSeriesShift({
        jobs: [
          { id: 'later', scheduledStart: at('2026-09-02'), status },
          { id: 'aug19', scheduledStart: at('2026-08-19'), status: JobStatus.SCHEDULED },
        ],
        movedJobId: 'aug19',
        anchorIsoDate: '2026-08-19',
        delta: 2,
        isoDateOf,
      });

      expect(shifts).toEqual([]);
    },
  );

  it('does nothing when the date has not changed', () => {
    // Changing only the time or the crew must not renumber the whole series.
    expect(shift({ delta: 0 })).toEqual([]);
  });

  it('moves a series earlier as happily as later', () => {
    expect(shift({ delta: -1 }).map((s) => s.toIsoDate)).toEqual(['2026-09-01', '2026-09-15']);
  });

  it('shifts from where the visit was, not from today', () => {
    // aug19 has already been dragged to the 20th by hand. Moving it to the 21st
    // is a one-day change, and the rest of the series should follow by one day
    // — not by the two it sits from the original anchor.
    const shifts = planSeriesShift({
      jobs: series,
      movedJobId: 'aug19',
      anchorIsoDate: '2026-08-20',
      delta: 1,
      isoDateOf,
    });

    expect(shifts.map((s) => s.toIsoDate)).toEqual(['2026-09-03', '2026-09-17']);
  });

  it('ignores a job with no date rather than crashing', () => {
    const shifts = planSeriesShift({
      jobs: [{ id: 'ghost', scheduledStart: null, status: JobStatus.SCHEDULED }],
      movedJobId: 'aug19',
      anchorIsoDate: '2026-08-19',
      delta: 2,
      isoDateOf,
    });

    expect(shifts).toEqual([]);
  });
});
