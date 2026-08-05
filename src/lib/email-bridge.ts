import { LeadSource, MessageChannel } from 'src/constants/domain';
import type { InboundMessage } from 'src/lib/conversations';

/**
 * Turning Twenty's own synced Gmail into inbox messages.
 *
 * Twenty's mailbox sync writes to its native `Message` model, which the CRM
 * shows on a contact's timeline. The omni-inbox reads this app's own
 * `Conversation` / `ChannelMessage` model. They are two separate tables that
 * happen to describe the same conversation, which is why the inbox's Email tab
 * was permanently empty even though the sync was working perfectly.
 *
 * Everything here is a pure function of a message row so the decisions — is
 * this inbound, is this a client, what does the body say — can be tested
 * without a mailbox.
 */

/** Emails longer than this are truncated. See `buildBody`. */
export const MAX_BODY_LENGTH = 4000;

export type RawParticipant = {
  role?: string | null;
  handle?: string | null;
  displayName?: string | null;
  personId?: string | null;
};

export type RawMessage = {
  id: string;
  subject?: string | null;
  text?: string | null;
  receivedAt?: string | null;
  messageParticipants?: { edges?: Array<{ node: RawParticipant }> } | null;
  messageChannelMessageAssociations?: {
    edges?: Array<{ node: { direction?: string | null } }>;
  } | null;
};

export type SkipReason =
  | 'outbound'
  | 'no-sender'
  | 'self'
  | 'unknown-sender'
  | 'empty-body';

export type Decision =
  | { mirror: true; message: InboundMessage }
  | { mirror: false; reason: SkipReason; handle?: string; subject?: string };

const direction = (message: RawMessage): string =>
  message.messageChannelMessageAssociations?.edges?.[0]?.node?.direction ?? '';

const senderOf = (message: RawMessage): RawParticipant | undefined =>
  (message.messageParticipants?.edges ?? [])
    .map((edge) => edge.node)
    .find((participant) => (participant.role ?? '').toUpperCase() === 'FROM');

/**
 * Gmail sends the whole quoted thread on every reply. Keeping only the part
 * above the quote is the difference between an inbox you can skim and one that
 * repeats the entire history in every bubble.
 */
export const stripQuotedReply = (text: string): string => {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const cut = lines.findIndex((line) =>
    // "On <date>, <someone> wrote:" — Gmail, Outlook and Apple Mail all use a
    // variant of it — plus the two standard separators.
    /^\s*(>|On .+wrote:\s*$|-{2,}\s*Original Message|_{5,}\s*$)/.test(line),
  );

  return (cut === -1 ? lines : lines.slice(0, cut)).join('\n').trim();
};

const buildBody = (text: string | null | undefined): string => {
  const trimmed = stripQuotedReply((text ?? '').trim());

  if (trimmed.length <= MAX_BODY_LENGTH) {
    return trimmed;
  }

  return `${trimmed.slice(0, MAX_BODY_LENGTH)}\n\n[…truncated. Open the contact's timeline for the full email.]`;
};

/** "Anna Sweet" → ["Anna", "Sweet"]. An address is not a name. */
const splitDisplayName = (displayName: string | null | undefined, handle: string) => {
  const value = (displayName ?? '').trim();

  if (!value || value.toLowerCase() === handle.toLowerCase()) {
    return { firstName: undefined, lastName: undefined };
  }

  const parts = value.split(/\s+/).filter(Boolean);

  return { firstName: parts[0], lastName: parts.slice(1).join(' ') || undefined };
};

/**
 * Should this email appear in the inbox, and as what?
 *
 * The interesting decision is `unknown-sender`. Mirroring *every* incoming
 * email turns the omni-inbox into a second spam folder — the live mailbox's
 * three most recent arrivals were a dormant-portal notice, a cold sales pitch
 * and a loan broker, none of which anyone wants sitting next to a client's
 * text. So by default only mail from someone Twenty has already matched to a
 * Person is mirrored: the inbox is for clients, and the mailbox is still the
 * mailbox.
 *
 * `includeUnknownSenders` turns that off for a one-off catch-up run, and the
 * caller is expected to report how many were skipped either way rather than
 * quietly dropping them.
 */
export const decide = (
  message: RawMessage,
  { includeUnknownSenders = false }: { includeUnknownSenders?: boolean } = {},
): Decision => {
  if (direction(message).toUpperCase() !== 'INCOMING') {
    return { mirror: false, reason: 'outbound' };
  }

  const sender = senderOf(message);
  const handle = (sender?.handle ?? '').trim().toLowerCase();

  if (!handle) {
    return { mirror: false, reason: 'no-sender' };
  }

  // The office mailbox emails itself — quote confirmations and intake notices
  // are addressed to office@ and land back in office@, arriving tagged
  // INCOMING. Today those are filtered out for having no Person behind them,
  // but the day someone adds office@ as a contact that accident would flood the
  // inbox with the CRM's own paperwork. A sender who is also a recipient is not
  // a client writing in.
  const recipients = (message.messageParticipants?.edges ?? [])
    .map((edge) => edge.node)
    .filter((participant) => ['TO', 'CC', 'BCC'].includes((participant.role ?? '').toUpperCase()))
    .map((participant) => (participant.handle ?? '').trim().toLowerCase());

  if (recipients.includes(handle)) {
    return { mirror: false, reason: 'self', handle };
  }

  if (!sender?.personId && !includeUnknownSenders) {
    return {
      mirror: false,
      reason: 'unknown-sender',
      handle,
      subject: message.subject ?? undefined,
    };
  }

  const body = buildBody(message.text);

  if (!body) {
    return { mirror: false, reason: 'empty-body', handle };
  }

  const { firstName, lastName } = splitDisplayName(sender?.displayName, handle);

  return {
    mirror: true,
    message: {
      channel: MessageChannel.EMAIL,
      contactHandle: handle,
      body,
      subject: message.subject ?? undefined,
      sentAt: message.receivedAt ?? undefined,
      // Namespaced so it can never collide with a Twilio SID or a Meta message
      // id, and stable across runs so re-running the sync is free.
      externalMessageId: `twenty-email:${message.id}`,
      contactHints: { firstName, lastName, email: handle, leadSource: LeadSource.OTHER },
    },
  };
};
