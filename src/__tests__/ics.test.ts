import { describe, expect, it } from 'vitest';

import { isGuestStay, parseIcs, turnoversFrom } from 'src/lib/ics';

/** A real-shaped Airbnb export: all-day events, CRLF endings, a folded UID. */
const AIRBNB = [
  'BEGIN:VCALENDAR',
  'PRODID:-//Airbnb Inc//Hosting Calendar 1.0.0//EN',
  'VERSION:2.0',
  'BEGIN:VEVENT',
  'DTSTART;VALUE=DATE:20260810',
  'DTEND;VALUE=DATE:20260814',
  'SUMMARY:Reserved',
  'UID:1a2b3c4d5e6f7g8h9i0j-very-long-identifier-that-airbnb',
  ' -folds-across-lines@airbnb.com',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'DTSTART;VALUE=DATE:20260814',
  'DTEND;VALUE=DATE:20260817',
  'SUMMARY:Reserved',
  'UID:second-booking@airbnb.com',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'DTSTART;VALUE=DATE:20260901',
  'DTEND;VALUE=DATE:20260905',
  'SUMMARY:Airbnb (Not available)',
  'UID:owner-block@airbnb.com',
  'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n');

describe('parseIcs', () => {
  it('reads every event', () => {
    expect(parseIcs(AIRBNB)).toHaveLength(3);
  });

  it('rejoins a folded UID instead of truncating it', () => {
    expect(parseIcs(AIRBNB)[0].uid).toBe(
      '1a2b3c4d5e6f7g8h9i0j-very-long-identifier-that-airbnb-folds-across-lines@airbnb.com',
    );
  });

  it('turns compact dates into calendar dates', () => {
    expect(parseIcs(AIRBNB)[0]).toMatchObject({ start: '2026-08-10', end: '2026-08-14' });
  });

  it('handles a timestamped DTEND as well as an all-day one', () => {
    const events = parseIcs(
      [
        'BEGIN:VCALENDAR',
        'BEGIN:VEVENT',
        'UID:x@vrbo.com',
        'DTSTART:20260810T160000Z',
        'DTEND:20260814T100000Z',
        'SUMMARY:Booked',
        'END:VEVENT',
        'END:VCALENDAR',
      ].join('\n'),
    );

    expect(events[0].end).toBe('2026-08-14');
  });

  it('ignores an event missing the fields that matter', () => {
    const events = parseIcs(
      ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'SUMMARY:Nothing useful', 'END:VEVENT', 'END:VCALENDAR'].join(
        '\n',
      ),
    );

    expect(events).toEqual([]);
  });

  it('returns nothing for a page that is not a calendar at all', () => {
    expect(parseIcs('<html><body>Not found</body></html>')).toEqual([]);
  });
});

describe('isGuestStay', () => {
  it.each([
    'Airbnb (Not available)',
    'Blocked',
    'Owner stay',
    'Maintenance — new mattress',
    'UNAVAILABLE',
  ])('treats "%s" as a block, not a guest', (summary) => {
    expect(isGuestStay({ uid: 'u', summary, start: '2026-08-10', end: '2026-08-14' })).toBe(false);
  });

  it.each(['Reserved', 'Booked', 'CONFIRMED - Smith party of 4', ''])(
    'treats "%s" as a guest stay',
    (summary) => {
      expect(isGuestStay({ uid: 'u', summary, start: '2026-08-10', end: '2026-08-14' })).toBe(true);
    },
  );
});

describe('turnoversFrom', () => {
  const from = { locationId: 'loc-1', from: '2026-08-01' };

  it('makes a clean out of each checkout, not each check-in', () => {
    // DTEND on an all-day booking is exclusive, which is the checkout day.
    expect(turnoversFrom(parseIcs(AIRBNB), from).map((t) => t.checkoutDate)).toEqual([
      '2026-08-14',
      '2026-08-17',
    ]);
  });

  it('does not send a crew to clean after an owner block', () => {
    expect(turnoversFrom(parseIcs(AIRBNB), from).some((t) => t.checkoutDate === '2026-09-05')).toBe(
      false,
    );
  });

  it('collapses a back-to-back checkout and check-in into one clean', () => {
    // The second booking starts the day the first ends. That is one turnover,
    // not two — and it is the tightest, most important one on the calendar.
    const keys = turnoversFrom(parseIcs(AIRBNB), from).map((t) => t.key);

    expect(new Set(keys).size).toBe(keys.length);
  });

  it('keys on the date so a modified booking does not duplicate the visit', () => {
    // Providers reissue the UID when a guest changes their dates. Two bookings
    // cannot check out of one house on one day, so the date is the stable key.
    expect(turnoversFrom(parseIcs(AIRBNB), from)[0].key).toBe('ical:loc-1:2026-08-14');
  });

  it('ignores history rather than back-filling months of it', () => {
    expect(turnoversFrom(parseIcs(AIRBNB), { locationId: 'loc-1', from: '2026-08-16' })).toHaveLength(
      1,
    );
  });

  it('returns them in date order', () => {
    const dates = turnoversFrom(parseIcs(AIRBNB), from).map((t) => t.checkoutDate);

    expect([...dates].sort()).toEqual(dates);
  });
});
