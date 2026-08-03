import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineLogicFunction } from 'twenty-sdk/define';
import { Response, type RoutePayload } from 'twenty-sdk/logic-function';

import { MessageChannel } from 'src/constants/domain';
import { FN_META_INBOUND_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import { recordInboundMessage } from 'src/lib/conversations';
import { extractMetaMessages, isValidMetaSignature } from 'src/lib/meta';

/**
 * Inbound Facebook Messenger and Instagram Direct messages.
 *
 * Meta expects a `200` fast — it retries anything slower or noisier, and repeated
 * failures get the subscription switched off. So the handler acknowledges even
 * when an individual message fails to file, and reports the failures in the body
 * for the execution log rather than by returning an error status.
 */
const handler = async (event: RoutePayload) => {
  const appSecret = process.env.META_APP_SECRET;

  if (!appSecret) {
    return new Response('META_APP_SECRET is not configured.', { status: 503 });
  }

  if (
    !isValidMetaSignature({
      appSecret,
      signatureHeader: event.headers['x-hub-signature-256'],
      rawBody: event.rawBody,
    })
  ) {
    return new Response('Invalid signature.', { status: 403 });
  }

  // Parsed from `rawBody`, not from `event.body`. The signature authenticates
  // the raw bytes; acting on a separately-parsed copy would mean the bytes we
  // verified and the bytes we trust are not provably the same thing. Falls back
  // to the platform's parse only if the raw body was not preserved.
  const messages = extractMetaMessages(parseVerifiedBody(event.rawBody) ?? event.body);
  const client = new CoreApiClient();

  let filed = 0;
  let skipped = 0;
  const errors: string[] = [];

  for (const message of messages) {
    // Meta echoes our own outbound messages back on the same webhook. We
    // already wrote those when we sent them, so echoing them again would
    // double every reply in the thread.
    if (message.isEcho || !message.senderId) {
      skipped += 1;
      continue;
    }

    try {
      const result = await recordInboundMessage(client, {
        channel:
          message.platform === 'INSTAGRAM'
            ? MessageChannel.INSTAGRAM
            : MessageChannel.FACEBOOK,
        contactHandle: message.senderId,
        ourHandle: message.recipientId,
        body: message.text,
        externalMessageId: message.messageId,
        externalThreadId: message.senderId,
        sentAt: message.sentAt,
        mediaUrls: message.attachmentUrls,
      });

      if (result.duplicate) {
        skipped += 1;
      } else {
        filed += 1;
      }
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
  }

  return new Response(JSON.stringify({ received: messages.length, filed, skipped, errors }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
};

/** Parse the exact bytes the signature covered. Returns null if unparseable. */
const parseVerifiedBody = (rawBody: string | undefined): unknown => {
  if (!rawBody) {
    return null;
  }

  try {
    return JSON.parse(rawBody);
  } catch {
    return null;
  }
};

export default defineLogicFunction({
  universalIdentifier: FN_META_INBOUND_UNIVERSAL_IDENTIFIER,
  name: 'meta-inbound-messages',
  description:
    'Receives Facebook Messenger and Instagram Direct messages and files them in the inbox.',
  timeoutSeconds: 15,
  handler,
  httpRouteTriggerSettings: {
    path: '/channels/meta/webhook',
    httpMethod: 'POST',
    isAuthRequired: false,
    forwardedRequestHeaders: ['x-hub-signature-256', 'content-type'],
  },
});
