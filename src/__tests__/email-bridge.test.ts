import { describe, expect, it } from 'vitest';

import { MessageChannel } from 'src/constants/domain';
import { decide, MAX_BODY_LENGTH, stripQuotedReply, type RawMessage } from 'src/lib/email-bridge';

const message = (overrides: Partial<RawMessage> = {}): RawMessage => ({
  id: 'msg-1',
  subject: 'Can you come Thursday instead?',
  text: 'Hi — could we move this week to Thursday?',
  receivedAt: '2026-08-05T12:00:00.000Z',
  messageParticipants: {
    edges: [
      {
        node: {
          role: 'FROM',
          handle: 'Anna.D.Sweet@gmail.com',
          displayName: 'Anna Sweet',
          personId: 'person-1',
        },
      },
      { node: { role: 'TO', handle: 'office@mainecleaningco.com', displayName: null } },
    ],
  },
  messageChannelMessageAssociations: { edges: [{ node: { direction: 'INCOMING' } }] },
  ...overrides,
});

describe('decide', () => {
  it('mirrors an inbound email from a known contact', () => {
    const decision = decide(message());

    expect(decision.mirror).toBe(true);

    if (!decision.mirror) return;

    expect(decision.message.channel).toBe(MessageChannel.EMAIL);
    expect(decision.message.body).toBe('Hi — could we move this week to Thursday?');
    expect(decision.message.subject).toBe('Can you come Thursday instead?');
    expect(decision.message.sentAt).toBe('2026-08-05T12:00:00.000Z');
  });

  it('lower-cases the handle so one person is one thread', () => {
    const decision = decide(message());

    expect(decision.mirror && decision.message.contactHandle).toBe('anna.d.sweet@gmail.com');
  });

  it('namespaces the external id so it cannot collide with a Twilio SID', () => {
    const decision = decide(message({ id: 'abc123' }));

    expect(decision.mirror && decision.message.externalMessageId).toBe('twenty-email:abc123');
  });

  it('splits the display name for a contact that has to be created', () => {
    const decision = decide(message());

    expect(decision.mirror && decision.message.contactHints).toMatchObject({
      firstName: 'Anna',
      lastName: 'Sweet',
      email: 'anna.d.sweet@gmail.com',
    });
  });

  it('does not invent a name from an address', () => {
    const decision = decide(
      message({
        messageParticipants: {
          edges: [
            {
              node: {
                role: 'FROM',
                handle: 'anna@example.com',
                displayName: 'anna@example.com',
                personId: 'person-1',
              },
            },
          ],
        },
      }),
    );

    expect(decision.mirror && decision.message.contactHints?.firstName).toBeUndefined();
  });

  it('skips our own outgoing email', () => {
    const decision = decide(
      message({
        messageChannelMessageAssociations: { edges: [{ node: { direction: 'OUTGOING' } }] },
      }),
    );

    expect(decision).toEqual({ mirror: false, reason: 'outbound' });
  });

  it('skips a sender who is not a contact, and says who', () => {
    const decision = decide(
      message({
        subject: 'Grow your business with our loan',
        messageParticipants: {
          edges: [
            {
              node: {
                role: 'FROM',
                handle: 'matt.b@fixmybusinessloan.com',
                displayName: 'Matt B',
                personId: null,
              },
            },
          ],
        },
      }),
    );

    expect(decision.mirror).toBe(false);

    if (decision.mirror) return;

    expect(decision.reason).toBe('unknown-sender');
    // Reported rather than silently dropped, so a real client who slipped
    // through the contact match is recoverable.
    expect(decision.handle).toBe('matt.b@fixmybusinessloan.com');
  });

  it('lets an unknown sender through on an explicit catch-up run', () => {
    const decision = decide(
      message({
        messageParticipants: {
          edges: [
            { node: { role: 'FROM', handle: 'new@client.com', displayName: 'New Client' } },
          ],
        },
      }),
      { includeUnknownSenders: true },
    );

    expect(decision.mirror).toBe(true);
  });

  it('skips the office mailbox emailing itself', () => {
    // Quote confirmations go out from office@ addressed to office@ and come
    // back tagged INCOMING. That is the CRM's own paperwork, not a client.
    const decision = decide(
      message({
        messageParticipants: {
          edges: [
            {
              node: {
                role: 'FROM',
                handle: 'office@mainecleaningco.com',
                displayName: 'The Maine Cleaning Co',
                personId: 'person-office',
              },
            },
            { node: { role: 'TO', handle: 'Office@MaineCleaningCo.com' } },
          ],
        },
      }),
    );

    expect(decision.mirror).toBe(false);
    expect(!decision.mirror && decision.reason).toBe('self');
  });

  it('still mirrors a client who cc-ed someone else', () => {
    const decision = decide(
      message({
        messageParticipants: {
          edges: [
            {
              node: {
                role: 'FROM',
                handle: 'anna@example.com',
                displayName: 'Anna Sweet',
                personId: 'person-1',
              },
            },
            { node: { role: 'TO', handle: 'office@mainecleaningco.com' } },
            { node: { role: 'CC', handle: 'her.husband@example.com' } },
          ],
        },
      }),
    );

    expect(decision.mirror).toBe(true);
  });

  it('skips a message with no sender at all', () => {
    const decision = decide(message({ messageParticipants: { edges: [] } }));

    expect(decision.mirror).toBe(false);
    expect(!decision.mirror && decision.reason).toBe('no-sender');
  });

  it('skips an email whose body is empty once the quote is stripped', () => {
    const decision = decide(message({ text: '\n> everything they said before\n' }));

    expect(decision.mirror).toBe(false);
    expect(!decision.mirror && decision.reason).toBe('empty-body');
  });

  it('truncates a very long email rather than storing the whole thing', () => {
    const decision = decide(message({ text: 'x'.repeat(MAX_BODY_LENGTH + 500) }));

    expect(decision.mirror).toBe(true);

    if (!decision.mirror) return;

    expect(decision.message.body.length).toBeLessThan(MAX_BODY_LENGTH + 200);
    expect(decision.message.body).toContain('truncated');
  });

  it('treats a missing association as outbound rather than guessing', () => {
    // No direction means we cannot prove it came from a client. Mirroring our
    // own sent mail into the inbox as if the client wrote it is the worse error.
    const decision = decide(message({ messageChannelMessageAssociations: { edges: [] } }));

    expect(decision.mirror).toBe(false);
    expect(!decision.mirror && decision.reason).toBe('outbound');
  });
});

describe('stripQuotedReply', () => {
  it('keeps only what the person actually wrote this time', () => {
    const text = [
      'Thursday works, thanks!',
      '',
      'On Wed, 5 Aug 2026 at 09:14, The Maine Cleaning Co wrote:',
      '> Are you free Thursday?',
    ].join('\n');

    expect(stripQuotedReply(text)).toBe('Thursday works, thanks!');
  });

  it('handles the Outlook separator', () => {
    expect(stripQuotedReply('Yes please\n\n-----Original Message-----\nblah')).toBe('Yes please');
  });

  it('leaves an unquoted email alone', () => {
    expect(stripQuotedReply('Just a normal note.')).toBe('Just a normal note.');
  });

  it('does not mangle a message that merely mentions someone wrote something', () => {
    const text = 'The last cleaner wrote: please use the side door. Still true?';

    expect(stripQuotedReply(text)).toBe(text);
  });
});
