import type { CoreApiClient } from 'twenty-client-sdk/core';

import {
  ConversationStatus,
  DeliveryStatus,
  LeadSource,
  MessageChannel,
  MessageDirection,
  SmsConsent,
  SMS_OPT_IN_KEYWORDS,
  SMS_OPT_OUT_KEYWORDS,
} from 'src/constants/domain';
import { formatUsPhone, toE164 } from 'src/lib/phone';

/**
 * The shared ingestion path for every channel.
 *
 * Twilio, Meta and the website form all funnel through `recordInboundMessage`,
 * so a text and an Instagram DM land in the same inbox with the same shape and
 * the same de-duplication guarantees. Adding a fifth channel later means
 * writing a webhook that normalises its payload into `InboundMessage` — nothing
 * in the inbox UI has to change.
 */

const PREVIEW_LENGTH = 160;

export type InboundMessage = {
  channel: MessageChannel;
  /** The address on this channel: E.164 phone, email, or page-scoped user id. */
  contactHandle: string;
  /** Our own address on this channel — the Twilio number, the page id. */
  ourHandle?: string;
  body: string;
  /** Provider message id. Redeliveries with the same id are ignored. */
  externalMessageId?: string;
  /** Provider thread id, when the provider has one. */
  externalThreadId?: string;
  sentAt?: string;
  mediaUrls?: string[];
  subject?: string;
  /** Hints used only when creating a brand-new contact. */
  contactHints?: {
    firstName?: string;
    lastName?: string;
    email?: string;
    phone?: string;
    leadSource?: LeadSource;
  };
};

export type IngestResult = {
  duplicate: boolean;
  conversationId: string;
  messageId?: string;
  contactId?: string;
  createdContact: boolean;
  createdConversation: boolean;
};

type PersonRecord = {
  id: string;
  smsConsent?: string | null;
  name?: { firstName?: string; lastName?: string };
};
type ConversationRecord = { id: string; contactId?: string | null; unreadCount?: number | null };

/**
 * Record an inbound message, creating the thread and the contact if needed.
 *
 * ## Why the writes happen in this order
 *
 * Every provider redelivers on timeout, and Twilio only allows 15 seconds — so
 * "this handler died halfway through" is a normal Tuesday, not an edge case.
 * The message row is the only one carrying `externalMessageId`, which is what
 * the duplicate check reads, so it is written **before** the thread counters
 * are touched:
 *
 * 1. duplicate check — a retry costs one read and stops here
 * 2. resolve the contact
 * 3. find or create the thread, with its counters left alone
 * 4. write the message — from here on, a retry is recognised as a duplicate
 * 5. bump the thread counters
 *
 * Dying between 4 and 5 undercounts the unread badge by one. Doing it the
 * obvious way round — counters first — means dying in the middle double-counts
 * instead, and shows a client two copies of the same text. An undercount is
 * cosmetic; a duplicate message is not.
 *
 * Beyond that, the unique index on (channel, contactHandle) and the one on
 * `externalMessageId` mean two genuinely concurrent deliveries can't produce a
 * second thread or a second message no matter how the reads interleave.
 */
export const recordInboundMessage = async (
  client: CoreApiClient,
  message: InboundMessage,
): Promise<IngestResult> => {
  if (message.externalMessageId) {
    const existing = await findMessageByExternalId(client, message.externalMessageId);

    if (existing) {
      // The contact is resolved even on the duplicate path. A STOP that was
      // filed and then redelivered — because the first run timed out before it
      // could apply the opt-out — must still reach the consent field, or the
      // CRM keeps showing that person as textable forever.
      return {
        duplicate: true,
        conversationId: existing.conversationId ?? '',
        messageId: existing.id,
        contactId: existing.conversationId
          ? await findConversationContactId(client, existing.conversationId)
          : undefined,
        createdContact: false,
        createdConversation: false,
      };
    }
  }

  const conversation = await findConversation(client, message.channel, message.contactHandle);

  let contactId = conversation?.contactId ?? undefined;
  let createdContact = false;

  if (!contactId) {
    const resolved = await resolveContact(client, message);
    contactId = resolved.contactId;
    createdContact = resolved.created;
  }

  const sentAt = message.sentAt ?? new Date().toISOString();
  const preview = buildPreview(message.body, message.mediaUrls);

  let conversationId: string;
  let createdConversation = false;
  const previousUnreadCount = conversation?.unreadCount ?? 0;

  if (conversation) {
    conversationId = conversation.id;

    // Link the contact now if the thread was missing one, but leave the unread
    // counters until after the message exists — see the note above.
    if ((contactId && !conversation.contactId) || message.externalThreadId) {
      await client.mutation({
        updateConversation: {
          __args: {
            id: conversationId,
            data: {
              ...(contactId && !conversation.contactId ? { contactId } : {}),
              ...(message.externalThreadId
                ? { externalThreadId: message.externalThreadId }
                : {}),
            },
          },
          id: true,
        },
      });
    }
  } else {
    const created = await client.mutation({
      createConversation: {
        __args: {
          data: {
            name: buildConversationName(message),
            channel: message.channel,
            status: ConversationStatus.WAITING_ON_US,
            contactHandle: message.contactHandle,
            externalThreadId: message.externalThreadId ?? message.contactHandle,
            subject: message.subject ?? undefined,
            lastMessageAt: sentAt,
            lastMessagePreview: preview,
            isUnread: false,
            unreadCount: 0,
            ...(contactId ? { contactId } : {}),
          },
        },
        id: true,
      },
    });

    conversationId = created.createConversation.id;
    createdConversation = true;
  }

  const createdMessage = await client.mutation({
    createChannelMessage: {
      __args: {
        data: {
          name: preview || '(attachment)',
          direction: MessageDirection.INBOUND,
          channel: message.channel,
          body: message.body,
          senderHandle: message.contactHandle,
          recipientHandle: message.ourHandle ?? undefined,
          externalMessageId: message.externalMessageId ?? undefined,
          sentAt,
          deliveryStatus: DeliveryStatus.DELIVERED,
          mediaUrls: message.mediaUrls?.length ? message.mediaUrls : undefined,
          conversationId,
        },
      },
      id: true,
    },
  });

  await client.mutation({
    updateConversation: {
      __args: {
        id: conversationId,
        data: {
          status: ConversationStatus.WAITING_ON_US,
          lastMessageAt: sentAt,
          lastMessagePreview: preview,
          isUnread: true,
          unreadCount: previousUnreadCount + 1,
        },
      },
      id: true,
    },
  });

  return {
    duplicate: false,
    conversationId,
    messageId: createdMessage.createChannelMessage.id,
    contactId,
    createdContact,
    createdConversation,
  };
};

/** Record a message we sent, and mark the thread as answered. */
export const recordOutboundMessage = async (
  client: CoreApiClient,
  {
    conversationId,
    channel,
    body,
    toHandle,
    fromHandle,
    externalMessageId,
    deliveryStatus,
    errorMessage,
  }: {
    conversationId: string;
    channel: MessageChannel;
    body: string;
    toHandle: string;
    fromHandle?: string;
    externalMessageId?: string;
    deliveryStatus: DeliveryStatus;
    errorMessage?: string;
  },
): Promise<string> => {
  const sentAt = new Date().toISOString();
  const preview = buildPreview(body);

  const created = await client.mutation({
    createChannelMessage: {
      __args: {
        data: {
          name: preview,
          direction: MessageDirection.OUTBOUND,
          channel,
          body,
          senderHandle: fromHandle ?? undefined,
          recipientHandle: toHandle,
          externalMessageId: externalMessageId ?? undefined,
          sentAt,
          deliveryStatus,
          errorMessage: errorMessage ?? undefined,
          conversationId,
        },
      },
      id: true,
    },
  });

  // A failed send must not mark the thread as handled — it still needs a human.
  const isFailure =
    deliveryStatus === DeliveryStatus.FAILED || deliveryStatus === DeliveryStatus.UNDELIVERED;

  await client.mutation({
    updateConversation: {
      __args: {
        id: conversationId,
        data: {
          lastMessageAt: sentAt,
          lastMessagePreview: preview,
          status: isFailure
            ? ConversationStatus.WAITING_ON_US
            : ConversationStatus.WAITING_ON_CLIENT,
          // Only a failure touches the unread flags, and only to raise them.
          // Sending a reply deliberately does *not* clear them: a client can be
          // typing a second question while we answer the first, and zeroing the
          // count here would bury it. Threads are marked read when someone
          // actually opens one, in `get-conversation`.
          ...(isFailure ? { isUnread: true } : {}),
        },
      },
      id: true,
    },
  });

  return created.createChannelMessage.id;
};

/** The contact linked to a thread, if any. Used on the duplicate-message path. */
const findConversationContactId = async (
  client: CoreApiClient,
  conversationId: string,
): Promise<string | undefined> => {
  const { conversations } = await client.query({
    conversations: {
      __args: { filter: { id: { eq: conversationId } }, first: 1 },
      edges: { node: { id: true, contactId: true } },
    },
  });

  return conversations?.edges?.[0]?.node?.contactId ?? undefined;
};

/** Find a thread by channel and handle. Returns null when there isn't one yet. */
export const findConversation = async (
  client: CoreApiClient,
  channel: MessageChannel,
  contactHandle: string,
): Promise<ConversationRecord | null> => {
  const { conversations } = await client.query({
    conversations: {
      __args: {
        filter: { channel: { eq: channel }, contactHandle: { eq: contactHandle } },
        first: 1,
        orderBy: [{ lastMessageAt: 'DescNullsLast' }],
      },
      edges: { node: { id: true, contactId: true, unreadCount: true } },
    },
  });

  return conversations?.edges?.[0]?.node ?? null;
};

const findMessageByExternalId = async (
  client: CoreApiClient,
  externalMessageId: string,
): Promise<{ id: string; conversationId?: string } | null> => {
  const { channelMessages } = await client.query({
    channelMessages: {
      __args: { filter: { externalMessageId: { eq: externalMessageId } }, first: 1 },
      edges: { node: { id: true, conversationId: true } },
    },
  });

  return channelMessages?.edges?.[0]?.node ?? null;
};

/**
 * Find the Person this message is from, or create one.
 *
 * An inbound message from a stranger *is* a lead for a cleaning company, so
 * creating the contact is the right default — but only after genuinely looking
 * for an existing one, or a repeat client ends up with three records.
 */
const resolveContact = async (
  client: CoreApiClient,
  message: InboundMessage,
): Promise<{ contactId?: string; created: boolean }> => {
  const hints = message.contactHints ?? {};
  const email = hints.email ?? (message.channel === MessageChannel.EMAIL ? message.contactHandle : undefined);
  const phone =
    hints.phone ?? (message.channel === MessageChannel.SMS ? message.contactHandle : undefined);

  const existing =
    (email ? await findPersonByEmail(client, email) : null) ??
    (phone ? await findPersonByPhone(client, phone) : null);

  if (existing) {
    return { contactId: existing.id, created: false };
  }

  // A social DM gives us a page-scoped id and nothing else — no phone, no
  // email, often no real name. Creating a contact from that would litter the
  // CRM with unidentifiable records, so the thread stays unlinked until
  // somebody matches it by hand or the person shares a way to reach them.
  if (!email && !phone) {
    return { created: false };
  }

  const created = await client.mutation({
    createPerson: {
      __args: {
        data: {
          name: {
            firstName: hints.firstName ?? '',
            lastName: hints.lastName ?? (hints.firstName ? '' : formatUsPhone(phone) || 'New enquiry'),
          },
          ...(email ? { emails: { primaryEmail: email } } : {}),
          ...(buildPhonesInput(phone) ?? {}),
          leadSource: hints.leadSource ?? channelToLeadSource(message.channel),
        },
      },
      id: true,
    },
  });

  return { contactId: created.createPerson.id, created: true };
};

const findPersonByEmail = async (
  client: CoreApiClient,
  email: string,
): Promise<PersonRecord | null> => {
  try {
    const { people } = await client.query({
      people: {
        __args: { filter: { emails: { primaryEmail: { eq: email } } }, first: 1 },
        edges: { node: { id: true, name: { firstName: true, lastName: true } } },
      },
    });

    return people?.edges?.[0]?.node ?? null;
  } catch {
    return null;
  }
};

/**
 * Match a Person on their phone number.
 *
 * Twenty splits a phone into a calling code and a national number, and people
 * type the national part with whatever punctuation they like. Filtering on the
 * bare digits with `ilike` is the only match that survives that, so the result
 * is confirmed in code before it is trusted.
 */
export const findPersonByPhone = async (
  client: CoreApiClient,
  phone: string,
): Promise<PersonRecord | null> => {
  const e164 = toE164(phone);

  if (!e164) {
    return null;
  }

  const nationalDigits = e164.startsWith('+1') ? e164.slice(2) : e164.slice(1);

  try {
    const { people } = await client.query({
      people: {
        __args: {
          filter: { phones: { primaryPhoneNumber: { ilike: `%${nationalDigits}%` } } },
          first: 5,
        },
        edges: {
          node: {
            id: true,
            smsConsent: true,
            name: { firstName: true, lastName: true },
            phones: { primaryPhoneNumber: true, primaryPhoneCallingCode: true },
          },
        },
      },
    });

    for (const edge of people?.edges ?? []) {
      const node = edge.node as PersonRecord & {
        phones?: { primaryPhoneNumber?: string; primaryPhoneCallingCode?: string };
      };
      const candidate = toE164(
        `${node.phones?.primaryPhoneCallingCode ?? '+1'}${node.phones?.primaryPhoneNumber ?? ''}`,
      );

      if (candidate === e164) {
        return node;
      }
    }

    return null;
  } catch {
    // An older server may not expose `ilike` on composite subfields. Failing to
    // match is recoverable — a duplicate contact is annoying, a 500 on every
    // inbound text is not.
    return null;
  }
};

const buildPhonesInput = (phone: string | undefined) => {
  const e164 = toE164(phone);

  if (!e164) {
    return null;
  }

  const isNorthAmerican = e164.startsWith('+1');

  return {
    phones: {
      primaryPhoneNumber: isNorthAmerican ? e164.slice(2) : e164.slice(1),
      primaryPhoneCallingCode: isNorthAmerican ? '+1' : '',
      primaryPhoneCountryCode: isNorthAmerican ? 'US' : '',
    },
  };
};

const channelToLeadSource = (channel: MessageChannel): LeadSource => {
  switch (channel) {
    case MessageChannel.WEB_FORM:
      return LeadSource.WEBSITE;
    case MessageChannel.FACEBOOK:
      return LeadSource.FACEBOOK;
    case MessageChannel.INSTAGRAM:
      return LeadSource.INSTAGRAM;
    default:
      return LeadSource.OTHER;
  }
};

const buildConversationName = (message: InboundMessage): string => {
  const who =
    message.channel === MessageChannel.SMS
      ? formatUsPhone(message.contactHandle) || message.contactHandle
      : message.contactHints?.firstName
        ? `${message.contactHints.firstName} ${message.contactHints.lastName ?? ''}`.trim()
        : message.contactHandle;

  return `${channelLabel(message.channel)} · ${who}`;
};

const channelLabel = (channel: MessageChannel): string =>
  ({
    [MessageChannel.SMS]: 'SMS',
    [MessageChannel.EMAIL]: 'Email',
    [MessageChannel.FACEBOOK]: 'Facebook',
    [MessageChannel.INSTAGRAM]: 'Instagram',
    [MessageChannel.WEB_FORM]: 'Website',
  })[channel];

const buildPreview = (body: string, mediaUrls?: string[]): string => {
  const text = (body ?? '').replace(/\s+/g, ' ').trim();

  if (!text && mediaUrls?.length) {
    return `📎 ${mediaUrls.length} attachment${mediaUrls.length > 1 ? 's' : ''}`;
  }

  return text.length > PREVIEW_LENGTH ? `${text.slice(0, PREVIEW_LENGTH - 1)}…` : text;
};

/**
 * Classify an inbound text against the carrier-mandated keywords.
 *
 * Twilio's Advanced Opt-Out already blocks messages to anyone who sent STOP;
 * mirroring it here keeps the CRM honest, so nobody on the team looks at a
 * client record and assumes they can still text them.
 */
export const classifyConsentKeyword = (
  body: string,
): SmsConsent.OPTED_IN | SmsConsent.OPTED_OUT | null => {
  const word = (body ?? '').trim().toUpperCase().replace(/[^A-Z]/g, '');

  if (SMS_OPT_OUT_KEYWORDS.includes(word)) {
    return SmsConsent.OPTED_OUT;
  }

  if (SMS_OPT_IN_KEYWORDS.includes(word)) {
    return SmsConsent.OPTED_IN;
  }

  return null;
};

/** Write a consent change onto the client record, with its timestamp. */
export const applyConsentChange = async (
  client: CoreApiClient,
  personId: string,
  consent: SmsConsent,
): Promise<void> => {
  await client.mutation({
    updatePerson: {
      __args: {
        id: personId,
        data: { smsConsent: consent, smsConsentAt: new Date().toISOString() },
      },
      id: true,
    },
  });
};
