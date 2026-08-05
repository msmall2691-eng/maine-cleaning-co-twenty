/**
 * Sending email as the office mailbox.
 *
 * Twenty syncs Gmail *in* but does not expose the connected account's OAuth
 * tokens to an app, so replying out needs its own credential. This uses the
 * Gmail REST API with a refresh token of our own rather than SMTP — logic
 * functions get `fetch`, not raw sockets — and rather than a third-party sender
 * like SendGrid, because a reply sent through Gmail lands in the office's own
 * Sent folder and threads correctly in the client's mail app. A reply the
 * office cannot find afterwards is barely a reply.
 *
 * Everything below the token exchange is a pure function so the MIME building —
 * the part that quietly breaks on an apostrophe in a subject line — is testable
 * without a mailbox.
 */

export type GmailCredentials = {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
};

export type GmailSendResult = {
  ok: boolean;
  /** Gmail's own message id, stored so a reply is never sent twice. */
  id?: string;
  threadId?: string;
  errorMessage?: string;
};

/** RFC 2047. A plain-ASCII header is left alone; anything else is encoded. */
export const encodeHeader = (value: string): string => {
  const collapsed = value.replace(/[\r\n]+/g, ' ').trim();

  if (!/[^\x20-\x7E]/.test(collapsed)) {
    return collapsed;
  }

  return `=?UTF-8?B?${Buffer.from(collapsed, 'utf-8').toString('base64')}?=`;
};

/** Gmail wants base64url, not base64. */
const toBase64Url = (value: string): string =>
  Buffer.from(value, 'utf-8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

/** "Re: " once, not "Re: Re: Re: ". */
export const replySubject = (subject: string | undefined | null): string => {
  const trimmed = (subject ?? '').trim();

  if (!trimmed) {
    return 'Re: your message';
  }

  return /^re:\s/i.test(trimmed) ? trimmed : `Re: ${trimmed}`;
};

export type MimeInput = {
  from: string;
  to: string;
  subject: string;
  body: string;
  /** The Message-ID of what we are replying to, angle brackets included. */
  inReplyTo?: string;
};

/**
 * A minimal RFC 822 message.
 *
 * Plain text on purpose. Everything this app sends is a short operational reply
 * — "yes, Thursday works" — and HTML mail buys nothing but a second body to
 * keep in sync and a better chance of landing in spam.
 */
export const buildMimeMessage = ({
  from,
  to,
  subject,
  body,
  inReplyTo,
}: MimeInput): string => {
  const headers = [
    `From: ${from}`,
    `To: ${to}`,
    `Subject: ${encodeHeader(subject)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
  ];

  if (inReplyTo) {
    // Both headers, because mail clients disagree about which one they thread
    // on. References is the one Gmail actually uses.
    headers.push(`In-Reply-To: ${inReplyTo}`, `References: ${inReplyTo}`);
  }

  return `${headers.join('\r\n')}\r\n\r\n${body.replace(/\r?\n/g, '\r\n')}`;
};

/** Angle-bracket a bare Message-ID, since Gmail stores it either way. */
export const normaliseMessageId = (value: string | null | undefined): string | undefined => {
  const trimmed = (value ?? '').trim();

  if (!trimmed) {
    return undefined;
  }

  return trimmed.startsWith('<') ? trimmed : `<${trimmed}>`;
};

const tokenEndpoint = 'https://oauth2.googleapis.com/token';
const sendEndpoint = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';

/**
 * Trade the long-lived refresh token for a short-lived access token.
 *
 * Not cached: a logic function is a cold process per invocation, so there is
 * nowhere to keep it, and one extra round trip on a reply nobody is waiting on
 * is a fair price for not storing an access token anywhere.
 */
export const getAccessToken = async (
  { clientId, clientSecret, refreshToken }: GmailCredentials,
  fetchImplementation: typeof fetch = fetch,
): Promise<{ ok: boolean; accessToken?: string; errorMessage?: string }> => {
  const response = await fetchImplementation(tokenEndpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }).toString(),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    access_token?: string;
    error?: string;
    error_description?: string;
  };

  if (!response.ok || !payload.access_token) {
    return {
      ok: false,
      // Google's error for a revoked or expired grant is the unhelpful
      // "invalid_grant", so say what it usually means.
      errorMessage:
        payload.error === 'invalid_grant'
          ? 'Google rejected the saved authorisation (invalid_grant). Re-run scripts/mint-gmail-token.mjs and update GMAIL_REFRESH_TOKEN.'
          : `Google refused the token request: ${payload.error_description ?? payload.error ?? response.status}`,
    };
  }

  return { ok: true, accessToken: payload.access_token };
};

export const sendGmail = async (
  {
    credentials,
    threadId,
    ...mime
  }: MimeInput & { credentials: GmailCredentials; threadId?: string },
  fetchImplementation: typeof fetch = fetch,
): Promise<GmailSendResult> => {
  const token = await getAccessToken(credentials, fetchImplementation);

  if (!token.ok || !token.accessToken) {
    return { ok: false, errorMessage: token.errorMessage };
  }

  const response = await fetchImplementation(sendEndpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      raw: toBase64Url(buildMimeMessage(mime)),
      ...(threadId ? { threadId } : {}),
    }),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    id?: string;
    threadId?: string;
    error?: { message?: string };
  };

  if (!response.ok) {
    return {
      ok: false,
      errorMessage: payload.error?.message ?? `Gmail refused the message (${response.status}).`,
    };
  }

  return { ok: true, id: payload.id, threadId: payload.threadId };
};
