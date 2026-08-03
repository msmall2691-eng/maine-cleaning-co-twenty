import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineLogicFunction } from 'twenty-sdk/define';
import { Response, type RoutePayload } from 'twenty-sdk/logic-function';

import { MessageChannel, SmsConsent } from 'src/constants/domain';
import { FN_TWILIO_INBOUND_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import {
  applyConsentChange,
  classifyConsentKeyword,
  recordInboundMessage,
} from 'src/lib/conversations';
import { stripChannelPrefix, toE164 } from 'src/lib/phone';
import {
  collectMediaUrls,
  EMPTY_TWIML,
  isValidTwilioSignature,
  parseFormEncodedBody,
} from 'src/lib/twilio';

const TWIML_HEADERS = { 'content-type': 'text/xml' } as const;

/**
 * Inbound SMS and MMS from Twilio.
 *
 * Configure this URL under **Phone Numbers → Active Numbers → your number →
 * Messaging → "A message comes in"**, then paste the exact same URL into the
 * app's `TWILIO_WEBHOOK_URL` setting — Twilio signs the URL it called, so the
 * two must match character for character.
 *
 * Always answers with empty TwiML: the reply belongs to a human in the inbox,
 * not to an autoresponder. Twilio gives a webhook 15 seconds, so the handler
 * does the minimum and gets out.
 */
const handler = async (event: RoutePayload) => {
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const webhookUrl = process.env.TWILIO_WEBHOOK_URL;

  // Fail closed. An unconfigured secret must never mean "accept everything" —
  // this endpoint is public, and a forged POST would write into the CRM.
  if (!authToken || !webhookUrl) {
    return new Response('Twilio credentials are not configured.', { status: 503 });
  }

  const params = parseFormEncodedBody(event.rawBody, event.body);

  if (
    !isValidTwilioSignature({
      authToken,
      signature: event.headers['x-twilio-signature'],
      url: webhookUrl,
      params,
    })
  ) {
    return new Response('Invalid signature.', { status: 403 });
  }

  const from = toE164(stripChannelPrefix(params.From));
  const to = stripChannelPrefix(params.To);
  const body = params.Body ?? '';

  if (!from) {
    // Nothing useful to file this under; acknowledge so Twilio stops retrying.
    return new Response(EMPTY_TWIML, { status: 200, headers: TWIML_HEADERS });
  }

  const client = new CoreApiClient();

  const result = await recordInboundMessage(client, {
    channel: MessageChannel.SMS,
    contactHandle: from,
    ourHandle: to,
    body,
    externalMessageId: params.MessageSid || params.SmsMessageSid || undefined,
    externalThreadId: from,
    mediaUrls: collectMediaUrls(params),
    contactHints: { phone: from },
  });

  // STOP / START are handled after the message is filed, so the opt-out itself
  // is on the record — which is exactly the evidence a carrier audit asks for.
  const consent = classifyConsentKeyword(body);

  if (consent && result.contactId) {
    await applyConsentChange(client, result.contactId, consent as SmsConsent);
  }

  return new Response(EMPTY_TWIML, { status: 200, headers: TWIML_HEADERS });
};

export default defineLogicFunction({
  universalIdentifier: FN_TWILIO_INBOUND_UNIVERSAL_IDENTIFIER,
  name: 'twilio-inbound-sms',
  description: 'Receives inbound SMS/MMS from Twilio and files it in the omni-channel inbox.',
  timeoutSeconds: 12,
  handler,
  httpRouteTriggerSettings: {
    path: '/channels/twilio/inbound',
    httpMethod: 'POST',
    // Twilio cannot send a Twenty bearer token. The request is authenticated by
    // its HMAC signature instead, verified above before anything is written.
    isAuthRequired: false,
    forwardedRequestHeaders: ['x-twilio-signature', 'content-type'],
  },
});
