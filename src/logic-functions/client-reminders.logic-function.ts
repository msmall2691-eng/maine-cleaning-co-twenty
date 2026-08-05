import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineLogicFunction } from 'twenty-sdk/define';
import { jsonSchemaToInputSchema, type InputJsonSchema } from 'twenty-sdk/logic-function';

import { DeliveryStatus, MessageChannel } from 'src/constants/domain';
import { FN_CLIENT_REMINDERS_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import { recordInboundMessage, recordOutboundMessage } from 'src/lib/conversations';
import { clampAlert, sendOpsAlert } from 'src/lib/ops-alert';
import { planReminder, type ReminderJob, type ReminderSkipReason } from 'src/lib/reminders';
import { addDaysToIsoDate, isoDateInZone } from 'src/lib/time';
import { triggerParams } from 'src/lib/trigger-payload';
import { sendTwilioSms } from 'src/lib/twilio';

type ReminderLine = { jobId: string; to: string; text: string };

type ReminderResult = {
  mode: 'preview' | 'send';
  date: string;
  toSend: ReminderLine[];
  skipped: Array<{ label: string; reason: ReminderSkipReason }>;
  sent: number;
  failed: Array<{ jobId: string; error: string }>;
  alert?: string;
};

const inputSchema: InputJsonSchema = {
  type: 'object',
  properties: {
    date: {
      type: 'string',
      label: 'Date to remind about',
      description: 'YYYY-MM-DD. Defaults to tomorrow.',
    },
    confirm: {
      type: 'boolean',
      label: 'Actually send',
      description:
        'Off by default. Without it this only shows what would go out, and texts nobody.',
    },
  },
};

/**
 * Tomorrow's "we'll be there" texts.
 *
 * Two modes on purpose. The nightly cron runs the **preview**: it works out
 * who would be texted and sends that list to the office as one message, and
 * texts no clients at all. Sending only happens when someone passes
 * `confirm: true`. Meg asked to approve each batch before it goes, and the
 * safe default has to be the one a mistake lands on — an automated text about
 * a clean that is not happening is worse than no text.
 *
 * `reminderSentAt` on the job is what makes a second run harmless: a client
 * already reminded is skipped, so approving twice cannot double-text anyone.
 */
const handler = async (payload: unknown): Promise<ReminderResult> => {
  const params = triggerParams<{ date?: string; confirm?: boolean }>(payload);
  const client = new CoreApiClient();
  const timeZone = process.env.BUSINESS_TIMEZONE || 'America/New_York';
  const confirm = params.confirm === true;

  const date =
    (params.date ?? '').trim() || addDaysToIsoDate(isoDateInZone(new Date(), timeZone), 1);

  const result: ReminderResult = {
    mode: confirm ? 'send' : 'preview',
    date,
    toSend: [],
    skipped: [],
    sent: 0,
    failed: [],
  };

  const { cleaningJobs } = await client.query({
    cleaningJobs: {
      __args: {
        filter: {
          and: [
            { scheduledStart: { gte: `${addDaysToIsoDate(date, -1)}T00:00:00.000Z` } },
            { scheduledStart: { lte: `${addDaysToIsoDate(date, 2)}T00:00:00.000Z` } },
          ],
        },
        first: 200,
        orderBy: [{ scheduledStart: 'AscNullsLast' }],
      },
      edges: {
        node: {
          id: true,
          name: true,
          scheduledStart: true,
          status: true,
          reminderSentAt: true,
          clientId: true,
          // One hop from the job, so this resolves — unlike going via the
          // property, which Twenty will not follow twice.
          client: {
            id: true,
            smsConsent: true,
            name: { firstName: true, lastName: true },
            phones: { primaryPhoneNumber: true, primaryPhoneCallingCode: true },
          },
          serviceLocation: { name: true },
        },
      },
    },
  });

  // The UTC window above is deliberately loose; this is the real filter, in the
  // business's own timezone.
  const jobs = ((cleaningJobs?.edges ?? []) as Array<{ node: ReminderJob }>)
    .map((edge) => edge.node)
    .filter((job) => job.scheduledStart && isoDateInZone(new Date(job.scheduledStart), timeZone) === date);

  for (const job of jobs) {
    const plan = planReminder(job, timeZone);

    if (!plan.send) {
      result.skipped.push({ label: plan.label, reason: plan.reason });
      continue;
    }

    result.toSend.push({ jobId: plan.jobId, to: plan.to, text: plan.text });

    if (!confirm) {
      continue;
    }

    try {
      const sent = await sendTwilioSms({
        accountSid: process.env.TWILIO_ACCOUNT_SID ?? '',
        authToken: process.env.TWILIO_AUTH_TOKEN ?? '',
        to: plan.to,
        body: plan.text,
        from: process.env.TWILIO_FROM_NUMBER,
        messagingServiceSid: process.env.TWILIO_MESSAGING_SERVICE_SID,
      });

      if (!sent.ok) {
        result.failed.push({ jobId: plan.jobId, error: sent.errorMessage ?? 'unknown' });
        continue;
      }

      // Stamped only after Twilio accepted it. Stamping first would mean a
      // failed send is never retried.
      await client.mutation({
        updateCleaningJob: {
          __args: { id: plan.jobId, data: { reminderSentAt: new Date().toISOString() } },
          id: true,
        },
      });

      await recordReminderInThread(client, plan.to, plan.text, sent.sid);
      result.sent += 1;
    } catch (error) {
      result.failed.push({
        jobId: plan.jobId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  if (!confirm && result.toSend.length > 0) {
    const alert = clampAlert([
      `${result.toSend.length} reminder${result.toSend.length === 1 ? '' : 's'} ready for ${date}:`,
      ...result.toSend.map((line) => `• ${line.to}`),
      'Approve in the CRM to send.',
    ]);

    const delivered = await sendOpsAlert(alert);

    result.alert = delivered.sent ? alert : (delivered.reason ?? 'alert not sent');
  }

  return result;
};

/**
 * Put the reminder in the client's thread, so the inbox shows what they were
 * told. Without this, someone replying "actually Friday" has no context above
 * their message.
 */
const recordReminderInThread = async (
  client: CoreApiClient,
  to: string,
  text: string,
  sid: string | undefined,
): Promise<void> => {
  try {
    // Reuse the ingestion path purely to find-or-create the thread for this
    // number, then write the outbound message into it.
    const thread = await recordInboundMessage(client, {
      channel: MessageChannel.SMS,
      contactHandle: to,
      body: text,
      externalMessageId: `reminder-thread:${sid ?? to}`,
    });

    await recordOutboundMessage(client, {
      conversationId: thread.conversationId,
      channel: MessageChannel.SMS,
      body: text,
      toHandle: to,
      externalMessageId: sid ? `twilio:${sid}` : undefined,
      deliveryStatus: DeliveryStatus.SENT,
    });
  } catch {
    // The text has already gone. Failing to log it must not look like a failure
    // to send it.
  }
};

export default defineLogicFunction({
  universalIdentifier: FN_CLIENT_REMINDERS_UNIVERSAL_IDENTIFIER,
  name: 'client-reminders',
  description:
    "Tomorrow's appointment reminders. Shows what would be sent by default; only texts " +
    'clients when explicitly confirmed. Never texts the same visit twice.',
  timeoutSeconds: 120,
  handler,
  // 21:00 UTC — 5pm in Maine on daylight time, late enough that the day's
  // reschedules have settled and early enough that the office is still around
  // to approve.
  cronTriggerSettings: { pattern: '0 21 * * *' },
  toolTriggerSettings: { inputSchema },
  workflowActionTriggerSettings: {
    label: 'Client Reminders',
    icon: 'IconBellRinging',
    inputSchema: jsonSchemaToInputSchema(inputSchema),
    outputSchema: [
      {
        type: 'object',
        properties: {
          mode: { type: 'string' },
          date: { type: 'string' },
          sent: { type: 'number' },
        },
      },
    ],
  },
});
