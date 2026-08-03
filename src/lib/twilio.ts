import { createHash, createHmac, timingSafeEqual } from 'crypto';

/**
 * Twilio request signing and the small slice of the REST API this app uses.
 *
 * Written against Twilio's documented algorithm rather than pulling in the
 * `twilio` npm package, because logic functions are bundled and shipped into a
 * sandbox — a 3 MB SDK for two HTTP calls is not a good trade.
 */

/**
 * Verify `X-Twilio-Signature`.
 *
 * Twilio signs `url + concat(sortedKey + value for every POST field)` with the
 * account auth token using HMAC-SHA1, base64 encoded. The URL must be *exactly*
 * the one configured in the Twilio console, query string and all — which is why
 * it comes from a server variable rather than being reconstructed from headers
 * (a proxy in front of the app can rewrite host and scheme, and a mismatch
 * there silently fails every request).
 *
 * @see https://www.twilio.com/docs/usage/security#validating-requests
 */
export const isValidTwilioSignature = ({
  authToken,
  signature,
  url,
  params,
}: {
  authToken: string;
  signature: string | undefined;
  url: string;
  params: Record<string, string>;
}): boolean => {
  if (!authToken || !signature) {
    return false;
  }

  const signedPayload = Object.keys(params)
    .sort()
    .reduce((accumulator, key) => accumulator + key + params[key], url);

  const expected = createHmac('sha1', authToken).update(Buffer.from(signedPayload, 'utf-8')).digest('base64');

  return constantTimeEquals(signature, expected);
};

/**
 * Compare two secrets without leaking anything about either one.
 *
 * Both sides are hashed to a fixed 32 bytes first. The obvious implementation —
 * short-circuit when the lengths differ, then `timingSafeEqual` — is fine for
 * comparing HMAC digests, whose length is public and constant. It is not fine
 * here, because this helper is also used on two operator-chosen secrets of
 * arbitrary length (`WEB_FORM_SECRET`, `META_VERIFY_TOKEN`) on public,
 * unauthenticated routes. Against those, a length short-circuit lets an
 * attacker measure their way to the secret's length before starting to guess
 * its contents. Hashing first makes every comparison the same shape.
 */
export const constantTimeEquals = (a: string, b: string): boolean =>
  timingSafeEqual(
    createHash('sha256').update(a, 'utf-8').digest(),
    createHash('sha256').update(b, 'utf-8').digest(),
  );

/**
 * Twilio posts `application/x-www-form-urlencoded`, so the platform's JSON body
 * parser gives us nothing useful. Parse the raw body instead, and fall back to
 * an already-parsed object if a future runtime hands one over.
 */
export const parseFormEncodedBody = (
  rawBody: string | undefined,
  parsedBody: unknown,
): Record<string, string> => {
  if (rawBody) {
    const params: Record<string, string> = {};

    for (const [key, value] of new URLSearchParams(rawBody)) {
      params[key] = value;
    }

    if (Object.keys(params).length > 0) {
      return params;
    }
  }

  if (parsedBody && typeof parsedBody === 'object') {
    return Object.fromEntries(
      Object.entries(parsedBody as Record<string, unknown>).map(([key, value]) => [
        key,
        value == null ? '' : String(value),
      ]),
    );
  }

  return {};
};

/** Every `MediaUrlN` field Twilio included, in order. */
export const collectMediaUrls = (params: Record<string, string>): string[] => {
  const count = Number(params.NumMedia ?? '0');

  if (!Number.isFinite(count) || count <= 0) {
    return [];
  }

  const urls: string[] = [];

  for (let index = 0; index < count; index += 1) {
    const url = params[`MediaUrl${index}`];

    if (url) {
      urls.push(url);
    }
  }

  return urls;
};

export type TwilioSendResult = {
  ok: boolean;
  sid?: string;
  status?: string;
  errorMessage?: string;
};

/**
 * Send one SMS through Twilio's Messages resource.
 *
 * Prefers a Messaging Service SID when one is configured — that is what gives
 * a small business sender-pool rotation and sticky sender behaviour — and falls
 * back to a plain "from" number otherwise.
 */
export const sendTwilioSms = async ({
  accountSid,
  authToken,
  to,
  body,
  from,
  messagingServiceSid,
  statusCallbackUrl,
  fetchImplementation = fetch,
}: {
  accountSid: string;
  authToken: string;
  to: string;
  body: string;
  from?: string;
  messagingServiceSid?: string;
  statusCallbackUrl?: string;
  fetchImplementation?: typeof fetch;
}): Promise<TwilioSendResult> => {
  if (!messagingServiceSid && !from) {
    return {
      ok: false,
      errorMessage:
        'Neither TWILIO_MESSAGING_SERVICE_SID nor TWILIO_FROM_NUMBER is configured.',
    };
  }

  const form = new URLSearchParams({ To: to, Body: body });

  if (messagingServiceSid) {
    form.set('MessagingServiceSid', messagingServiceSid);
  } else if (from) {
    form.set('From', from);
  }

  if (statusCallbackUrl) {
    form.set('StatusCallback', statusCallbackUrl);
  }

  const response = await fetchImplementation(
    `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`,
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
    },
  );

  const payload = (await response.json().catch(() => ({}))) as {
    sid?: string;
    status?: string;
    message?: string;
    code?: number;
  };

  if (!response.ok) {
    return {
      ok: false,
      errorMessage: payload.message
        ? `Twilio ${payload.code ?? response.status}: ${payload.message}`
        : `Twilio returned ${response.status}`,
    };
  }

  return { ok: true, sid: payload.sid, status: payload.status };
};

/** An empty TwiML document — "received, no auto-reply". */
export const EMPTY_TWIML = '<?xml version="1.0" encoding="UTF-8"?><Response/>';
