import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineLogicFunction } from 'twenty-sdk/define';
import { jsonSchemaToInputSchema, type InputJsonSchema } from 'twenty-sdk/logic-function';

import { ConversationStatus } from 'src/constants/domain';
import { FN_ALERT_UNANSWERED_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import { clampAlert, sendOpsAlert } from 'src/lib/ops-alert';
import { triggerParams } from 'src/lib/trigger-payload';

const DEFAULT_THRESHOLD_HOURS = 4;
/** Business hours in the company's timezone. Nobody wants a 3am nag. */
const QUIET_BEFORE_HOUR = 7;
const QUIET_AFTER_HOUR = 20;

type StaleThread = { handle: string; channel: string; hoursWaiting: number };

type AlertResult = {
  checked: number;
  stale: StaleThread[];
  alerted: boolean;
  reason?: string;
};

const inputSchema: InputJsonSchema = {
  type: 'object',
  properties: {
    thresholdHours: {
      type: 'number',
      label: 'Hours before a thread counts as stale',
      description: 'Defaults to 4.',
    },
    force: {
      type: 'boolean',
      label: 'Ignore quiet hours',
      description: 'Send the alert even outside 7am–8pm.',
    },
  },
};

/**
 * Nag the office about clients still waiting.
 *
 * This exists because of one real email: "No one has contacted me yet, is this
 * a real company?" — sent by someone who had already been quoted. The message
 * was sitting in a mailbox nobody had open. Nothing was broken; there was just
 * no clock on it.
 *
 * A conversation counts as waiting when the client spoke last (`WAITING_ON_US`)
 * and nothing has happened since the threshold. The alert is one text listing
 * the handles, not one per thread, and it stays quiet overnight — an alarm that
 * goes off at 3am is an alarm that gets muted.
 */
const handler = async (payload: unknown): Promise<AlertResult> => {
  const params = triggerParams<{ thresholdHours?: number; force?: boolean }>(payload);
  const timeZone = process.env.BUSINESS_TIMEZONE || 'America/New_York';

  const thresholdHours =
    Number.isFinite(params.thresholdHours) && Number(params.thresholdHours) > 0
      ? Number(params.thresholdHours)
      : DEFAULT_THRESHOLD_HOURS;

  const cutoff = new Date(Date.now() - thresholdHours * 3_600_000);
  const client = new CoreApiClient();

  const { conversations } = await client.query({
    conversations: {
      __args: {
        filter: {
          and: [
            { status: { eq: ConversationStatus.WAITING_ON_US } },
            { lastMessageAt: { lte: cutoff.toISOString() } },
          ],
        },
        first: 50,
        orderBy: [{ lastMessageAt: 'AscNullsLast' }],
      },
      edges: { node: { id: true, channel: true, contactHandle: true, lastMessageAt: true } },
    },
  });

  const edges = (conversations?.edges ?? []) as Array<{
    node: { channel?: string | null; contactHandle?: string | null; lastMessageAt?: string | null };
  }>;

  const stale: StaleThread[] = edges.map((edge) => ({
    handle: edge.node.contactHandle ?? 'unknown',
    channel: edge.node.channel ?? 'SMS',
    hoursWaiting: edge.node.lastMessageAt
      ? Math.floor((Date.now() - Date.parse(edge.node.lastMessageAt)) / 3_600_000)
      : 0,
  }));

  const result: AlertResult = { checked: edges.length, stale, alerted: false };

  if (stale.length === 0) {
    return result;
  }

  const localHour = Number(
    new Intl.DateTimeFormat('en-US', { hour: 'numeric', hour12: false, timeZone }).format(
      new Date(),
    ),
  );

  if (params.force !== true && (localHour < QUIET_BEFORE_HOUR || localHour >= QUIET_AFTER_HOUR)) {
    result.reason = `Quiet hours (${localHour}:00 local) — the alert was held.`;

    return result;
  }

  const alert = clampAlert([
    `${stale.length} client${stale.length === 1 ? '' : 's'} waiting on a reply:`,
    ...stale.map((thread) => `• ${thread.handle} (${thread.hoursWaiting}h)`),
  ]);

  const delivered = await sendOpsAlert(alert);

  result.alerted = delivered.sent;
  result.reason = delivered.reason;

  return result;
};

export default defineLogicFunction({
  universalIdentifier: FN_ALERT_UNANSWERED_UNIVERSAL_IDENTIFIER,
  name: 'alert-unanswered',
  description:
    'Text the office when a client has been waiting on a reply too long. Quiet overnight.',
  timeoutSeconds: 60,
  // Hourly on the half hour, so it never competes with the other crons.
  cronTriggerSettings: { pattern: '30 * * * *' },
  handler,
  toolTriggerSettings: { inputSchema },
  workflowActionTriggerSettings: {
    label: 'Alert on Unanswered Threads',
    icon: 'IconAlarm',
    inputSchema: jsonSchemaToInputSchema(inputSchema),
    outputSchema: [
      { type: 'object', properties: { checked: { type: 'number' }, alerted: { type: 'boolean' } } },
    ],
  },
});
