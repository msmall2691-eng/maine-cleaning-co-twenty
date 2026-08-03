import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineLogicFunction } from 'twenty-sdk/define';
import type { RoutePayload } from 'twenty-sdk/logic-function';

import { MessageChannel, SmsConsent } from 'src/constants/domain';
import { FN_GET_CONVERSATION_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';

const MAX_MESSAGES = 200;

export type ThreadMessage = {
  id: string;
  direction: string;
  channel: string;
  body: string;
  sentAt?: string | null;
  deliveryStatus?: string | null;
  errorMessage?: string | null;
  mediaUrls: string[];
};

export type ThreadPayload = {
  found: boolean;
  id?: string;
  name?: string;
  channel?: string;
  status?: string;
  contactHandle?: string;
  contactId?: string | null;
  contactName?: string | null;
  /** True when this contact has said STOP — the composer disables itself. */
  isOptedOut: boolean;
  /** True when we can actually send on this channel from inside Twenty. */
  canReply: boolean;
  replyBlockedReason?: string;
  messages: ThreadMessage[];
};

const REPLYABLE_CHANNELS = new Set<string>([
  MessageChannel.SMS,
  MessageChannel.FACEBOOK,
  MessageChannel.INSTAGRAM,
]);

/**
 * One thread, its messages, and whether it can be replied to.
 *
 * Opening a thread marks it read — that is what makes the unread badge mean
 * something. `canReply` is decided here rather than in the front component so
 * the UI and the send route can never disagree about whether a reply is
 * allowed.
 */
const handler = async (event: RoutePayload): Promise<ThreadPayload> => {
  const body = (event.body ?? {}) as { conversationId?: string; markRead?: boolean };
  const conversationId = body.conversationId?.trim();

  if (!conversationId) {
    return { found: false, isOptedOut: false, canReply: false, messages: [] };
  }

  const client = new CoreApiClient();

  const { conversations } = await client.query({
    conversations: {
      __args: { filter: { id: { eq: conversationId } }, first: 1 },
      edges: {
        node: {
          id: true,
          name: true,
          channel: true,
          status: true,
          contactHandle: true,
          contactId: true,
          isUnread: true,
          contact: {
            id: true,
            smsConsent: true,
            name: { firstName: true, lastName: true },
          },
        },
      },
    },
  });

  const conversation = conversations?.edges?.[0]?.node as
    | {
        id: string;
        name?: string | null;
        channel?: string | null;
        status?: string | null;
        contactHandle?: string | null;
        contactId?: string | null;
        isUnread?: boolean | null;
        contact?: {
          id?: string;
          smsConsent?: string | null;
          name?: { firstName?: string; lastName?: string } | null;
        } | null;
      }
    | undefined;

  if (!conversation) {
    return { found: false, isOptedOut: false, canReply: false, messages: [] };
  }

  const { channelMessages } = await client.query({
    channelMessages: {
      __args: {
        filter: { conversationId: { eq: conversationId } },
        first: MAX_MESSAGES,
        orderBy: [{ sentAt: 'AscNullsFirst' }],
      },
      edges: {
        node: {
          id: true,
          direction: true,
          channel: true,
          body: true,
          sentAt: true,
          deliveryStatus: true,
          errorMessage: true,
          mediaUrls: true,
        },
      },
    },
  });

  if (body.markRead !== false && conversation.isUnread) {
    await client.mutation({
      updateConversation: {
        __args: { id: conversationId, data: { isUnread: false, unreadCount: 0 } },
        id: true,
      },
    });
  }

  const channel = conversation.channel ?? MessageChannel.SMS;
  const isOptedOut =
    channel === MessageChannel.SMS && conversation.contact?.smsConsent === SmsConsent.OPTED_OUT;

  const contactName = [
    conversation.contact?.name?.firstName,
    conversation.contact?.name?.lastName,
  ]
    .filter(Boolean)
    .join(' ')
    .trim();

  return {
    found: true,
    id: conversation.id,
    name: conversation.name ?? 'Conversation',
    channel,
    status: conversation.status ?? undefined,
    contactHandle: conversation.contactHandle ?? '',
    contactId: conversation.contactId ?? null,
    contactName: contactName || null,
    isOptedOut,
    canReply: REPLYABLE_CHANNELS.has(channel) && !isOptedOut,
    replyBlockedReason: buildBlockedReason(channel, isOptedOut),
    messages: (channelMessages?.edges ?? []).map((edge: { node: RawMessage }) => ({
      id: edge.node.id,
      direction: edge.node.direction ?? 'INBOUND',
      channel: edge.node.channel ?? channel,
      body: edge.node.body ?? '',
      sentAt: edge.node.sentAt ?? null,
      deliveryStatus: edge.node.deliveryStatus ?? null,
      errorMessage: edge.node.errorMessage ?? null,
      mediaUrls: edge.node.mediaUrls ?? [],
    })),
  };
};

type RawMessage = {
  id: string;
  direction?: string | null;
  channel?: string | null;
  body?: string | null;
  sentAt?: string | null;
  deliveryStatus?: string | null;
  errorMessage?: string | null;
  mediaUrls?: string[] | null;
};

const buildBlockedReason = (channel: string, isOptedOut: boolean): string | undefined => {
  if (isOptedOut) {
    return 'This contact has opted out of texts. Reach them by phone or email instead.';
  }

  if (!REPLYABLE_CHANNELS.has(channel)) {
    return channel === MessageChannel.WEB_FORM
      ? 'Website enquiries have no reply channel. Email or call them back from their contact record.'
      : 'Replies are sent from your synced mailbox on this channel.';
  }

  return undefined;
};

export default defineLogicFunction({
  universalIdentifier: FN_GET_CONVERSATION_UNIVERSAL_IDENTIFIER,
  name: 'get-conversation',
  description: 'Returns one conversation with its full message history, and marks it read.',
  timeoutSeconds: 20,
  handler,
  httpRouteTriggerSettings: {
    path: '/inbox/thread',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
