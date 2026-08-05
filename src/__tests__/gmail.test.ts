import { describe, expect, it } from 'vitest';

import {
  buildMimeMessage,
  encodeHeader,
  normaliseMessageId,
  replySubject,
  sendGmail,
} from 'src/lib/gmail';

describe('replySubject', () => {
  it('prefixes a subject once', () => {
    expect(replySubject('Next appt')).toBe('Re: Next appt');
  });

  it('does not stack Re: on a reply to a reply', () => {
    expect(replySubject('Re: Next appt')).toBe('Re: Next appt');
    expect(replySubject('RE: Next appt')).toBe('RE: Next appt');
  });

  it('falls back when the original had no subject', () => {
    expect(replySubject('')).toBe('Re: your message');
    expect(replySubject(null)).toBe('Re: your message');
  });
});

describe('encodeHeader', () => {
  it('leaves a plain subject alone', () => {
    expect(encodeHeader('Thursday works')).toBe('Thursday works');
  });

  it('encodes a subject with an accent or a dash', () => {
    const encoded = encodeHeader('Your clean — confirmed');

    expect(encoded.startsWith('=?UTF-8?B?')).toBe(true);
    expect(Buffer.from(encoded.slice(10, -2), 'base64').toString('utf-8')).toBe(
      'Your clean — confirmed',
    );
  });

  it('strips newlines, so a subject cannot inject a header', () => {
    // Without this, a subject containing a line break could add a Bcc.
    expect(encodeHeader('Hello\r\nBcc: attacker@example.com')).toBe(
      'Hello Bcc: attacker@example.com',
    );
  });
});

describe('normaliseMessageId', () => {
  it('adds the angle brackets RFC 822 wants', () => {
    expect(normaliseMessageId('abc@mail.gmail.com')).toBe('<abc@mail.gmail.com>');
  });

  it('leaves an already-bracketed id alone', () => {
    expect(normaliseMessageId('<abc@mail.gmail.com>')).toBe('<abc@mail.gmail.com>');
  });

  it('returns undefined for nothing', () => {
    expect(normaliseMessageId('')).toBeUndefined();
    expect(normaliseMessageId(null)).toBeUndefined();
  });
});

describe('buildMimeMessage', () => {
  const base = {
    from: 'office@mainecleaningco.com',
    to: 'anna@example.com',
    subject: 'Re: Next appt',
    body: 'Yes — Thursday at 9 works.',
  };

  it('separates headers from the body with a blank line', () => {
    const mime = buildMimeMessage(base);

    expect(mime).toContain('\r\n\r\nYes — Thursday at 9 works.');
  });

  it('sets both threading headers when replying', () => {
    const mime = buildMimeMessage({ ...base, inReplyTo: '<abc@mail.gmail.com>' });

    // Gmail threads on References; other clients use In-Reply-To.
    expect(mime).toContain('In-Reply-To: <abc@mail.gmail.com>');
    expect(mime).toContain('References: <abc@mail.gmail.com>');
  });

  it('omits threading headers on a fresh email', () => {
    const mime = buildMimeMessage(base);

    expect(mime).not.toContain('In-Reply-To');
  });

  it('uses CRLF line endings throughout the body', () => {
    const mime = buildMimeMessage({ ...base, body: 'One\nTwo\nThree' });

    expect(mime).toContain('One\r\nTwo\r\nThree');
    expect(mime).not.toMatch(/[^\r]\n/);
  });
});

describe('sendGmail', () => {
  const credentials = { clientId: 'id', clientSecret: 'secret', refreshToken: 'refresh' };
  const mime = { from: 'office@x.com', to: 'anna@example.com', subject: 'Hi', body: 'Hello' };

  const stubFetch = (responses: Array<{ ok: boolean; status?: number; json: unknown }>) => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    let index = 0;

    const fake = (async (url: string, init: RequestInit) => {
      calls.push({ url: String(url), init });
      const next = responses[Math.min(index++, responses.length - 1)];

      return {
        ok: next.ok,
        status: next.status ?? (next.ok ? 200 : 400),
        json: async () => next.json,
      };
    }) as unknown as typeof fetch;

    return { fake, calls };
  };

  it('exchanges the refresh token, then sends', async () => {
    const { fake, calls } = stubFetch([
      { ok: true, json: { access_token: 'at-1' } },
      { ok: true, json: { id: 'gmail-1', threadId: 'thread-1' } },
    ]);

    const result = await sendGmail({ ...mime, credentials, threadId: 'thread-1' }, fake);

    expect(result).toEqual({ ok: true, id: 'gmail-1', threadId: 'thread-1' });
    expect(calls[0].url).toContain('oauth2.googleapis.com');
    expect(calls[1].url).toContain('gmail.googleapis.com');
    expect(JSON.parse(String(calls[1].init.body)).threadId).toBe('thread-1');
  });

  it('base64url-encodes the message, unpadded, and it round-trips', async () => {
    const { fake, calls } = stubFetch([
      { ok: true, json: { access_token: 'at-1' } },
      { ok: true, json: { id: 'gmail-1' } },
    ]);

    await sendGmail({ ...mime, subject: 'Café — 9am?', credentials }, fake);

    const raw = JSON.parse(String(calls[1].init.body)).raw as string;

    // Plain base64 would break Gmail: "+" and "/" are not URL-safe and it
    // rejects padding.
    expect(raw).not.toMatch(/[+/=]/);

    const decoded = Buffer.from(raw.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString(
      'utf-8',
    );

    expect(decoded).toContain('To: anna@example.com');
    expect(decoded).toContain('Hello');
  });

  it('does not send when the refresh token has been revoked', async () => {
    const { fake, calls } = stubFetch([{ ok: false, json: { error: 'invalid_grant' } }]);

    const result = await sendGmail({ ...mime, credentials }, fake);

    expect(result.ok).toBe(false);
    expect(result.errorMessage).toContain('invalid_grant');
    // The important part: it stopped at the token call rather than firing a
    // send with no credential.
    expect(calls).toHaveLength(1);
  });

  it('surfaces Gmail\'s own refusal', async () => {
    const { fake } = stubFetch([
      { ok: true, json: { access_token: 'at-1' } },
      { ok: false, status: 403, json: { error: { message: 'Delegation denied' } } },
    ]);

    const result = await sendGmail({ ...mime, credentials }, fake);

    expect(result).toEqual({ ok: false, errorMessage: 'Delegation denied' });
  });
});
