import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineLogicFunction } from 'twenty-sdk/define';
import { jsonSchemaToInputSchema, type InputJsonSchema } from 'twenty-sdk/logic-function';

import { DeliveryStatus, MessageChannel, SmsConsent } from 'src/constants/domain';
import { FN_SEND_MESSAGE_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import { findPersonByPhone, recordOutboundMessage } from 'src/lib/conversations';
import { sendMetaMessage } from 'src/lib/meta';
import { toE164 } from 'src/lib/phone';
import { triggerParams } from 'src/lib/trigger-payload';
import { sendTwilioSms } from 'src/lib/twilio';

type SendResult = {
  ok: boolean;
  messageId?: string;
  externalMessageId?: string;
  error?: string;
};

const inputSchema: InputJsonSchema = {
  type: 'object',
  properties: {
    conversationId: {
      type: 'string',
      label: 'Conversation',
      description: 'The thread to reply in.',
    },
    body: {
      type: 'string',
      label: 'Message',
      description: 'The text to send.',
    },
  },
  required: ['conversationId', 'body'],
};

/**
 * Reply on whichever channel the thread is already on.
 *
 * One entry point for the inbox composer, the workflow builder and the AI
 * assistant, so the consent check and the outbound record can't be bypassed by
 * picking a different route. The channel is read from the conversation rather
 * than passed in — replying to a text by email is never what anyone meant.
 */
const handler = async (payload: unknown): Promise<SendResult> => {
  const params = triggerParams<{ conversationId?: string; body?: string }>(payload);
  const conversationId = params.conversationId?.trim();
  const body = params.body?.trim();

  if (!conversationId || !body) {
    return { ok: false, error: 'A conversation and a message body are both required.' };
  }

  const client = new CoreApiClient();

  const { conversations } = await client.query({
    conversations: {
      __args: { filter: { id: { eq: conversationId } }, first: 1 },
      edges: {
        node: {
          id: true,
          channel: true,
          contactHandle: true,
          contactId: true,
          contact: { id: true, smsConsent: true },
        },
      },
    },
  });

  const conversation = conversations?.edges?.[0]?.node as
    | {
        id: string;
        channel?: string | null;
        contactHandle?: string | null;
        contactId?: string | null;
        contact?: { id: string; smsConsent?: string | null } | null;
      }
    | undefined;

  if (!conversation) {
    return { ok: false, error: 'Conversation not found.' };
  }

  const channel = (conversation.channel as MessageChannel) ?? MessageChannel.SMS;
  const toHandle = conversation.contactHandle ?? '';

  if (!toHandle) {
    return { ok: false, error: 'This conversation has no contact address to reply to.' };
  }

  switch (channel) {
    case MessageChannel.SMS:
      return sendSms(client, conversation, toHandle, body);
    case MessageChannel.FACEBOOK:
    case MessageChannel.INSTAGRAM:
      return sendSocial(client, conversationId, channel, toHandle, body);
    default:
      // A website enquiry has no reply channel of its own — the person left an
      // email or a phone number, so the reply goes out as a real email from the
      // synced mailbox, or as a text once they've opted in.
      return {
        ok: false,
        error:
          `Replies are not sent automatically on the ${channel} channel. ` +
          'Reply by email from the contact record, or text them once they have opted in.',
      };
  }
};

const sendSms = async (
  client: CoreApiClient,
  conversation: { id: string; contact?: { smsConsent?: string | null } | null },
  toHandle: string,
  body: string,
): Promise<SendResult> => {
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;

  if (!accountSid || !authToken) {
    return { ok: false, error: 'Twilio is not configured in the app settings.' };
  }

  const to = toE164(toHandle);

  if (!to) {
    return { ok: false, error: `"${toHandle}" is not a valid phone number.` };
  }

  if (await hasOptedOut(client, conversation, to)) {
    return {
      ok: false,
      error: 'This number has opted out of texts. Reach them another way.',
    };
  }

  const from = process.env.TWILIO_FROM_NUMBER;

  const sent = await sendTwilioSms({
    accountSid,
    authToken,
    to,
    body,
    from,
    messagingServiceSid: process.env.TWILIO_MESSAGING_SERVICE_SID,
    statusCallbackUrl: process.env.TWILIO_STATUS_CALLBACK_URL,
  });

  // The outbound record is written whether or not the send succeeded, so a
  // failure is visible in the thread instead of vanishing into a log.
  const messageId = await recordOutboundMessage(client, {
    conversationId: conversation.id,
    channel: MessageChannel.SMS,
    body,
    toHandle: to,
    fromHandle: from,
    externalMessageId: sent.sid,
    deliveryStatus: sent.ok ? DeliveryStatus.SENT : DeliveryStatus.FAILED,
    errorMessage: sent.errorMessage,
  });

  return sent.ok
    ? { ok: true, messageId, externalMessageId: sent.sid }
    : { ok: false, messageId, error: sent.errorMessage };
};

/**
 * The one hard gate in this app: has this *number* opted out?
 *
 * Deliberately keyed on the phone number rather than on the linked contact.
 * The obvious version — `conversation.contact?.smsConsent === OPTED_OUT` —
 * fails open in two ordinary situations: a thread whose Contact link is empty
 * (a social DM promoted to SMS, or someone clearing the field in the UI), and a
 * number that ended up on a second Person record. In both, optional chaining
 * quietly yields `undefined`, which is not `OPTED_OUT`, and the text goes out to
 * somebody who said STOP.
 *
 * So the linked contact is checked first, and if it says nothing conclusive the
 * number itself is looked up. A lookup failure is treated as "not opted out" —
 * the same position we are in before anyone has ever texted us — with Twilio's
 * own Advanced Opt-Out as the backstop.
 */
const hasOptedOut = async (
  client: CoreApiClient,
  conversation: { contact?: { smsConsent?: string | null } | null },
  e164: string,
): Promise<boolean> => {
  if (conversation.contact?.smsConsent === SmsConsent.OPTED_OUT) {
    return true;
  }

  // Only an explicit OPTED_IN counts as a definite answer. UNKNOWN is the
  // field's default — every contact created from an inbound message carries it —
  // so treating it as "fine to text" would skip the number lookup for virtually
  // every thread, which is exactly the case this function exists to cover.
  if (conversation.contact?.smsConsent === SmsConsent.OPTED_IN) {
    return false;
  }

  const person = await findPersonByPhone(client, e164);

  return person?.smsConsent === SmsConsent.OPTED_OUT;
};

const sendSocial = async (
  client: CoreApiClient,
  conversationId: string,
  channel: MessageChannel,
  recipientId: string,
  body: string,
): Promise<SendResult> => {
  const pageAccessToken =
    channel === MessageChannel.INSTAGRAM
      ? process.env.META_INSTAGRAM_ACCESS_TOKEN || process.env.META_PAGE_ACCESS_TOKEN
      : process.env.META_PAGE_ACCESS_TOKEN;

  const sent = await sendMetaMessage({
    pageAccessToken: pageAccessToken ?? '',
    recipientId,
    text: body,
  });

  const messageId = await recordOutboundMessage(client, {
    conversationId,
    channel,
    body,
    toHandle: recipientId,
    externalMessageId: sent.messageId,
    deliveryStatus: sent.ok ? DeliveryStatus.SENT : DeliveryStatus.FAILED,
    errorMessage: sent.errorMessage,
  });

  return sent.ok
    ? { ok: true, messageId, externalMessageId: sent.messageId }
    : { ok: false, messageId, error: sent.errorMessage };
};

export default defineLogicFunction({
  universalIdentifier: FN_SEND_MESSAGE_UNIVERSAL_IDENTIFIER,
  name: 'send-message',
  description:
    'Reply to a client on the channel their conversation is already on — text, Facebook ' +
    'Messenger or Instagram. Refuses to text anyone who has opted out.',
  timeoutSeconds: 30,
  handler,
  httpRouteTriggerSettings: {
    path: '/inbox/send',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  toolTriggerSettings: { inputSchema },
  workflowActionTriggerSettings: {
    label: 'Send Message to Client',
    icon: 'IconSend',
    inputSchema: jsonSchemaToInputSchema(inputSchema),
    outputSchema: [
      {
        type: 'object',
        properties: {
          ok: { type: 'boolean' },
          messageId: { type: 'string' },
          error: { type: 'string' },
        },
      },
    ],
  },
});
