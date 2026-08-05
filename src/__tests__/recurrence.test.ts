import { describe, expect, it } from 'vitest';

import { DayOfWeek, ServiceFrequency } from 'src/constants/domain';
import {
  buildOccurrenceKey,
  occurrencesInWindow,
  resolveSeriesStart,
} from 'src/lib/recurrence';
import {
  addMonthsToIsoDate,
  isoDateInZone,
  parseTimeOfDay,
  zonedWallTimeToUtc,
} from 'src/lib/time';

const BUSINESS_TZ = 'America/New_York';

describe('resolveSeriesStart', () => {
  it('leaves the anchor alone when no weekday is pinned', () => {
    expect(
      resolveSeriesStart({
        frequency: ServiceFrequency.WEEKLY,
        firstServiceDate: '2026-08-05',
      }),
    ).toBe('2026-08-05');
  });

  it('shifts a Sunday anchor forward to the pinned Tuesday', () => {
    // 2026-08-02 is a Sunday; the next Tuesday is the 4th.
    expect(
      resolveSeriesStart({
        frequency: ServiceFrequency.BIWEEKLY,
        firstServiceDate: '2026-08-02',
        dayOfWeek: DayOfWeek.TUESDAY,
      }),
    ).toBe('2026-08-04');
  });

  it('stays put when the anchor is already on the pinned weekday', () => {
    expect(
      resolveSeriesStart({
        frequency: ServiceFrequency.WEEKLY,
        firstServiceDate: '2026-08-04',
        dayOfWeek: DayOfWeek.TUESDAY,
      }),
    ).toBe('2026-08-04');
  });
});

describe('occurrencesInWindow — weekly and fortnightly', () => {
  it('produces every Tuesday for a weekly plan', () => {
    const dates = occurrencesInWindow(
      {
        frequency: ServiceFrequency.WEEKLY,
        firstServiceDate: '2026-08-04',
        dayOfWeek: DayOfWeek.TUESDAY,
      },
      { from: '2026-08-01', through: '2026-08-31' },
    );

    expect(dates).toEqual([
      '2026-08-04',
      '2026-08-11',
      '2026-08-18',
      '2026-08-25',
    ]);
  });

  it('skips a week for a fortnightly plan', () => {
    const dates = occurrencesInWindow(
      {
        frequency: ServiceFrequency.BIWEEKLY,
        firstServiceDate: '2026-08-04',
      },
      { from: '2026-08-01', through: '2026-09-30' },
    );

    expect(dates).toEqual([
      '2026-08-04',
      '2026-08-18',
      '2026-09-01',
      '2026-09-15',
      '2026-09-29',
    ]);
  });

  it('keeps the original cadence for a plan anchored years in the past', () => {
    // Anchored 2020-01-07 (a Tuesday), fortnightly. Any date it produces must
    // still be an exact multiple of 14 days from the anchor.
    const dates = occurrencesInWindow(
      {
        frequency: ServiceFrequency.BIWEEKLY,
        firstServiceDate: '2020-01-07',
      },
      { from: '2026-08-01', through: '2026-08-31' },
    );

    expect(dates.length).toBeGreaterThan(0);
    for (const date of dates) {
      const daysSinceAnchor =
        (Date.parse(`${date}T00:00:00Z`) - Date.parse('2020-01-07T00:00:00Z')) /
        86_400_000;
      expect(daysSinceAnchor % 14).toBe(0);
    }
  });

  it('never emits a date before the window opens', () => {
    const dates = occurrencesInWindow(
      {
        frequency: ServiceFrequency.WEEKLY,
        firstServiceDate: '2026-08-04',
      },
      { from: '2026-08-12', through: '2026-08-31' },
    );

    expect(dates[0]).toBe('2026-08-18');
  });

  it('every-three-weeks steps by 21 days', () => {
    const dates = occurrencesInWindow(
      {
        frequency: ServiceFrequency.EVERY_THREE_WEEKS,
        firstServiceDate: '2026-08-04',
      },
      { from: '2026-08-01', through: '2026-10-31' },
    );

    expect(dates).toEqual(['2026-08-04', '2026-08-25', '2026-09-15', '2026-10-06', '2026-10-27']);
  });

  it('every-four-weeks steps by 28 days and holds the weekday', () => {
    // 2026-08-04 is a Tuesday. A 28-day step must stay on Tuesday, which is
    // what separates this from MONTHLY — see the next assertion.
    const dates = occurrencesInWindow(
      {
        frequency: ServiceFrequency.EVERY_FOUR_WEEKS,
        firstServiceDate: '2026-08-04',
      },
      { from: '2026-08-01', through: '2026-10-31' },
    );

    expect(dates).toEqual(['2026-08-04', '2026-09-01', '2026-09-29', '2026-10-27']);
    for (const date of dates) {
      expect(new Date(`${date}T00:00:00Z`).getUTCDay()).toBe(2);
    }
  });

  it('every-four-weeks is not the same as monthly', () => {
    const window = { from: '2026-08-01', through: '2026-12-31' };
    const fourWeekly = occurrencesInWindow(
      { frequency: ServiceFrequency.EVERY_FOUR_WEEKS, firstServiceDate: '2026-08-04' },
      window,
    );
    const monthly = occurrencesInWindow(
      { frequency: ServiceFrequency.MONTHLY, firstServiceDate: '2026-08-04' },
      window,
    );

    // Six 28-day visits versus five calendar-month visits over the same
    // window, and only the first date is shared.
    expect(fourWeekly.length).toBeGreaterThan(monthly.length);
    expect(fourWeekly[1]).not.toBe(monthly[1]);
  });
});

describe('occurrencesInWindow — monthly and quarterly', () => {
  it('holds the same day of month', () => {
    const dates = occurrencesInWindow(
      {
        frequency: ServiceFrequency.MONTHLY,
        firstServiceDate: '2026-01-15',
      },
      { from: '2026-08-01', through: '2026-11-30' },
    );

    expect(dates).toEqual(['2026-08-15', '2026-09-15', '2026-10-15', '2026-11-15']);
  });

  it('clamps a 31st anchor into February instead of skipping the month', () => {
    const dates = occurrencesInWindow(
      {
        frequency: ServiceFrequency.MONTHLY,
        firstServiceDate: '2026-01-31',
      },
      { from: '2026-02-01', through: '2026-04-30' },
    );

    expect(dates).toEqual(['2026-02-28', '2026-03-31', '2026-04-30']);
  });

  it('steps quarterly by three months', () => {
    const dates = occurrencesInWindow(
      {
        frequency: ServiceFrequency.QUARTERLY,
        firstServiceDate: '2026-02-10',
      },
      { from: '2026-01-01', through: '2026-12-31' },
    );

    expect(dates).toEqual(['2026-02-10', '2026-05-10', '2026-08-10', '2026-11-10']);
  });
});

describe('occurrencesInWindow — boundaries', () => {
  it('returns the single date for a one-time plan inside the window', () => {
    expect(
      occurrencesInWindow(
        { frequency: ServiceFrequency.ONE_TIME, firstServiceDate: '2026-08-12' },
        { from: '2026-08-01', through: '2026-08-31' },
      ),
    ).toEqual(['2026-08-12']);
  });

  it('returns nothing for a one-time plan outside the window', () => {
    expect(
      occurrencesInWindow(
        { frequency: ServiceFrequency.ONE_TIME, firstServiceDate: '2026-07-12' },
        { from: '2026-08-01', through: '2026-08-31' },
      ),
    ).toEqual([]);
  });

  it('stops at the plan end date', () => {
    const dates = occurrencesInWindow(
      {
        frequency: ServiceFrequency.WEEKLY,
        firstServiceDate: '2026-08-04',
        endDate: '2026-08-18',
      },
      { from: '2026-08-01', through: '2026-09-30' },
    );

    expect(dates).toEqual(['2026-08-04', '2026-08-11', '2026-08-18']);
  });

  it('returns nothing when the plan ended before the window opened', () => {
    expect(
      occurrencesInWindow(
        {
          frequency: ServiceFrequency.WEEKLY,
          firstServiceDate: '2026-01-06',
          endDate: '2026-03-01',
        },
        { from: '2026-08-01', through: '2026-08-31' },
      ),
    ).toEqual([]);
  });

  it('returns nothing when the plan has not started yet', () => {
    expect(
      occurrencesInWindow(
        { frequency: ServiceFrequency.WEEKLY, firstServiceDate: '2027-01-05' },
        { from: '2026-08-01', through: '2026-08-31' },
      ),
    ).toEqual([]);
  });

  it('caps a very long window rather than running away', () => {
    const dates = occurrencesInWindow(
      { frequency: ServiceFrequency.WEEKLY, firstServiceDate: '2026-01-06' },
      { from: '2026-01-01', through: '2050-01-01' },
    );

    expect(dates.length).toBeLessThanOrEqual(400);
  });
});

describe('buildOccurrenceKey', () => {
  it('is stable for the same plan and date', () => {
    expect(buildOccurrenceKey('plan-1', '2026-08-04')).toBe(
      buildOccurrenceKey('plan-1', '2026-08-04'),
    );
  });

  it('differs across dates and across plans', () => {
    expect(buildOccurrenceKey('plan-1', '2026-08-04')).not.toBe(
      buildOccurrenceKey('plan-1', '2026-08-11'),
    );
    expect(buildOccurrenceKey('plan-1', '2026-08-04')).not.toBe(
      buildOccurrenceKey('plan-2', '2026-08-04'),
    );
  });
});

describe('zonedWallTimeToUtc', () => {
  it('resolves 9am Eastern in summer to 13:00 UTC', () => {
    expect(zonedWallTimeToUtc('2026-08-04', '09:00', BUSINESS_TZ).toISOString()).toBe(
      '2026-08-04T13:00:00.000Z',
    );
  });

  it('resolves 9am Eastern in winter to 14:00 UTC', () => {
    expect(zonedWallTimeToUtc('2026-01-13', '09:00', BUSINESS_TZ).toISOString()).toBe(
      '2026-01-13T14:00:00.000Z',
    );
  });

  it('keeps the wall time identical across the spring DST change', () => {
    // US DST starts 2026-03-08. A 9am job must still be 9am on both sides.
    const before = zonedWallTimeToUtc('2026-03-06', '09:00', BUSINESS_TZ);
    const after = zonedWallTimeToUtc('2026-03-10', '09:00', BUSINESS_TZ);

    const wallTime = (instant: Date) =>
      new Intl.DateTimeFormat('en-US', {
        timeZone: BUSINESS_TZ,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(instant);

    expect(wallTime(before)).toBe(wallTime(after));
    expect(wallTime(before)).toBe('09:00');
  });

  it('keeps the wall time identical across the autumn DST change', () => {
    const before = zonedWallTimeToUtc('2026-10-30', '14:30', BUSINESS_TZ);
    const after = zonedWallTimeToUtc('2026-11-03', '14:30', BUSINESS_TZ);

    const wallTime = (instant: Date) =>
      new Intl.DateTimeFormat('en-US', {
        timeZone: BUSINESS_TZ,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(instant);

    expect(wallTime(before)).toBe('14:30');
    expect(wallTime(after)).toBe('14:30');
  });

  it('round-trips the calendar date through the zone', () => {
    const instant = zonedWallTimeToUtc('2026-08-04', '09:00', BUSINESS_TZ);

    expect(isoDateInZone(instant, BUSINESS_TZ)).toBe('2026-08-04');
  });

  it('keeps an early-morning job on its own local date, not the UTC one', () => {
    // 00:30 Eastern is 04:30 UTC the same day; 23:30 Eastern is the *next* UTC
    // day. The local date must win, or a late job lands on tomorrow's board.
    const lateNight = zonedWallTimeToUtc('2026-08-04', '23:30', BUSINESS_TZ);

    expect(lateNight.toISOString()).toBe('2026-08-05T03:30:00.000Z');
    expect(isoDateInZone(lateNight, BUSINESS_TZ)).toBe('2026-08-04');
  });
});

describe('parseTimeOfDay', () => {
  it.each([
    ['09:00', [9, 0]],
    ['9:00', [9, 0]],
    ['0930', [9, 30]],
    ['14:45', [14, 45]],
    ['00:00', [0, 0]],
  ])('parses %s', (input, expected) => {
    expect(parseTimeOfDay(input)).toEqual(expected);
  });

  it.each([undefined, null, '', 'lunchtime', '25:00', '10:75'])(
    'falls back to 09:00 for %s',
    (input) => {
      expect(parseTimeOfDay(input)).toEqual([9, 0]);
    },
  );
});

describe('addMonthsToIsoDate', () => {
  it('clamps to the shorter target month', () => {
    expect(addMonthsToIsoDate('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonthsToIsoDate('2024-01-31', 1)).toBe('2024-02-29');
  });

  it('crosses a year boundary', () => {
    expect(addMonthsToIsoDate('2026-11-15', 3)).toBe('2027-02-15');
  });
});
