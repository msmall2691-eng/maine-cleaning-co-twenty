import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineLogicFunction } from 'twenty-sdk/define';
import type { RoutePayload } from 'twenty-sdk/logic-function';

import { ConversationStatus, MessageChannel } from 'src/constants/domain';
import { FN_GET_INBOX_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';

const DEFAULT_LIMIT = 50;

export type InboxThread = {
  id: string;
  name: string;
  channel: string;
  status: string;
  contactHandle: string;
  contactId?: string | null;
  contactName?: string | null;
  subject?: string | null;
  lastMessageAt?: string | null;
  lastMessagePreview?: string | null;
  isUnread: boolean;
  unreadCount: number;
};

export type InboxPayload = {
  threads: InboxThread[];
  counts: { total: number; unread: number; needsReply: number };
};

/**
 * The conversation list for the omni-channel inbox.
 *
 * Optional `channel` and `status` filters back the tabs at the top of the
 * inbox; the counts are computed over the returned page so the badges stay
 * consistent with what is on screen rather than with a second query that may
 * have moved on.
 */
const handler = async (event: RoutePayload): Promise<InboxPayload> => {
  const client = new CoreApiClient();
  const body = (event.body ?? {}) as {
    channel?: string;
    status?: string;
    limit?: number;
    onlyUnread?: boolean;
    includeClosed?: boolean;
  };

  const filter: Record<string, unknown> = {};

  if (body.channel && isKnownChannel(body.channel)) {
    filter.channel = { eq: body.channel };
  }

  if (body.status && isKnownStatus(body.status)) {
    filter.status = { eq: body.status };
  } else if (!body.includeClosed) {
    // The default inbox hides closed threads — the same way an email client
    // hides archived mail — without making that an explicit filter choice. A
    // record page asks for `includeClosed` because there the whole history is
    // the point.
    filter.status = { neq: ConversationStatus.CLOSED };
  }

  if (body.onlyUnread) {
    filter.isUnread = { eq: true };
  }

  const limit = Math.min(Math.max(Number(body.limit) || DEFAULT_LIMIT, 1), 200);

  const { conversations } = await client.query({
    conversations: {
      __args: {
        filter,
        first: limit,
        orderBy: [{ lastMessageAt: 'DescNullsLast' }],
      },
      edges: {
        node: {
          id: true,
          name: true,
          channel: true,
          status: true,
          contactHandle: true,
          subject: true,
          lastMessageAt: true,
          lastMessagePreview: true,
          isUnread: true,
          unreadCount: true,
          contactId: true,
          contact: { id: true, name: { firstName: true, lastName: true } },
        },
      },
    },
  });

  const threads: InboxThread[] = (conversations?.edges ?? []).map(
    (edge: { node: RawConversation }) => {
      const node = edge.node;
      const contactName = [node.contact?.name?.firstName, node.contact?.name?.lastName]
        .filter(Boolean)
        .join(' ')
        .trim();

      return {
        id: node.id,
        name: node.name ?? 'Conversation',
        channel: node.channel ?? MessageChannel.SMS,
        status: node.status ?? ConversationStatus.OPEN,
        contactHandle: node.contactHandle ?? '',
        contactId: node.contactId ?? null,
        contactName: contactName || null,
        subject: node.subject ?? null,
        lastMessageAt: node.lastMessageAt ?? null,
        lastMessagePreview: node.lastMessagePreview ?? null,
        isUnread: node.isUnread === true,
        unreadCount: node.unreadCount ?? 0,
      };
    },
  );

  return {
    threads,
    counts: {
      total: threads.length,
      unread: threads.filter((thread) => thread.isUnread).length,
      needsReply: threads.filter(
        (thread) => thread.status === ConversationStatus.WAITING_ON_US,
      ).length,
    },
  };
};

type RawConversation = {
  id: string;
  name?: string | null;
  channel?: string | null;
  status?: string | null;
  contactHandle?: string | null;
  subject?: string | null;
  lastMessageAt?: string | null;
  lastMessagePreview?: string | null;
  isUnread?: boolean | null;
  unreadCount?: number | null;
  contactId?: string | null;
  contact?: { id?: string; name?: { firstName?: string; lastName?: string } | null } | null;
};

const isKnownChannel = (value: string): boolean =>
  (Object.values(MessageChannel) as string[]).includes(value);

const isKnownStatus = (value: string): boolean =>
  (Object.values(ConversationStatus) as string[]).includes(value);

export default defineLogicFunction({
  universalIdentifier: FN_GET_INBOX_UNIVERSAL_IDENTIFIER,
  name: 'get-inbox',
  description: 'Returns the conversation list for the omni-channel inbox.',
  timeoutSeconds: 20,
  handler,
  httpRouteTriggerSettings: {
    path: '/inbox/threads',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
