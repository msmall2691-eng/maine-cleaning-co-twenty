import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RestApiClient } from 'twenty-client-sdk/rest';
import { defineFrontComponent } from 'twenty-sdk/define';
import { AppPath, enqueueSnackbar, navigate } from 'twenty-sdk/front-component';

import { FC_OMNI_INBOX_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import { CHANNEL_STYLE, formatRelativeTime, token } from 'src/lib/ui-tokens';

/**
 * One inbox for every channel — texts, Facebook and Instagram DMs, and website
 * enquiries — sitting next to the client record they belong to.
 *
 * The point is not that it looks like an email client; it is that a client who
 * texts on Tuesday and DMs on Friday is one person with one history, instead of
 * two apps nobody checks. Threads carry a contact link, so the client record is
 * always one click away.
 *
 * All reads and writes go through the app's own routes rather than straight to
 * the CRM API: the consent check and the outbound record live server-side in
 * `send-message`, and this component is not allowed to route around them.
 */

type InboxThread = {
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

type ThreadMessage = {
  id: string;
  direction: string;
  channel: string;
  body: string;
  sentAt?: string | null;
  deliveryStatus?: string | null;
  errorMessage?: string | null;
  mediaUrls: string[];
};

type ThreadPayload = {
  found: boolean;
  id?: string;
  name?: string;
  channel?: string;
  status?: string;
  contactHandle?: string;
  contactId?: string | null;
  contactName?: string | null;
  isOptedOut: boolean;
  canReply: boolean;
  replyBlockedReason?: string;
  messages: ThreadMessage[];
};

const CHANNEL_TABS: Array<{ key: string | null; label: string }> = [
  { key: null, label: 'All' },
  { key: 'SMS', label: 'Text' },
  { key: 'FACEBOOK', label: 'Facebook' },
  { key: 'INSTAGRAM', label: 'Instagram' },
  { key: 'WEB_FORM', label: 'Website' },
  { key: 'EMAIL', label: 'Email' },
];

const OmniInbox = () => {
  const [threads, setThreads] = useState<InboxThread[]>([]);
  const [channelFilter, setChannelFilter] = useState<string | null>(null);
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [thread, setThread] = useState<ThreadPayload | null>(null);
  const [draft, setDraft] = useState('');
  const [isLoadingList, setIsLoadingList] = useState(true);
  const [isLoadingThread, setIsLoadingThread] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  // Keeps the auto-select effect from re-firing once the user has chosen a
  // thread themselves.
  const hasAutoSelected = useRef(false);

  const loadThreads = useCallback(async () => {
    setIsLoadingList(true);
    setListError(null);

    try {
      const result = await new RestApiClient().post<{ threads: InboxThread[] }>(
        '/s/inbox/threads',
        { channel: channelFilter ?? undefined, onlyUnread },
      );

      setThreads(result.threads ?? []);
    } catch (error) {
      setListError(error instanceof Error ? error.message : 'Could not load the inbox.');
    } finally {
      setIsLoadingList(false);
    }
  }, [channelFilter, onlyUnread]);

  useEffect(() => {
    void loadThreads();
  }, [loadThreads]);

  const openThread = useCallback(async (conversationId: string) => {
    setSelectedThreadId(conversationId);
    setIsLoadingThread(true);
    setDraft('');

    try {
      const result = await new RestApiClient().post<ThreadPayload>('/s/inbox/thread', {
        conversationId,
      });

      setThread(result);

      // Opening a thread marks it read server-side; mirror that locally so the
      // badge clears immediately instead of on the next poll.
      setThreads((current) =>
        current.map((item) =>
          item.id === conversationId ? { ...item, isUnread: false, unreadCount: 0 } : item,
        ),
      );
    } catch (error) {
      await enqueueSnackbar({
        message: error instanceof Error ? error.message : 'Could not open that conversation.',
        variant: 'error',
      });
    } finally {
      setIsLoadingThread(false);
    }
  }, []);

  useEffect(() => {
    if (!hasAutoSelected.current && threads.length > 0 && selectedThreadId === null) {
      hasAutoSelected.current = true;
      void openThread(threads[0].id);
    }
  }, [threads, selectedThreadId, openThread]);

  const send = async () => {
    const body = draft.trim();

    if (!body || !thread?.id) {
      return;
    }

    setIsSending(true);

    try {
      const result = await new RestApiClient().post<{ ok: boolean; error?: string }>(
        '/s/inbox/send',
        { conversationId: thread.id, body },
      );

      if (!result.ok) {
        await enqueueSnackbar({
          message: result.error ?? 'The message could not be sent.',
          variant: 'error',
        });
      } else {
        setDraft('');
      }

      // Reloaded either way: a failed send is recorded in the thread too, and
      // seeing it there beats a toast that disappears.
      await openThread(thread.id);
      await loadThreads();
    } catch (error) {
      await enqueueSnackbar({
        message: error instanceof Error ? error.message : 'The message could not be sent.',
        variant: 'error',
      });
    } finally {
      setIsSending(false);
    }
  };

  const unreadCount = useMemo(
    () => threads.filter((item) => item.isUnread).length,
    [threads],
  );

  return (
    <div style={styles.root}>
      <div style={styles.list}>
        <div style={styles.listHeader}>
          <div style={styles.tabRow}>
            {CHANNEL_TABS.map((tab) => (
              <button
                key={tab.label}
                type="button"
                onClick={() => setChannelFilter(tab.key)}
                style={{
                  ...styles.tab,
                  ...(channelFilter === tab.key ? styles.tabActive : {}),
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div style={styles.listSubHeader}>
            <button
              type="button"
              onClick={() => setOnlyUnread(!onlyUnread)}
              style={{ ...styles.chip, ...(onlyUnread ? styles.chipActive : {}) }}
            >
              Unread{unreadCount > 0 ? ` (${unreadCount})` : ''}
            </button>
            <button type="button" onClick={() => void loadThreads()} style={styles.linkButton}>
              Refresh
            </button>
          </div>
        </div>

        <div style={styles.threadList}>
          {isLoadingList && threads.length === 0 && (
            <div style={styles.listNotice}>Loading conversations…</div>
          )}
          {listError && <div style={{ ...styles.listNotice, color: token.font.danger }}>{listError}</div>}
          {!isLoadingList && !listError && threads.length === 0 && (
            <div style={styles.listNotice}>
              Nothing here yet. New texts, DMs and website enquiries will land in this list.
            </div>
          )}
          {threads.map((item) => (
            <ThreadRow
              key={item.id}
              thread={item}
              isSelected={item.id === selectedThreadId}
              onClick={() => void openThread(item.id)}
            />
          ))}
        </div>
      </div>

      <div style={styles.detail}>
        {!thread && !isLoadingThread && (
          <div style={styles.emptyDetail}>Pick a conversation to read it.</div>
        )}
        {isLoadingThread && !thread && <div style={styles.emptyDetail}>Loading…</div>}

        {thread && (
          <>
            <div style={styles.detailHeader}>
              <div>
                <div style={styles.detailTitle}>
                  {thread.contactName ?? thread.name ?? 'Conversation'}
                </div>
                <div style={styles.mutedSmall}>
                  {CHANNEL_STYLE[thread.channel ?? '']?.label ?? thread.channel} ·{' '}
                  {thread.contactHandle}
                </div>
              </div>
              {thread.contactId && (
                <button
                  type="button"
                  style={styles.linkButton}
                  onClick={() =>
                    void navigate(AppPath.RecordShowPage, {
                      objectNameSingular: 'person',
                      objectRecordId: thread.contactId as string,
                    })
                  }
                >
                  Open contact
                </button>
              )}
            </div>

            <div style={styles.messages}>
              {thread.messages.length === 0 && (
                <div style={styles.listNotice}>No messages in this thread yet.</div>
              )}
              {thread.messages.map((message) => (
                <MessageBubble key={message.id} message={message} />
              ))}
            </div>

            <div style={styles.composer}>
              {thread.canReply ? (
                <>
                  <textarea
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    placeholder={`Reply by ${
                      CHANNEL_STYLE[thread.channel ?? '']?.label ?? 'message'
                    }…`}
                    rows={3}
                    style={styles.textarea}
                  />
                  <div style={styles.composerRow}>
                    <span style={styles.mutedSmall}>
                      {thread.channel === 'SMS'
                        ? `${draft.length} characters · ${Math.max(1, Math.ceil(draft.length / 160))} segment${
                            Math.ceil(draft.length / 160) > 1 ? 's' : ''
                          }`
                        : ''}
                    </span>
                    <button
                      type="button"
                      disabled={isSending || draft.trim().length === 0}
                      onClick={() => void send()}
                      style={{
                        ...styles.primaryButton,
                        ...(isSending || draft.trim().length === 0 ? styles.buttonDisabled : {}),
                      }}
                    >
                      {isSending ? 'Sending…' : 'Send'}
                    </button>
                  </div>
                </>
              ) : (
                <div style={styles.blockedNotice}>
                  {thread.replyBlockedReason ?? 'Replies are not available on this channel.'}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

const ThreadRow = ({
  thread,
  isSelected,
  onClick,
}: {
  thread: InboxThread;
  isSelected: boolean;
  onClick: () => void;
}) => {
  const channel = CHANNEL_STYLE[thread.channel] ?? CHANNEL_STYLE.SMS;

  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        ...styles.threadRow,
        ...(isSelected ? styles.threadRowSelected : {}),
      }}
    >
      <span style={{ ...styles.channelDot, background: channel.color }} title={channel.label} />
      <span style={styles.threadBody}>
        <span style={styles.threadTop}>
          <span
            style={{
              ...styles.threadName,
              fontWeight: thread.isUnread ? token.weight.semiBold : token.weight.regular,
            }}
          >
            {thread.contactName ?? thread.name}
          </span>
          <span style={styles.threadTime}>{formatRelativeTime(thread.lastMessageAt)}</span>
        </span>
        <span style={styles.threadPreview}>{thread.lastMessagePreview ?? ''}</span>
        {thread.status === 'WAITING_ON_US' && (
          <span style={styles.needsReplyTag}>Needs reply</span>
        )}
      </span>
    </button>
  );
};

const MessageBubble = ({ message }: { message: ThreadMessage }) => {
  const isOutbound = message.direction === 'OUTBOUND';
  const failed =
    message.deliveryStatus === 'FAILED' || message.deliveryStatus === 'UNDELIVERED';

  return (
    <div
      style={{
        ...styles.bubbleRow,
        justifyContent: isOutbound ? 'flex-end' : 'flex-start',
      }}
    >
      <div
        style={{
          ...styles.bubble,
          ...(isOutbound ? styles.bubbleOut : styles.bubbleIn),
          ...(failed ? styles.bubbleFailed : {}),
        }}
      >
        {message.body && <div style={styles.bubbleText}>{message.body}</div>}
        {message.mediaUrls.map((url) => (
          <a key={url} href={url} target="_blank" rel="noreferrer" style={styles.attachment}>
            📎 attachment
          </a>
        ))}
        <div style={styles.bubbleMeta}>
          {formatRelativeTime(message.sentAt)}
          {isOutbound && message.deliveryStatus ? ` · ${message.deliveryStatus.toLowerCase()}` : ''}
        </div>
        {failed && message.errorMessage && (
          <div style={styles.bubbleError}>{message.errorMessage}</div>
        )}
      </div>
    </div>
  );
};

const styles: Record<string, React.CSSProperties> = {
  root: {
    display: 'flex',
    height: '100%',
    width: '100%',
    minHeight: 0,
    background: token.bg.primary,
    color: token.font.primary,
    fontSize: token.size.sm,
  },
  list: {
    width: '320px',
    flexShrink: 0,
    display: 'flex',
    flexDirection: 'column',
    minHeight: 0,
    borderRight: `1px solid ${token.border.light}`,
  },
  listHeader: {
    padding: '10px 12px',
    borderBottom: `1px solid ${token.border.light}`,
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
  },
  tabRow: { display: 'flex', flexWrap: 'wrap', gap: '4px' },
  tab: {
    padding: '3px 9px',
    borderRadius: token.radius.pill,
    border: `1px solid ${token.border.light}`,
    background: token.bg.primary,
    color: token.font.secondary,
    fontSize: token.size.xs,
    cursor: 'pointer',
    font: 'inherit',
  },
  tabActive: {
    background: token.bg.tertiary,
    color: token.font.primary,
    borderColor: token.border.strong,
  },
  listSubHeader: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' },
  threadList: { flex: 1, minHeight: 0, overflowY: 'auto' },
  threadRow: {
    display: 'flex',
    gap: '8px',
    alignItems: 'flex-start',
    width: '100%',
    padding: '10px 12px',
    border: 'none',
    borderBottom: `1px solid ${token.border.light}`,
    background: 'transparent',
    color: 'inherit',
    textAlign: 'left',
    cursor: 'pointer',
    font: 'inherit',
  },
  threadRowSelected: { background: token.bg.tertiary },
  channelDot: { width: '8px', height: '8px', borderRadius: '50%', marginTop: '5px', flexShrink: 0 },
  threadBody: { display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0, flex: 1 },
  threadTop: { display: 'flex', justifyContent: 'space-between', gap: '8px' },
  threadName: {
    fontSize: token.size.sm,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  threadTime: { fontSize: token.size.xxs, color: token.font.tertiary, flexShrink: 0 },
  threadPreview: {
    fontSize: token.size.xs,
    color: token.font.secondary,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  needsReplyTag: {
    alignSelf: 'flex-start',
    marginTop: '2px',
    padding: '1px 7px',
    borderRadius: token.radius.pill,
    background: token.color.orange,
    color: '#fff',
    fontSize: token.size.xxs,
  },
  detail: { flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, minHeight: 0 },
  detailHeader: {
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: '8px',
    padding: '10px 14px',
    borderBottom: `1px solid ${token.border.light}`,
  },
  detailTitle: { fontSize: token.size.md, fontWeight: token.weight.semiBold },
  mutedSmall: { fontSize: token.size.xs, color: token.font.tertiary },
  messages: {
    flex: 1,
    minHeight: 0,
    overflowY: 'auto',
    padding: '14px',
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
  },
  bubbleRow: { display: 'flex', width: '100%' },
  bubble: {
    maxWidth: '72%',
    padding: '8px 10px',
    borderRadius: token.radius.md,
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
  },
  bubbleIn: { background: token.bg.tertiary, color: token.font.primary },
  bubbleOut: { background: token.color.blue, color: '#fff' },
  bubbleFailed: { background: token.bg.danger, color: token.font.danger },
  bubbleText: { fontSize: token.size.sm, whiteSpace: 'pre-wrap', wordBreak: 'break-word' },
  bubbleMeta: { fontSize: token.size.xxs, opacity: 0.75 },
  bubbleError: { fontSize: token.size.xxs, fontWeight: token.weight.semiBold },
  attachment: { fontSize: token.size.xs, color: 'inherit', textDecoration: 'underline' },
  composer: {
    borderTop: `1px solid ${token.border.light}`,
    padding: '10px 14px',
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
  },
  textarea: {
    width: '100%',
    resize: 'none',
    padding: '8px 10px',
    borderRadius: token.radius.sm,
    border: `1px solid ${token.border.medium}`,
    background: token.bg.primary,
    color: token.font.primary,
    font: 'inherit',
    fontSize: token.size.sm,
  },
  composerRow: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' },
  primaryButton: {
    padding: '7px 16px',
    borderRadius: token.radius.sm,
    border: 'none',
    background: token.color.blue,
    color: '#fff',
    fontWeight: token.weight.semiBold,
    fontSize: token.size.xs,
    cursor: 'pointer',
    font: 'inherit',
  },
  buttonDisabled: { opacity: 0.5, cursor: 'default' },
  blockedNotice: {
    padding: '10px 12px',
    borderRadius: token.radius.sm,
    background: token.bg.secondary,
    color: token.font.secondary,
    fontSize: token.size.xs,
  },
  chip: {
    padding: '3px 10px',
    borderRadius: token.radius.pill,
    border: `1px solid ${token.border.light}`,
    background: token.bg.primary,
    color: token.font.secondary,
    fontSize: token.size.xs,
    cursor: 'pointer',
    font: 'inherit',
  },
  chipActive: {
    background: token.bg.tertiary,
    color: token.font.primary,
    borderColor: token.border.strong,
  },
  linkButton: {
    border: 'none',
    background: 'transparent',
    color: token.color.blue,
    fontSize: token.size.xs,
    cursor: 'pointer',
    padding: 0,
    font: 'inherit',
  },
  listNotice: { padding: '16px 14px', fontSize: token.size.xs, color: token.font.tertiary },
  emptyDetail: {
    flex: 1,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: token.font.tertiary,
    fontSize: token.size.sm,
  },
};

export default defineFrontComponent({
  universalIdentifier: FC_OMNI_INBOX_UNIVERSAL_IDENTIFIER,
  name: 'omni-channel-inbox',
  description:
    'One inbox for texts, Facebook and Instagram messages, and website enquiries, with ' +
    'threaded replies on whichever channel the client used.',
  component: OmniInbox,
});
