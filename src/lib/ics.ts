/**
 * Reading a short-term rental's booking calendar.
 *
 * Airbnb, VRBO, Hospitable and Guesty all publish the same thing: an
 * unauthenticated .ics feed of when a property is occupied. The useful fact is
 * not the booking — it is the **checkout**, because that is the moment the
 * clean has to happen, usually before a same-day check-in.
 *
 * Written as pure functions over the raw text so the awkward parts — a booking
 * that is a block rather than a guest, an all-day event whose end date is
 * exclusive, a line folded across two lines — are testable without a network.
 */

export type IcsEvent = {
  uid: string;
  summary: string;
  /** First night occupied, "YYYY-MM-DD". */
  start: string;
  /**
   * The checkout date, "YYYY-MM-DD". iCal DTEND on an all-day event is
   * exclusive, which is exactly the checkout day, so it is used as-is.
   */
  end: string;
};

/**
 * Undo RFC 5545 line folding.
 *
 * A continued line starts with a space or tab, and its content belongs to the
 * line before. Airbnb folds long UIDs routinely, so parsing line-by-line
 * without this drops half of them.
 */
const unfold = (text: string): string[] =>
  text
    .replace(/\r\n/g, '\n')
    .replace(/\n[ \t]/g, '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

/** "DTEND;VALUE=DATE:20260814" → { name: 'DTEND', value: '20260814' } */
const splitLine = (line: string): { name: string; value: string } => {
  const colon = line.indexOf(':');

  if (colon === -1) {
    return { name: line.toUpperCase(), value: '' };
  }

  return {
    name: line.slice(0, colon).split(';')[0].toUpperCase(),
    value: line.slice(colon + 1).trim(),
  };
};

/** Both "20260814" and "20260814T150000Z" reduce to a calendar date. */
const toIsoDate = (value: string): string | null => {
  const match = /^(\d{4})(\d{2})(\d{2})/.exec(value);

  return match ? `${match[1]}-${match[2]}-${match[3]}` : null;
};

export const parseIcs = (text: string): IcsEvent[] => {
  const events: IcsEvent[] = [];
  let current: Partial<IcsEvent> | null = null;

  for (const line of unfold(text)) {
    if (line === 'BEGIN:VEVENT') {
      current = {};
      continue;
    }

    if (line === 'END:VEVENT') {
      if (current?.uid && current.start && current.end) {
        events.push({
          uid: current.uid,
          summary: current.summary ?? '',
          start: current.start,
          end: current.end,
        });
      }

      current = null;
      continue;
    }

    if (!current) {
      continue;
    }

    const { name, value } = splitLine(line);

    if (name === 'UID') current.uid = value;
    if (name === 'SUMMARY') current.summary = value;
    if (name === 'DTSTART') current.start = toIsoDate(value) ?? undefined;
    if (name === 'DTEND') current.end = toIsoDate(value) ?? undefined;
  }

  return events;
};

/**
 * Owner blocks, maintenance holds and "not available" entries.
 *
 * These occupy the calendar but nobody checks out of them, so cleaning after
 * one means sending a crew to an empty house. Airbnb writes "Airbnb (Not
 * available)" for a block and "Reserved" for a booking; VRBO and Hospitable use
 * their own wording, so this matches on intent rather than on one provider.
 */
const BLOCK_PATTERNS = [
  /not available/i,
  /unavailable/i,
  /^blocked/i,
  /owner (stay|block)/i,
  /maintenance/i,
];

export const isGuestStay = (event: IcsEvent): boolean =>
  !BLOCK_PATTERNS.some((pattern) => pattern.test(event.summary));

export type Turnover = {
  /** Stable across syncs, so re-reading the feed never duplicates a visit. */
  key: string;
  checkoutDate: string;
  summary: string;
};

/**
 * The cleans a feed implies, from `from` onwards.
 *
 * Past checkouts are dropped rather than back-filled: a feed carries months of
 * history, and nobody wants sixty retrospective visits appearing on the board
 * the first time a calendar is connected.
 */
export const turnoversFrom = (
  events: IcsEvent[],
  { locationId, from }: { locationId: string; from: string },
): Turnover[] => {
  const seen = new Set<string>();
  const turnovers: Turnover[] = [];

  for (const event of events) {
    if (!isGuestStay(event) || event.end < from) {
      continue;
    }

    // Keyed on the date, not the UID: providers reissue UIDs when a booking is
    // modified, and two bookings cannot check out of the same house on the same
    // day. Keying on UID would create a second visit every time a guest changed
    // their dates.
    const key = `ical:${locationId}:${event.end}`;

    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    turnovers.push({ key, checkoutDate: event.end, summary: event.summary });
  }

  return turnovers.sort((a, b) => a.checkoutDate.localeCompare(b.checkoutDate));
};
