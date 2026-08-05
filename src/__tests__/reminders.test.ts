import { describe, expect, it } from 'vitest';

import { JobStatus, SmsConsent } from 'src/constants/domain';
import { clampAlert } from 'src/lib/ops-alert';
import { buildReminderText, planReminder, type ReminderJob } from 'src/lib/reminders';

const ZONE = 'America/New_York';

const job = (overrides: Partial<ReminderJob> = {}): ReminderJob => ({
  id: 'job-1',
  name: 'Anna Sweet — 2026-08-06',
  // 13:10 UTC is 09:10 in Maine on daylight time.
  scheduledStart: '2026-08-06T13:10:00.000Z',
  status: JobStatus.SCHEDULED,
  reminderSentAt: null,
  client: {
    id: 'person-1',
    name: { firstName: 'Anna', lastName: 'Sweet' },
    phones: { primaryPhoneNumber: '2075776732', primaryPhoneCallingCode: '+1' },
    smsConsent: SmsConsent.UNKNOWN,
  },
  serviceLocation: { name: '4 Red Barn Circle, Scarborough' },
  ...overrides,
});

describe('planReminder', () => {
  it('sends to a scheduled visit for a contactable client', () => {
    const plan = planReminder(job(), ZONE);

    expect(plan.send).toBe(true);

    if (!plan.send) return;

    expect(plan.to).toBe('+12075776732');
    expect(plan.text).toContain('Anna');
    expect(plan.text).toContain('4 Red Barn Circle, Scarborough');
    // The time the client actually sees, not UTC.
    expect(plan.text).toContain('9:10 AM');
  });

  it('always carries the opt-out language', () => {
    const plan = planReminder(job(), ZONE);

    expect(plan.send && plan.text).toContain('STOP');
  });

  it('never texts the same visit twice', () => {
    const plan = planReminder(job({ reminderSentAt: '2026-08-05T21:00:00.000Z' }), ZONE);

    expect(plan.send).toBe(false);
    expect(!plan.send && plan.reason).toBe('already-sent');
  });

  it('refuses a client who opted out', () => {
    const plan = planReminder(
      job({
        client: {
          id: 'p',
          name: { firstName: 'Anna' },
          phones: { primaryPhoneNumber: '2075776732', primaryPhoneCallingCode: '+1' },
          smsConsent: SmsConsent.OPTED_OUT,
        },
      }),
      ZONE,
    );

    expect(plan.send).toBe(false);
    expect(!plan.send && plan.reason).toBe('opted-out');
  });

  it('still texts a client whose consent is merely unrecorded', () => {
    // UNKNOWN is the default on every contact. Treating it as a refusal would
    // mean nobody on the existing book ever gets a reminder.
    expect(planReminder(job(), ZONE).send).toBe(true);
  });

  it.each([JobStatus.CANCELLED, JobStatus.SKIPPED, JobStatus.COMPLETED])(
    'does not remind about a %s visit',
    (status) => {
      const plan = planReminder(job({ status }), ZONE);

      expect(plan.send).toBe(false);
      expect(!plan.send && plan.reason).toBe('cancelled');
    },
  );

  it('reminds about a confirmed visit as well as a scheduled one', () => {
    expect(planReminder(job({ status: JobStatus.CONFIRMED }), ZONE).send).toBe(true);
  });

  it('skips a job with no client attached', () => {
    const plan = planReminder(job({ client: null }), ZONE);

    expect(!plan.send && plan.reason).toBe('no-client');
  });

  it('skips a client with no phone number', () => {
    const plan = planReminder(
      job({ client: { id: 'p', name: { firstName: 'Anna' }, phones: {} } }),
      ZONE,
    );

    expect(!plan.send && plan.reason).toBe('no-phone');
  });

  it('assumes +1 when the calling code is missing', () => {
    const plan = planReminder(
      job({ client: { id: 'p', name: { firstName: 'A' }, phones: { primaryPhoneNumber: '2075776732' } } }),
      ZONE,
    );

    expect(plan.send && plan.to).toBe('+12075776732');
  });

  it('copes with a client who has no first name', () => {
    const plan = planReminder(
      job({
        client: {
          id: 'p',
          name: { firstName: '', lastName: 'Allison' },
          phones: { primaryPhoneNumber: '2075551234', primaryPhoneCallingCode: '+1' },
        },
      }),
      ZONE,
    );

    expect(plan.send).toBe(true);
    expect(plan.send && plan.text.startsWith('just confirming')).toBe(true);
  });
});

describe('buildReminderText', () => {
  it('fits in one or two SMS segments', () => {
    const text = buildReminderText({
      firstName: 'Lindsey',
      place: '12 Farmhouse Rd, Scarborough',
      timeLabel: '9:00 AM',
    });

    expect(text.length).toBeLessThan(320);
  });
});

describe('clampAlert', () => {
  it('leaves a short alert alone', () => {
    expect(clampAlert(['2 waiting:', '• a', '• b'])).toBe('2 waiting:\n• a\n• b');
  });

  it('truncates a long list and says how many were dropped', () => {
    const lines = ['Waiting:', ...Array.from({ length: 40 }, (_, i) => `• client-${i}@example.com`)];
    const alert = clampAlert(lines);

    expect(alert.length).toBeLessThanOrEqual(300);
    expect(alert).toMatch(/…and \d+ more\./);
  });
});
