import { JobStatus, SmsConsent } from 'src/constants/domain';
import { formatTimeInZone } from 'src/lib/time';

/**
 * Deciding who gets a reminder, and what it says.
 *
 * Written as pure functions because the cost of a mistake here is asymmetric:
 * a missed reminder is the status quo, a wrong one is a text to a real client
 * about a clean that is not happening. Every rule below is testable without a
 * schedule or a phone.
 */

export type ReminderJob = {
  id: string;
  name?: string | null;
  scheduledStart?: string | null;
  status?: string | null;
  reminderSentAt?: string | null;
  clientId?: string | null;
  client?: {
    id?: string;
    name?: { firstName?: string | null; lastName?: string | null } | null;
    phones?: { primaryPhoneNumber?: string | null; primaryPhoneCallingCode?: string | null } | null;
    smsConsent?: string | null;
  } | null;
  serviceLocation?: { name?: string | null } | null;
};

export type ReminderSkipReason =
  | 'already-sent'
  | 'no-client'
  | 'no-phone'
  | 'opted-out'
  | 'cancelled';

export type ReminderPlan =
  | { send: true; jobId: string; to: string; firstName: string; text: string; when: string }
  | { send: false; jobId: string; reason: ReminderSkipReason; label: string };

/** Statuses worth reminding about. A skipped or cancelled visit is not one. */
const REMINDABLE: string[] = [JobStatus.SCHEDULED, JobStatus.CONFIRMED];

const fullPhone = (job: ReminderJob): string => {
  const number = (job.client?.phones?.primaryPhoneNumber ?? '').replace(/\D/g, '');

  if (!number) {
    return '';
  }

  const code = (job.client?.phones?.primaryPhoneCallingCode ?? '+1').replace(/[^\d+]/g, '');

  return `${code.startsWith('+') ? code : `+${code}`}${number}`;
};

/**
 * The message itself.
 *
 * Short on purpose — one SMS segment where possible, since every client on the
 * list gets one of these before every visit. It names the company (a text from
 * an unknown number is otherwise just alarming), the place, and the time, and
 * it carries the opt-out language the carriers require on an automated send.
 */
export const buildReminderText = (
  { firstName, place, timeLabel }: { firstName: string; place: string; timeLabel: string },
  businessName = 'The Maine Cleaning Co',
): string => {
  const greeting = firstName ? `Hi ${firstName} — ` : '';

  return (
    `${greeting}just confirming ${businessName} will be at ${place} tomorrow at ${timeLabel}. ` +
    'Reply here if that no longer works. Reply STOP to opt out.'
  );
};

export const planReminder = (job: ReminderJob, timeZone: string): ReminderPlan => {
  const label = job.name ?? job.id;

  if (job.reminderSentAt) {
    return { send: false, jobId: job.id, reason: 'already-sent', label };
  }

  if (!REMINDABLE.includes(job.status ?? '')) {
    return { send: false, jobId: job.id, reason: 'cancelled', label };
  }

  if (!job.client) {
    return { send: false, jobId: job.id, reason: 'no-client', label };
  }

  // Only an explicit opt-out blocks. UNKNOWN is the default on every contact
  // and these are existing clients on a standing schedule, not cold outreach.
  if (job.client.smsConsent === SmsConsent.OPTED_OUT) {
    return { send: false, jobId: job.id, reason: 'opted-out', label };
  }

  const to = fullPhone(job);

  if (!to) {
    return { send: false, jobId: job.id, reason: 'no-phone', label };
  }

  if (!job.scheduledStart) {
    return { send: false, jobId: job.id, reason: 'cancelled', label };
  }

  const timeLabel = formatTimeInZone(new Date(job.scheduledStart), timeZone);
  const firstName = (job.client.name?.firstName ?? '').trim();

  return {
    send: true,
    jobId: job.id,
    to,
    firstName,
    when: job.scheduledStart,
    text: buildReminderText({
      firstName,
      place: job.serviceLocation?.name ?? 'your place',
      timeLabel,
    }),
  };
};
