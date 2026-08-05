import { describe, expect, it } from 'vitest';

import { triggerParams } from 'src/lib/trigger-payload';

type SendParams = { conversationId?: string; body?: string };

describe('triggerParams', () => {
  it('unwraps an HTTP route payload', () => {
    const params = triggerParams<SendParams>({
      headers: { 'content-type': 'application/json' },
      body: { conversationId: 'abc', body: 'Hi there' },
    });

    expect(params.conversationId).toBe('abc');
    expect(params.body).toBe('Hi there');
  });

  it('passes tool and workflow arguments straight through', () => {
    const params = triggerParams<SendParams>({ conversationId: 'abc', body: 'Hi there' });

    expect(params.conversationId).toBe('abc');
    expect(params.body).toBe('Hi there');
  });

  it('reads a string body from a route payload rather than the payload itself', () => {
    // The regression this file exists for. `body` means the message text to the
    // tool trigger and the whole request body to the route trigger. Reading the
    // outer one gave an object, and `.trim()` on it threw — every reply from the
    // inbox came back as a bare 500.
    const params = triggerParams<SendParams>({
      headers: {},
      body: { conversationId: 'abc', body: 'Hi there' },
    });

    expect(typeof params.body).toBe('string');
  });

  it('survives a route payload with no body at all', () => {
    expect(triggerParams<SendParams>({ headers: {} })).toEqual({});
  });

  it('survives null and undefined', () => {
    expect(triggerParams<SendParams>(null)).toEqual({});
    expect(triggerParams<SendParams>(undefined)).toEqual({});
  });

  it('does not mistake a tool payload that happens to carry a body field', () => {
    // No `headers`, so this is tool arguments — `body` is the message text and
    // must not be treated as a request envelope.
    const params = triggerParams<SendParams>({ body: 'Just the text' });

    expect(params.body).toBe('Just the text');
  });
});
