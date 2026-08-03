/**
 * Timezone-correct conversions between a business-local wall clock and UTC.
 *
 * Maine is on Eastern time, so it shifts by an hour twice a year. A job booked
 * for "9am every other Tuesday" has to stay at 9am through both changeovers,
 * which means the *calendar date and wall time* are the source of truth and the
 * UTC instant is derived — never the other way round.
 *
 * Implemented on `Intl.DateTimeFormat` rather than a date library so the app
 * ships no extra runtime dependency into the logic-function sandbox.
 *
 * Known limit: on the spring-forward morning, 02:00–02:59 local does not exist.
 * A time inside that gap resolves to 01:xx rather than 03:xx, and two plans
 * booked at 01:30 and 02:30 land on the same instant that one day. Nobody
 * schedules a house clean for 2am, which is why this is documented rather than
 * handled — but it is a real edge, not an oversight.
 */

/** How far the given zone was from UTC at a given instant, in milliseconds. */
const timeZoneOffsetMs = (instant: Date, timeZone: string): number => {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const parts: Record<string, number> = {};
  for (const part of formatter.formatToParts(instant)) {
    if (part.type !== 'literal') {
      parts[part.type] = Number(part.value);
    }
  }

  // Some ICU builds render midnight as hour "24" — normalise it back to 0.
  const asIfUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour % 24,
    parts.minute,
    parts.second,
  );

  return asIfUtc - instant.getTime();
};

/**
 * Turn a wall-clock time in `timeZone` into the UTC instant it refers to.
 *
 * The offset is applied twice: the first pass guesses using the offset at the
 * naive instant, the second corrects it using the offset at the guessed
 * instant. That second pass is what makes the days either side of a DST switch
 * land on the right hour.
 */
export const zonedWallTimeToUtc = (
  isoDate: string,
  timeOfDay: string,
  timeZone: string,
): Date => {
  const [year, month, day] = isoDate.split('-').map(Number);
  const [hour, minute] = parseTimeOfDay(timeOfDay);

  const naive = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  const firstPass = naive - timeZoneOffsetMs(new Date(naive), timeZone);
  const secondPass = naive - timeZoneOffsetMs(new Date(firstPass), timeZone);

  return new Date(secondPass);
};

/** Parse "09:00" / "9:00" / "0900" into [hour, minute], falling back to 09:00. */
export const parseTimeOfDay = (timeOfDay: string | null | undefined): [number, number] => {
  const match = /^(\d{1,2}):?(\d{2})$/.exec((timeOfDay ?? '').trim());

  if (!match) {
    return [9, 0];
  }

  const hour = Number(match[1]);
  const minute = Number(match[2]);

  if (hour > 23 || minute > 59) {
    return [9, 0];
  }

  return [hour, minute];
};

/** The calendar date in `timeZone` at a given instant, as "YYYY-MM-DD". */
export const isoDateInZone = (instant: Date, timeZone: string): string =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(instant);

/** Add whole days to a "YYYY-MM-DD" string, staying on the calendar. */
export const addDaysToIsoDate = (isoDate: string, days: number): string => {
  const [year, month, day] = isoDate.split('-').map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day + days));

  return shifted.toISOString().slice(0, 10);
};

/**
 * Add whole months, clamping to the end of the target month so 31 January plus
 * one month is 28 (or 29) February rather than spilling into March.
 */
export const addMonthsToIsoDate = (isoDate: string, months: number): string => {
  const [year, month, day] = isoDate.split('-').map(Number);
  const targetMonthStart = new Date(Date.UTC(year, month - 1 + months, 1));
  const daysInTargetMonth = new Date(
    Date.UTC(targetMonthStart.getUTCFullYear(), targetMonthStart.getUTCMonth() + 1, 0),
  ).getUTCDate();

  targetMonthStart.setUTCDate(Math.min(day, daysInTargetMonth));

  return targetMonthStart.toISOString().slice(0, 10);
};

/** Day of week for a "YYYY-MM-DD" string, 0 = Sunday, matching `getUTCDay()`. */
export const isoDateWeekday = (isoDate: string): number => {
  const [year, month, day] = isoDate.split('-').map(Number);

  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
};

/** Move forward to the next occurrence of `weekday`, or stay put if already on it. */
export const advanceToWeekday = (isoDate: string, weekday: number): string => {
  const delta = (weekday - isoDateWeekday(isoDate) + 7) % 7;

  return delta === 0 ? isoDate : addDaysToIsoDate(isoDate, delta);
};

/** Whole days between two "YYYY-MM-DD" strings (b − a). Negative when b precedes a. */
export const daysBetweenIsoDates = (a: string, b: string): number => {
  const [ay, am, ad] = a.split('-').map(Number);
  const [by, bm, bd] = b.split('-').map(Number);

  return Math.round(
    (Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86_400_000,
  );
};

/** Whole months between two "YYYY-MM-DD" strings, ignoring the day of month. */
export const monthsBetweenIsoDates = (a: string, b: string): number => {
  const [ay, am] = a.split('-').map(Number);
  const [by, bm] = b.split('-').map(Number);

  return (by - ay) * 12 + (bm - am);
};

/** Format an instant as a short local time, e.g. "9:00 AM". */
export const formatTimeInZone = (instant: Date, timeZone: string): string =>
  new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: 'numeric',
    minute: '2-digit',
  }).format(instant);
