import { createHmac } from 'crypto';
import { describe, expect, it } from 'vitest';

import { classifyConsentKeyword } from 'src/lib/conversations';
import { extractMetaMessages, isValidMetaSignature } from 'src/lib/meta';
import { formatUsPhone, isSamePhoneNumber, stripChannelPrefix, toE164 } from 'src/lib/phone';
import {
  collectMediaUrls,
  constantTimeEquals,
  isValidTwilioSignature,
  parseFormEncodedBody,
} from 'src/lib/twilio';
import { SmsConsent } from 'src/constants/domain';

describe('toE164', () => {
  it.each([
    ['(207) 555-0143', '+12075550143'],
    ['207-555-0143', '+12075550143'],
    ['207.555.0143', '+12075550143'],
    ['2075550143', '+12075550143'],
    ['12075550143', '+12075550143'],
    ['+1 207 555 0143', '+12075550143'],
    ['+12075550143', '+12075550143'],
  ])('normalises %s', (input, expected) => {
    expect(toE164(input)).toBe(expected);
  });

  it.each([null, undefined, '', '   ', 'not a phone', '123'])(
    'rejects %s',
    (input) => {
      expect(toE164(input)).toBeNull();
    },
  );

  it('keeps an international number that already has a country code', () => {
    expect(toE164('+44 20 7946 0958')).toBe('+442079460958');
  });
});

describe('isSamePhoneNumber', () => {
  it('matches across formatting differences', () => {
    expect(isSamePhoneNumber('(207) 555-0143', '+12075550143')).toBe(true);
  });

  it('does not match different numbers', () => {
    expect(isSamePhoneNumber('2075550143', '2075550144')).toBe(false);
  });

  it('never matches two unparseable values', () => {
    expect(isSamePhoneNumber('nonsense', 'nonsense')).toBe(false);
  });
});

describe('formatUsPhone', () => {
  it('formats a US number', () => {
    expect(formatUsPhone('+12075550143')).toBe('(207) 555-0143');
  });

  it('passes an international number through untouched', () => {
    expect(formatUsPhone('+442079460958')).toBe('+442079460958');
  });
});

describe('stripChannelPrefix', () => {
  it('strips a WhatsApp prefix', () => {
    expect(stripChannelPrefix('whatsapp:+12075550143')).toBe('+12075550143');
  });

  it('leaves a bare number alone', () => {
    expect(stripChannelPrefix('+12075550143')).toBe('+12075550143');
  });
});

describe('isValidTwilioSignature', () => {
  // The expected signature below was produced by Twilio's own `twilio` npm
  // package (`getExpectedTwilioSignature`) for exactly these inputs, then
  // pinned here as a fixture.
  //
  // Checking against a signature this code did not compute is the whole point:
  // a wrong parameter sort order, a hex digest instead of base64, or the URL
  // omitted from the signed string all still produce a self-consistent
  // implementation that agrees with itself and with nobody else. Twilio would
  // then reject every webhook in production, or — far worse — this would accept
  // requests Twilio never sent.
  const TWILIO_DOC_EXAMPLE = {
    authToken: '12345',
    url: 'https://mycompany.com/myapp.php?foo=1&bar=2',
    params: {
      Digits: '1234',
      To: '+18005551212',
      From: '+14158675310',
      Caller: '+14158675310',
      CallSid: 'CA1234567890ABCDE',
    },
    signature: 'GvWf1cFY/Q7PnoempGyD5oXAezc=',
  };

  it('agrees with the signature Twilio’s own library produces', () => {
    expect(
      isValidTwilioSignature({
        authToken: TWILIO_DOC_EXAMPLE.authToken,
        signature: TWILIO_DOC_EXAMPLE.signature,
        url: TWILIO_DOC_EXAMPLE.url,
        params: TWILIO_DOC_EXAMPLE.params,
      }),
    ).toBe(true);
  });

  it('is independent of the order the params arrive in', () => {
    const reversed = Object.fromEntries(
      Object.entries(TWILIO_DOC_EXAMPLE.params).reverse(),
    );

    expect(
      isValidTwilioSignature({ ...TWILIO_DOC_EXAMPLE, params: reversed }),
    ).toBe(true);
  });

  it('rejects a tampered parameter', () => {
    expect(
      isValidTwilioSignature({
        ...TWILIO_DOC_EXAMPLE,
        params: { ...TWILIO_DOC_EXAMPLE.params, Digits: '9999' },
      }),
    ).toBe(false);
  });

  it('rejects a mismatched URL — the classic misconfiguration', () => {
    expect(
      isValidTwilioSignature({
        ...TWILIO_DOC_EXAMPLE,
        url: 'https://mycompany.com/myapp.php?foo=1&bar=2/',
      }),
    ).toBe(false);
  });

  it('rejects when the auth token is wrong', () => {
    expect(isValidTwilioSignature({ ...TWILIO_DOC_EXAMPLE, authToken: '54321' })).toBe(
      false,
    );
  });

  it('fails closed with no signature header', () => {
    expect(isValidTwilioSignature({ ...TWILIO_DOC_EXAMPLE, signature: undefined })).toBe(
      false,
    );
  });

  it('fails closed with an empty auth token', () => {
    expect(isValidTwilioSignature({ ...TWILIO_DOC_EXAMPLE, authToken: '' })).toBe(false);
  });
});

describe('constantTimeEquals', () => {
  it('matches identical strings', () => {
    expect(constantTimeEquals('abc123', 'abc123')).toBe(true);
  });

  it('rejects different strings of equal length', () => {
    expect(constantTimeEquals('abc123', 'abc124')).toBe(false);
  });

  it('rejects different lengths without throwing', () => {
    expect(constantTimeEquals('abc', 'abcdef')).toBe(false);
  });

  it('handles empty strings', () => {
    expect(constantTimeEquals('', '')).toBe(true);
    expect(constantTimeEquals('', 'a')).toBe(false);
  });
});

describe('parseFormEncodedBody', () => {
  it('parses Twilio’s form-encoded payload', () => {
    const raw = 'MessageSid=SM123&From=%2B12075550143&Body=Can+we+move+Thursday%3F&NumMedia=0';

    expect(parseFormEncodedBody(raw, null)).toEqual({
      MessageSid: 'SM123',
      From: '+12075550143',
      Body: 'Can we move Thursday?',
      NumMedia: '0',
    });
  });

  it('falls back to an already-parsed object', () => {
    expect(parseFormEncodedBody(undefined, { From: '+12075550143', NumMedia: 0 })).toEqual({
      From: '+12075550143',
      NumMedia: '0',
    });
  });

  it('returns an empty object when there is nothing to parse', () => {
    expect(parseFormEncodedBody(undefined, null)).toEqual({});
  });
});

describe('collectMediaUrls', () => {
  it('collects every MediaUrlN in order', () => {
    expect(
      collectMediaUrls({
        NumMedia: '2',
        MediaUrl0: 'https://api.twilio.com/a.jpg',
        MediaUrl1: 'https://api.twilio.com/b.jpg',
      }),
    ).toEqual(['https://api.twilio.com/a.jpg', 'https://api.twilio.com/b.jpg']);
  });

  it('returns nothing for a plain SMS', () => {
    expect(collectMediaUrls({ NumMedia: '0' })).toEqual([]);
    expect(collectMediaUrls({})).toEqual([]);
  });

  it('tolerates a count that overstates the attachments present', () => {
    expect(collectMediaUrls({ NumMedia: '3', MediaUrl0: 'https://x/a.jpg' })).toEqual([
      'https://x/a.jpg',
    ]);
  });
});

describe('isValidMetaSignature', () => {
  const appSecret = 'meta-app-secret';
  const rawBody = '{"object":"page","entry":[]}';
  const validHeader = `sha256=${createHmac('sha256', appSecret).update(rawBody, 'utf-8').digest('hex')}`;

  it('accepts a correctly signed body', () => {
    expect(isValidMetaSignature({ appSecret, signatureHeader: validHeader, rawBody })).toBe(
      true,
    );
  });

  it('rejects a body that changed after signing', () => {
    expect(
      isValidMetaSignature({
        appSecret,
        signatureHeader: validHeader,
        rawBody: '{"object":"page","entry":[1]}',
      }),
    ).toBe(false);
  });

  it('rejects a signature missing the sha256= prefix', () => {
    expect(
      isValidMetaSignature({
        appSecret,
        signatureHeader: validHeader.replace('sha256=', ''),
        rawBody,
      }),
    ).toBe(false);
  });

  it('fails closed with no secret, no header, or no body', () => {
    expect(isValidMetaSignature({ appSecret: '', signatureHeader: validHeader, rawBody })).toBe(false);
    expect(isValidMetaSignature({ appSecret, signatureHeader: undefined, rawBody })).toBe(false);
    expect(
      isValidMetaSignature({ appSecret, signatureHeader: validHeader, rawBody: undefined }),
    ).toBe(false);
  });
});

describe('extractMetaMessages', () => {
  const pagePayload = {
    object: 'page',
    entry: [
      {
        id: 'PAGE_ID',
        time: 1_754_200_000_000,
        messaging: [
          {
            sender: { id: 'USER_1' },
            recipient: { id: 'PAGE_ID' },
            timestamp: 1_754_200_000_000,
            message: { mid: 'mid.1', text: 'Do you do move-out cleans?' },
          },
        ],
      },
    ],
  };

  it('pulls one message out of a Facebook payload', () => {
    const [message] = extractMetaMessages(pagePayload);

    expect(message.platform).toBe('FACEBOOK');
    expect(message.senderId).toBe('USER_1');
    expect(message.messageId).toBe('mid.1');
    expect(message.text).toBe('Do you do move-out cleans?');
    expect(message.isEcho).toBe(false);
  });

  it('reads Instagram from the object field', () => {
    const [message] = extractMetaMessages({ ...pagePayload, object: 'instagram' });

    expect(message.platform).toBe('INSTAGRAM');
  });

  it('flags our own echoed messages so they are not filed twice', () => {
    const [message] = extractMetaMessages({
      object: 'page',
      entry: [
        {
          messaging: [
            {
              sender: { id: 'PAGE_ID' },
              recipient: { id: 'USER_1' },
              timestamp: 1_754_200_000_000,
              message: { mid: 'mid.echo', text: 'Yes we do!', is_echo: true },
            },
          ],
        },
      ],
    });

    expect(message.isEcho).toBe(true);
  });

  it('ignores delivery receipts, read receipts and postbacks', () => {
    expect(
      extractMetaMessages({
        object: 'page',
        entry: [
          {
            messaging: [
              { sender: { id: 'USER_1' }, delivery: { mids: ['mid.1'] } },
              { sender: { id: 'USER_1' }, read: { watermark: 1 } },
              { sender: { id: 'USER_1' }, postback: { payload: 'GET_STARTED' } },
            ],
          },
        ],
      } as unknown),
    ).toEqual([]);
  });

  it('collects attachment urls', () => {
    const [message] = extractMetaMessages({
      object: 'page',
      entry: [
        {
          messaging: [
            {
              sender: { id: 'USER_1' },
              recipient: { id: 'PAGE_ID' },
              timestamp: 1_754_200_000_000,
              message: {
                mid: 'mid.2',
                attachments: [
                  { type: 'image', payload: { url: 'https://cdn.fb/1.jpg' } },
                  { type: 'image', payload: {} },
                ],
              },
            },
          ],
        },
      ],
    });

    expect(message.attachmentUrls).toEqual(['https://cdn.fb/1.jpg']);
    expect(message.text).toBe('');
  });

  it('flattens several entries and several events per entry', () => {
    const messages = extractMetaMessages({
      object: 'page',
      entry: [
        {
          messaging: [
            { sender: { id: 'A' }, message: { mid: 'm1', text: 'one' } },
            { sender: { id: 'B' }, message: { mid: 'm2', text: 'two' } },
          ],
        },
        { messaging: [{ sender: { id: 'C' }, message: { mid: 'm3', text: 'three' } }] },
      ],
    });

    expect(messages.map((message) => message.messageId)).toEqual(['m1', 'm2', 'm3']);
  });

  it.each([null, undefined, {}, { entry: [] }, { object: 'page' }])(
    'returns nothing for a malformed payload: %s',
    (payload) => {
      expect(extractMetaMessages(payload)).toEqual([]);
    },
  );
});

describe('classifyConsentKeyword', () => {
  it.each(['STOP', 'stop', ' Stop ', 'STOP.', 'UNSUBSCRIBE', 'cancel', 'QUIT', 'end'])(
    'reads %s as an opt-out',
    (body) => {
      expect(classifyConsentKeyword(body)).toBe(SmsConsent.OPTED_OUT);
    },
  );

  it.each(['START', 'start', 'YES', 'unstop'])('reads %s as an opt-in', (body) => {
    expect(classifyConsentKeyword(body)).toBe(SmsConsent.OPTED_IN);
  });

  it.each([
    'Can we stop by at 3?',
    'Please cancel Thursday',
    'yes please, Thursday works',
    '',
    'Thanks!',
  ])('leaves an ordinary message alone: %s', (body) => {
    // A keyword only counts as consent when it is the *entire* message. Someone
    // writing "please cancel Thursday" is rescheduling a clean, not opting out
    // of every text we will ever send them.
    expect(classifyConsentKeyword(body)).toBeNull();
  });
});
