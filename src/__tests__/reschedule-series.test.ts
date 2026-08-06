import { describe, expect, it } from 'vitest';

import { DayOfWeek, JobStatus, ServiceFrequency } from 'src/constants/domain';
import { respaceSeries, weekdayOfIsoDate, type SeriesJob } from 'src/lib/reschedule-series';

/** Every visit here is 13:00 UTC = 9am in Maine on daylight time. */
const at = (isoDate: string) => `${isoDate}T13:00:00.000Z`;
const isoDateOf = (instant: string) => instant.slice(0, 10);

// Casey Allison's real series: biweekly Wednesdays.
const series: SeriesJob[] = [
  { id: 'aug05', scheduledStart: at('2026-08-05'), status: JobStatus.COMPLETED },
  { id: 'aug19', scheduledStart: at('2026-08-19'), status: JobStatus.SCHEDULED },
  { id: 'sep02', scheduledStart: at('2026-09-02'), status: JobStatus.SCHEDULED },
  { id: 'sep16', scheduledStart: at('2026-09-16'), status: JobStatus.CONFIRMED },
];

const respace = (overrides = {}) =>
  respaceSeries({
    jobs: series,
    movedJobId: 'aug19',
    anchorIsoDate: '2026-08-21',
    frequency: ServiceFrequency.BIWEEKLY,
    isoDateOf,
    ...overrides,
  });

describe('weekdayOfIsoDate', () => {
  it('reads the weekday off a date', () => {
    expect(weekdayOfIsoDate('2026-08-05')).toBe(DayOfWeek.WEDNESDAY);
    expect(weekdayOfIsoDate('2026-08-21')).toBe(DayOfWeek.FRIDAY);
    expect(weekdayOfIsoDate('2026-08-09')).toBe(DayOfWeek.SUNDAY);
  });
});

describe('respaceSeries', () => {
  it('lines the later visits up on the cadence from the moved one', () => {
    // Moved to Friday the 21st, biweekly: the rest become Sep 4 and Sep 18.
    expect(respace().moves).toEqual([
      { jobId: 'sep02', fromIsoDate: '2026-09-02', toIsoDate: '2026-09-04' },
      { jobId: 'sep16', fromIsoDate: '2026-09-16', toIsoDate: '2026-09-18' },
    ]);
  });

  it('keeps the weekday and the interval', () => {
    const dates = respace().moves.map((m) => m.toIsoDate);

    expect(dates.every((d) => weekdayOfIsoDate(d) === DayOfWeek.FRIDAY)).toBe(true);
    expect(Date.parse(dates[1]) - Date.parse(dates[0])).toBe(14 * 86_400_000);
  });

  it('works with no date change at all, which is how the calendar uses it', () => {
    // A card dragged on Twenty's own calendar is already at its new date, so
    // there is no "from" to measure against — only the anchor. Aug 19 is a
    // Wednesday and the series is already on Wednesdays, so nothing else moves.
    expect(respace({ anchorIsoDate: '2026-08-19' }).moves).toEqual([]);
  });

  it('repairs a series that has drifted out of step', () => {
    // Aug 12 then Aug 19 is a seven-day gap in a fortnightly plan — exactly the
    // state a single-visit move leaves behind.
    const drifted: SeriesJob[] = [
      { id: 'aug12', scheduledStart: at('2026-08-12'), status: JobStatus.SCHEDULED },
      { id: 'aug19', scheduledStart: at('2026-08-19'), status: JobStatus.SCHEDULED },
      { id: 'sep02', scheduledStart: at('2026-09-02'), status: JobStatus.SCHEDULED },
    ];

    const { moves } = respaceSeries({
      jobs: drifted,
      movedJobId: 'aug12',
      anchorIsoDate: '2026-08-12',
      frequency: ServiceFrequency.BIWEEKLY,
      isoDateOf,
    });

    expect(moves).toEqual([
      { jobId: 'aug19', fromIsoDate: '2026-08-19', toIsoDate: '2026-08-26' },
      { jobId: 'sep02', fromIsoDate: '2026-09-02', toIsoDate: '2026-09-09' },
    ]);
  });

  it('leaves the past alone', () => {
    // aug05 is done and sits before the move. Rewriting history to keep a
    // pattern tidy would be worse than an untidy pattern.
    expect(respace().moves.some((m) => m.jobId === 'aug05')).toBe(false);
  });

  it('does not move the visit that was moved', () => {
    expect(respace().moves.some((m) => m.jobId === 'aug19')).toBe(false);
  });

  it.each([JobStatus.COMPLETED, JobStatus.CANCELLED, JobStatus.SKIPPED, JobStatus.IN_PROGRESS])(
    'never touches a %s visit even when it is in the future',
    (status) => {
      const { moves } = respaceSeries({
        jobs: [
          { id: 'aug19', scheduledStart: at('2026-08-19'), status: JobStatus.SCHEDULED },
          { id: 'later', scheduledStart: at('2026-09-02'), status },
        ],
        movedJobId: 'aug19',
        anchorIsoDate: '2026-08-21',
        frequency: ServiceFrequency.BIWEEKLY,
        isoDateOf,
      });

      expect(moves).toEqual([]);
    },
  );

  it('honours a three-weekly plan rather than assuming fortnightly', () => {
    const { moves } = respace({ frequency: ServiceFrequency.EVERY_THREE_WEEKS });

    expect(moves.map((m) => m.toIsoDate)).toEqual(['2026-09-11', '2026-10-02']);
  });

  it('handles monthly, where the step is not a fixed number of days', () => {
    const { moves } = respace({
      anchorIsoDate: '2026-08-31',
      frequency: ServiceFrequency.MONTHLY,
    });

    // September has 30 days, so a 31st anchor clamps rather than skipping.
    expect(moves.map((m) => m.toIsoDate)).toEqual(['2026-09-30', '2026-10-31']);
  });

  it('reports a visit it could not place instead of dropping it silently', () => {
    const { moves, unplaced } = respaceSeries({
      jobs: [
        { id: 'now', scheduledStart: at('2026-08-19'), status: JobStatus.SCHEDULED },
        { id: 'orphan', scheduledStart: at('2026-09-02'), status: JobStatus.SCHEDULED },
      ],
      movedJobId: 'now',
      // A one-time plan produces exactly one date and no more.
      anchorIsoDate: '2026-08-21',
      frequency: ServiceFrequency.ONE_TIME,
      isoDateOf,
    });

    expect(moves).toEqual([]);
    expect(unplaced).toEqual(['orphan']);
  });

  it('ignores a job with no date rather than crashing', () => {
    const { moves } = respaceSeries({
      jobs: [
        { id: 'aug19', scheduledStart: at('2026-08-19'), status: JobStatus.SCHEDULED },
        { id: 'ghost', scheduledStart: null, status: JobStatus.SCHEDULED },
      ],
      movedJobId: 'aug19',
      anchorIsoDate: '2026-08-21',
      frequency: ServiceFrequency.BIWEEKLY,
      isoDateOf,
    });

    expect(moves).toEqual([]);
  });
});
