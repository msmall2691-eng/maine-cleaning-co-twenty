import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineLogicFunction } from 'twenty-sdk/define';
import { jsonSchemaToInputSchema, type InputJsonSchema } from 'twenty-sdk/logic-function';

import { FN_SYNC_EMAIL_INBOX_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import { recordInboundMessage } from 'src/lib/conversations';
import { decide, type RawMessage, type SkipReason } from 'src/lib/email-bridge';
import { triggerParams } from 'src/lib/trigger-payload';

const DEFAULT_LOOKBACK_HOURS = 72;
const MAX_MESSAGES_PER_RUN = 200;

type SyncSummary = {
  considered: number;
  mirrored: number;
  alreadyPresent: number;
  skipped: Record<SkipReason, number>;
  /** Addresses that were skipped for being unknown, so they are not invisible. */
  unknownSenders: string[];
  since: string;
  errors: string[];
};

const inputSchema: InputJsonSchema = {
  type: 'object',
  properties: {
    lookbackHours: {
      type: 'number',
      label: 'Hours to look back',
      description: 'How far back to check for email the inbox has not seen yet. Defaults to 72.',
    },
    includeUnknownSenders: {
      type: 'boolean',
      label: 'Include senders who are not contacts',
      description:
        'Off by default. Turning it on pulls in cold sales mail and notifications too.',
    },
  },
};

/**
 * Mirror synced email into the omni-channel inbox.
 *
 * Twenty's mailbox sync fills its own Message model; the inbox reads this app's
 * Conversation model. Nothing joined the two, so the Email tab stayed empty
 * while Gmail sync worked perfectly — the messages were simply in a different
 * table. This copies the client-facing ones across so an email and a text from
 * the same person land in one thread.
 *
 * Copying, not moving: the mailbox and the contact timeline are untouched, and
 * the CRM remains a read-only consumer of Gmail. Re-running is free —
 * `externalMessageId` is derived from the message id, so a message already
 * mirrored is recognised and skipped.
 */
const handler = async (payload: unknown): Promise<SyncSummary> => {
  const params = triggerParams<{ lookbackHours?: number; includeUnknownSenders?: boolean }>(
    payload,
  );

  const lookbackHours =
    Number.isFinite(params.lookbackHours) && Number(params.lookbackHours) > 0
      ? Math.min(Number(params.lookbackHours), 24 * 90)
      : DEFAULT_LOOKBACK_HOURS;

  const since = new Date(Date.now() - lookbackHours * 3_600_000).toISOString();

  const summary: SyncSummary = {
    considered: 0,
    mirrored: 0,
    alreadyPresent: 0,
    skipped: { outbound: 0, 'no-sender': 0, self: 0, 'unknown-sender': 0, 'empty-body': 0 },
    unknownSenders: [],
    since,
    errors: [],
  };

  const client = new CoreApiClient();

  const { messages } = await client.query({
    messages: {
      __args: {
        filter: { receivedAt: { gte: since } },
        first: MAX_MESSAGES_PER_RUN,
        orderBy: [{ receivedAt: 'DescNullsLast' }],
      },
      edges: {
        node: {
          id: true,
          subject: true,
          text: true,
          receivedAt: true,
          messageParticipants: {
            edges: { node: { role: true, handle: true, displayName: true, personId: true } },
          },
          messageChannelMessageAssociations: { edges: { node: { direction: true } } },
        },
      },
    },
  });

  const edges = (messages?.edges ?? []) as Array<{ node: RawMessage }>;

  // Oldest first, so a thread's messages arrive in the order they were sent.
  for (const edge of [...edges].reverse()) {
    summary.considered += 1;

    const decision = decide(edge.node, {
      includeUnknownSenders: params.includeUnknownSenders === true,
    });

    if (!decision.mirror) {
      summary.skipped[decision.reason] += 1;

      if (decision.reason === 'unknown-sender' && decision.handle) {
        if (!summary.unknownSenders.includes(decision.handle)) {
          summary.unknownSenders.push(decision.handle);
        }
      }

      continue;
    }

    try {
      const result = await recordInboundMessage(client, decision.message);

      if (result.duplicate) {
        summary.alreadyPresent += 1;
      } else {
        summary.mirrored += 1;
      }
    } catch (error) {
      // One bad email must not stop the rest of the batch. The next run will
      // try it again, since nothing was written for it.
      summary.errors.push(
        `${decision.message.contactHandle}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  if (edges.length >= MAX_MESSAGES_PER_RUN) {
    summary.errors.push(
      `Only the newest ${MAX_MESSAGES_PER_RUN} emails in the window were checked. ` +
        'Run again with a shorter lookbackHours to be sure nothing was missed.',
    );
  }

  return summary;
};

export default defineLogicFunction({
  universalIdentifier: FN_SYNC_EMAIL_INBOX_UNIVERSAL_IDENTIFIER,
  name: 'sync-email-inbox',
  description:
    "Copy client email from Twenty's mailbox sync into the omni-channel inbox, so a " +
    'reply by email lands in the same thread as their texts. Safe to run repeatedly.',
  timeoutSeconds: 120,
  handler,
  // Every 10 minutes. Gmail sync itself is periodic, so this is the second half
  // of a delay the office already lives with — often enough to feel live,
  // seldom enough that it is not hammering the API all day.
  cronTriggerSettings: { pattern: '*/10 * * * *' },
  toolTriggerSettings: { inputSchema },
  workflowActionTriggerSettings: {
    label: 'Sync Email to Inbox',
    icon: 'IconMailForward',
    inputSchema: jsonSchemaToInputSchema(inputSchema),
    outputSchema: [
      {
        type: 'object',
        properties: {
          considered: { type: 'number' },
          mirrored: { type: 'number' },
          alreadyPresent: { type: 'number' },
        },
      },
    ],
  },
});
