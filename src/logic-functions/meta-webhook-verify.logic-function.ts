import { defineLogicFunction } from 'twenty-sdk/define';
import { Response, type RoutePayload } from 'twenty-sdk/logic-function';

import { FN_META_WEBHOOK_VERIFY_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import { constantTimeEquals } from 'src/lib/twilio';

/**
 * Meta's webhook handshake.
 *
 * When you save a callback URL in the Meta App Dashboard, Meta immediately GETs
 * it with a verify token and a challenge, and refuses to subscribe unless the
 * challenge comes back as plain text. Facebook and Instagram share one
 * subscription, so this single route covers both.
 */
const handler = async (event: RoutePayload) => {
  const expectedToken = process.env.META_VERIFY_TOKEN;

  if (!expectedToken) {
    return new Response('META_VERIFY_TOKEN is not configured.', { status: 503 });
  }

  const query = event.queryStringParameters ?? {};
  const mode = query['hub.mode'];
  const token = query['hub.verify_token'] ?? '';
  const challenge = query['hub.challenge'] ?? '';

  if (mode !== 'subscribe' || !constantTimeEquals(token, expectedToken)) {
    return new Response('Verification failed.', { status: 403 });
  }

  // Must be echoed verbatim as text/plain — Meta compares the raw body.
  return new Response(challenge, {
    status: 200,
    headers: { 'content-type': 'text/plain' },
  });
};

export default defineLogicFunction({
  universalIdentifier: FN_META_WEBHOOK_VERIFY_UNIVERSAL_IDENTIFIER,
  name: 'meta-webhook-verify',
  description: 'Answers the Meta webhook subscription handshake for Facebook and Instagram.',
  timeoutSeconds: 5,
  handler,
  httpRouteTriggerSettings: {
    path: '/channels/meta/webhook',
    httpMethod: 'GET',
    isAuthRequired: false,
  },
});
