import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineLogicFunction } from 'twenty-sdk/define';
import { Response, type RoutePayload } from 'twenty-sdk/logic-function';

import { ConversationStatus, DeliveryStatus } from 'src/constants/domain';
import { FN_TWILIO_STATUS_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import { isValidTwilioSignature, parseFormEncodedBody } from 'src/lib/twilio';

/** Twilio's message lifecycle mapped onto ours. */
const STATUS_MAP: Record<string, DeliveryStatus> = {
  queued: DeliveryStatus.PENDING,
  accepted: DeliveryStatus.PENDING,
  scheduled: DeliveryStatus.PENDING,
  sending: DeliveryStatus.PENDING,
  sent: DeliveryStatus.SENT,
  delivered: DeliveryStatus.DELIVERED,
  read: DeliveryStatus.READ,
  undelivered: DeliveryStatus.UNDELIVERED,
  failed: DeliveryStatus.FAILED,
  canceled: DeliveryStatus.FAILED,
};

/**
 * Delivery receipts for texts we sent.
 *
 * This is what turns "we texted them" into "the text actually arrived". A
 * failure here reopens the thread, because a message that never landed is
 * indistinguishable to the client from one that was never sent — and the crew
 * showing up unannounced is the expensive version of that mistake.
 */
const handler = async (event: RoutePayload) => {
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const statusUrl = process.env.TWILIO_STATUS_CALLBACK_URL;

  if (!authToken || !statusUrl) {
    return new Response('Twilio credentials are not configured.', { status: 503 });
  }

  const params = parseFormEncodedBody(event.rawBody, event.body);

  if (
    !isValidTwilioSignature({
      authToken,
      signature: event.headers['x-twilio-signature'],
      url: statusUrl,
      params,
    })
  ) {
    return new Response('Invalid signature.', { status: 403 });
  }

  const messageSid = params.MessageSid || params.SmsSid;
  const deliveryStatus = STATUS_MAP[(params.MessageStatus ?? '').toLowerCase()];

  if (!messageSid || !deliveryStatus) {
    return new Response('', { status: 204 });
  }

  const client = new CoreApiClient();

  const { channelMessages } = await client.query({
    channelMessages: {
      __args: { filter: { externalMessageId: { eq: messageSid } }, first: 1 },
      edges: { node: { id: true, conversationId: true, deliveryStatus: true } },
    },
  });

  const message = channelMessages?.edges?.[0]?.node;

  if (!message) {
    return new Response('', { status: 204 });
  }

  // Twilio does not promise callbacks arrive in order, and it retries. A `sent`
  // landing after `delivered` would otherwise walk the message backwards and
  // leave it permanently showing the earlier state. Rank the statuses and only
  // ever move forward — except into a failure, which always wins because it is
  // the one the office actually needs to see.
  if (!isProgression(message.deliveryStatus, deliveryStatus)) {
    return new Response('', { status: 204 });
  }

  const errorMessage =
    params.ErrorCode || params.ErrorMessage
      ? `Twilio ${params.ErrorCode ?? ''} ${params.ErrorMessage ?? ''}`.trim()
      : undefined;

  await client.mutation({
    updateChannelMessage: {
      __args: {
        id: message.id,
        data: { deliveryStatus, ...(errorMessage ? { errorMessage } : {}) },
      },
      id: true,
    },
  });

  const failed =
    deliveryStatus === DeliveryStatus.FAILED || deliveryStatus === DeliveryStatus.UNDELIVERED;

  if (failed && message.conversationId) {
    await client.mutation({
      updateConversation: {
        __args: {
          id: message.conversationId,
          data: { status: ConversationStatus.WAITING_ON_US, isUnread: true },
        },
        id: true,
      },
    });
  }

  return new Response('', { status: 204 });
};

/** How far along the delivery lifecycle each status sits. */
const STATUS_RANK: Record<string, number> = {
  [DeliveryStatus.PENDING]: 0,
  [DeliveryStatus.SENT]: 1,
  [DeliveryStatus.DELIVERED]: 2,
  [DeliveryStatus.READ]: 3,
};

const isProgression = (
  current: string | null | undefined,
  next: DeliveryStatus,
): boolean => {
  if (next === DeliveryStatus.FAILED || next === DeliveryStatus.UNDELIVERED) {
    return true;
  }

  // Failure is terminal. Twilio does not order its callbacks, so a stale `sent`
  // can arrive after `undelivered`; letting it through would flip the row back
  // to a healthy-looking status while leaving the old error text sitting on it.
  if (current === DeliveryStatus.FAILED || current === DeliveryStatus.UNDELIVERED) {
    return false;
  }

  if (!current) {
    return true;
  }

  return (STATUS_RANK[next] ?? 0) > (STATUS_RANK[current] ?? -1);
};

export default defineLogicFunction({
  universalIdentifier: FN_TWILIO_STATUS_UNIVERSAL_IDENTIFIER,
  name: 'twilio-status-callback',
  description: 'Updates delivery status on outbound texts, and reopens the thread on failure.',
  timeoutSeconds: 12,
  handler,
  httpRouteTriggerSettings: {
    path: '/channels/twilio/status',
    httpMethod: 'POST',
    isAuthRequired: false,
    forwardedRequestHeaders: ['x-twilio-signature', 'content-type'],
  },
});
