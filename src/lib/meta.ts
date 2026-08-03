import { createHmac } from 'crypto';

import { constantTimeEquals } from 'src/lib/twilio';

/**
 * Facebook Messenger and Instagram Direct, over Meta's Graph API.
 *
 * Both products share one webhook shape and one Send API, differing only in the
 * `object` field on the payload and the page/account the message belongs to —
 * so one handler covers both channels.
 */

export const META_GRAPH_VERSION = 'v21.0';

/**
 * Verify `X-Hub-Signature-256`: `sha256=` followed by the hex HMAC-SHA256 of
 * the *raw* body under the Meta app secret.
 *
 * The raw body matters — re-serialising the parsed JSON changes key order and
 * whitespace, and the signature stops matching.
 */
export const isValidMetaSignature = ({
  appSecret,
  signatureHeader,
  rawBody,
}: {
  appSecret: string;
  signatureHeader: string | undefined;
  rawBody: string | undefined;
}): boolean => {
  if (!appSecret || !signatureHeader || rawBody === undefined) {
    return false;
  }

  const expected = `sha256=${createHmac('sha256', appSecret).update(rawBody, 'utf-8').digest('hex')}`;

  return constantTimeEquals(signatureHeader, expected);
};

export type MetaInboundMessage = {
  /** 'FACEBOOK' or 'INSTAGRAM', derived from the payload's `object` field. */
  platform: 'FACEBOOK' | 'INSTAGRAM';
  /** Page-scoped id of the person who wrote to us. */
  senderId: string;
  /** Our page / professional account id. */
  recipientId: string;
  /** Meta's message id — used to make redeliveries idempotent. */
  messageId: string;
  text: string;
  attachmentUrls: string[];
  sentAt: string;
  /** True when *we* sent it — Meta echoes our own outbound messages back. */
  isEcho: boolean;
};

type MetaWebhookPayload = {
  object?: string;
  entry?: Array<{
    id?: string;
    time?: number;
    messaging?: Array<{
      sender?: { id?: string };
      recipient?: { id?: string };
      timestamp?: number;
      message?: {
        mid?: string;
        text?: string;
        is_echo?: boolean;
        attachments?: Array<{ type?: string; payload?: { url?: string } }>;
      };
    }>;
  }>;
};

/**
 * Flatten a webhook payload into the messages worth storing.
 *
 * Meta batches several entries and several messaging events per delivery, and
 * mixes in read receipts, delivery receipts and postbacks. Only events carrying
 * an actual `message` with a `mid` survive; echoes are kept but flagged, so the
 * caller can record its own outbound copy without treating it as a new enquiry.
 */
export const extractMetaMessages = (payload: unknown): MetaInboundMessage[] => {
  const body = (payload ?? {}) as MetaWebhookPayload;
  const platform = body.object === 'instagram' ? 'INSTAGRAM' : 'FACEBOOK';
  const messages: MetaInboundMessage[] = [];

  for (const entry of body.entry ?? []) {
    for (const event of entry.messaging ?? []) {
      const message = event.message;

      if (!message?.mid) {
        continue;
      }

      const attachmentUrls = (message.attachments ?? [])
        .map((attachment) => attachment.payload?.url)
        .filter((url): url is string => typeof url === 'string');

      messages.push({
        platform,
        senderId: event.sender?.id ?? '',
        recipientId: event.recipient?.id ?? '',
        messageId: message.mid,
        text: message.text ?? '',
        attachmentUrls,
        sentAt: new Date(event.timestamp ?? entry.time ?? Date.now()).toISOString(),
        isEcho: message.is_echo === true,
      });
    }
  }

  return messages;
};

export type MetaSendResult = {
  ok: boolean;
  messageId?: string;
  errorMessage?: string;
};

/**
 * Reply through the Send API.
 *
 * `messaging_type: 'RESPONSE'` is the correct tag for answering someone who
 * messaged first, and is what keeps a reply inside Meta's 24-hour standard
 * messaging window without needing a message tag.
 */
export const sendMetaMessage = async ({
  pageAccessToken,
  recipientId,
  text,
  fetchImplementation = fetch,
}: {
  pageAccessToken: string;
  recipientId: string;
  text: string;
  fetchImplementation?: typeof fetch;
}): Promise<MetaSendResult> => {
  if (!pageAccessToken) {
    return { ok: false, errorMessage: 'META_PAGE_ACCESS_TOKEN is not configured.' };
  }

  const response = await fetchImplementation(
    `https://graph.facebook.com/${META_GRAPH_VERSION}/me/messages?access_token=${encodeURIComponent(pageAccessToken)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        recipient: { id: recipientId },
        message: { text },
        messaging_type: 'RESPONSE',
      }),
    },
  );

  const payload = (await response.json().catch(() => ({}))) as {
    message_id?: string;
    error?: { message?: string; code?: number };
  };

  if (!response.ok || payload.error) {
    return {
      ok: false,
      errorMessage:
        payload.error?.message ?? `Meta Send API returned ${response.status}`,
    };
  }

  return { ok: true, messageId: payload.message_id };
};
