/**
 * Shared domain vocabulary for The Maine Cleaning Co.
 *
 * These enums are the single source of truth for every SELECT field option key
 * used by the app. Object definitions, logic functions and front components all
 * import from here so an option can never drift between the schema and the code
 * that reads it.
 */

export enum PropertyType {
  RESIDENTIAL = 'RESIDENTIAL',
  COMMERCIAL = 'COMMERCIAL',
  VACATION_RENTAL = 'VACATION_RENTAL',
  MULTI_UNIT = 'MULTI_UNIT',
}

export enum EntryMethod {
  CLIENT_HOME = 'CLIENT_HOME',
  LOCKBOX = 'LOCKBOX',
  DOOR_CODE = 'DOOR_CODE',
  SMART_LOCK = 'SMART_LOCK',
  HIDDEN_KEY = 'HIDDEN_KEY',
  KEY_ON_FILE = 'KEY_ON_FILE',
  BUILDING_STAFF = 'BUILDING_STAFF',
}

export enum SuppliesProvidedBy {
  MAINE_CLEANING_CO = 'MAINE_CLEANING_CO',
  CLIENT = 'CLIENT',
  MIXED = 'MIXED',
}

export enum ServiceFrequency {
  WEEKLY = 'WEEKLY',
  BIWEEKLY = 'BIWEEKLY',
  EVERY_THREE_WEEKS = 'EVERY_THREE_WEEKS',
  EVERY_FOUR_WEEKS = 'EVERY_FOUR_WEEKS',
  MONTHLY = 'MONTHLY',
  QUARTERLY = 'QUARTERLY',
  ONE_TIME = 'ONE_TIME',
}

/**
 * How many days each frequency advances. MONTHLY and QUARTERLY are handled by
 * calendar-month arithmetic instead, so they are deliberately absent.
 *
 * EVERY_FOUR_WEEKS is a 28-day step, not a calendar month: it always lands on
 * the same weekday and produces 13 visits a year, which is what a client who
 * books "every four weeks" actually expects. Use MONTHLY when the client cares
 * about the date instead ("the 15th").
 */
export const FREQUENCY_INTERVAL_DAYS: Partial<Record<ServiceFrequency, number>> =
  {
    [ServiceFrequency.WEEKLY]: 7,
    [ServiceFrequency.BIWEEKLY]: 14,
    [ServiceFrequency.EVERY_THREE_WEEKS]: 21,
    [ServiceFrequency.EVERY_FOUR_WEEKS]: 28,
  };

export enum DayOfWeek {
  MONDAY = 'MONDAY',
  TUESDAY = 'TUESDAY',
  WEDNESDAY = 'WEDNESDAY',
  THURSDAY = 'THURSDAY',
  FRIDAY = 'FRIDAY',
  SATURDAY = 'SATURDAY',
  SUNDAY = 'SUNDAY',
}

/** Index matches JavaScript's `Date.prototype.getUTCDay()` (0 = Sunday). */
export const DAY_OF_WEEK_INDEX: Record<DayOfWeek, number> = {
  [DayOfWeek.SUNDAY]: 0,
  [DayOfWeek.MONDAY]: 1,
  [DayOfWeek.TUESDAY]: 2,
  [DayOfWeek.WEDNESDAY]: 3,
  [DayOfWeek.THURSDAY]: 4,
  [DayOfWeek.FRIDAY]: 5,
  [DayOfWeek.SATURDAY]: 6,
};

export enum ServicePlanStatus {
  ACTIVE = 'ACTIVE',
  PAUSED = 'PAUSED',
  CANCELLED = 'CANCELLED',
}

export enum ServiceType {
  STANDARD_CLEAN = 'STANDARD_CLEAN',
  DEEP_CLEAN = 'DEEP_CLEAN',
  MOVE_IN_OUT = 'MOVE_IN_OUT',
  POST_CONSTRUCTION = 'POST_CONSTRUCTION',
  TURNOVER = 'TURNOVER',
  OFFICE_CLEAN = 'OFFICE_CLEAN',
}

export enum JobStatus {
  SCHEDULED = 'SCHEDULED',
  CONFIRMED = 'CONFIRMED',
  IN_PROGRESS = 'IN_PROGRESS',
  COMPLETED = 'COMPLETED',
  NEEDS_RESCHEDULE = 'NEEDS_RESCHEDULE',
  SKIPPED = 'SKIPPED',
  CANCELLED = 'CANCELLED',
}

/** Statuses that still occupy a slot on the dispatch board. */
export const ACTIVE_JOB_STATUSES: JobStatus[] = [
  JobStatus.SCHEDULED,
  JobStatus.CONFIRMED,
  JobStatus.IN_PROGRESS,
];

export enum CleanerRole {
  LEAD = 'LEAD',
  CLEANER = 'CLEANER',
  TRAINEE = 'TRAINEE',
}

export enum MessageChannel {
  SMS = 'SMS',
  EMAIL = 'EMAIL',
  FACEBOOK = 'FACEBOOK',
  INSTAGRAM = 'INSTAGRAM',
  WEB_FORM = 'WEB_FORM',
}

export enum ConversationStatus {
  OPEN = 'OPEN',
  WAITING_ON_US = 'WAITING_ON_US',
  WAITING_ON_CLIENT = 'WAITING_ON_CLIENT',
  CLOSED = 'CLOSED',
}

export enum MessageDirection {
  INBOUND = 'INBOUND',
  OUTBOUND = 'OUTBOUND',
}

export enum DeliveryStatus {
  PENDING = 'PENDING',
  SENT = 'SENT',
  DELIVERED = 'DELIVERED',
  READ = 'READ',
  FAILED = 'FAILED',
  UNDELIVERED = 'UNDELIVERED',
}

export enum SmsConsent {
  UNKNOWN = 'UNKNOWN',
  OPTED_IN = 'OPTED_IN',
  OPTED_OUT = 'OPTED_OUT',
}

export enum LeadSource {
  WEBSITE = 'WEBSITE',
  REFERRAL = 'REFERRAL',
  GOOGLE = 'GOOGLE',
  FACEBOOK = 'FACEBOOK',
  INSTAGRAM = 'INSTAGRAM',
  REPEAT_CLIENT = 'REPEAT_CLIENT',
  OTHER = 'OTHER',
}

/**
 * Keywords the US carriers require every SMS sender to honour. Twilio's
 * Advanced Opt-Out also answers these, but we mirror them so the CRM's consent
 * record always matches what the carrier did.
 */
export const SMS_OPT_OUT_KEYWORDS = [
  'STOP',
  'STOPALL',
  'UNSUBSCRIBE',
  'CANCEL',
  'END',
  'QUIT',
];

export const SMS_OPT_IN_KEYWORDS = ['START', 'YES', 'UNSTOP'];
