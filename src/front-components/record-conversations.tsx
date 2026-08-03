import { useCallback, useEffect, useState } from 'react';
import { RestApiClient } from 'twenty-client-sdk/rest';
import { defineFrontComponent } from 'twenty-sdk/define';
import { useSelectedRecordIds } from 'twenty-sdk/front-component';

import { FC_RECORD_CONVERSATIONS_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import { CHANNEL_STYLE, formatRelativeTime, token } from 'src/lib/ui-tokens';

/**
 * A "Messages" tab on the client record.
 *
 * The inbox answers "who needs a reply?". This answers the other question —
 * "what have we actually said to this person?" — without leaving their record.
 * It reuses the same `/s/inbox/threads` route and filters client-side, so there
 * is one definition of what a thread looks like rather than two.
 */

type InboxThread = {
  id: string;
  name: string;
  channel: string;
  status: string;
  contactHandle: string;
  contactId?: string | null;
  contactName?: string | null;
  lastMessageAt?: string | null;
  lastMessagePreview?: string | null;
  isUnread: boolean;
};

const RecordConversations = () => {
  const selectedRecordIds = useSelectedRecordIds();
  const recordId = selectedRecordIds.length === 1 ? selectedRecordIds[0] : null;

  const [threads, setThreads] = useState<InboxThread[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!recordId) {
      setThreads([]);
      setIsLoading(false);

      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const result = await new RestApiClient().post<{ threads: InboxThread[] }>(
        '/s/inbox/threads',
        // Closed threads included: on a record page the history is the point,
        // unlike the inbox where a closed thread is just noise.
        { limit: 200, includeClosed: true },
      );

      setThreads((result.threads ?? []).filter((thread) => thread.contactId === recordId));
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : 'Could not load this contact’s messages.',
      );
    } finally {
      setIsLoading(false);
    }
  }, [recordId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!recordId) {
    return <Notice text="Open a single record to see its messages." />;
  }

  if (isLoading) {
    return <Notice text="Loading messages…" />;
  }

  if (error) {
    return <Notice text={error} isError />;
  }

  if (threads.length === 0) {
    return <Notice text="No texts, DMs or website enquiries from this contact yet." />;
  }

  return (
    <div style={styles.root}>
      {threads.map((thread) => {
        const channel = CHANNEL_STYLE[thread.channel] ?? CHANNEL_STYLE.SMS;

        return (
          <div key={thread.id} style={styles.row}>
            <span style={{ ...styles.dot, background: channel.color }} />
            <div style={styles.body}>
              <div style={styles.top}>
                <span style={styles.channelLabel}>{channel.label}</span>
                <span style={styles.time}>{formatRelativeTime(thread.lastMessageAt)}</span>
              </div>
              <div style={styles.preview}>{thread.lastMessagePreview ?? '—'}</div>
              {thread.status === 'WAITING_ON_US' && <span style={styles.tag}>Needs reply</span>}
            </div>
          </div>
        );
      })}
    </div>
  );
};

const Notice = ({ text, isError }: { text: string; isError?: boolean }) => (
  <div style={{ ...styles.notice, color: isError ? token.font.danger : token.font.tertiary }}>
    {text}
  </div>
);

const styles: Record<string, React.CSSProperties> = {
  root: {
    display: 'flex',
    flexDirection: 'column',
    height: '100%',
    width: '100%',
    minHeight: 0,
    overflowY: 'auto',
    padding: '8px',
    gap: '4px',
    fontSize: token.size.sm,
    color: token.font.primary,
  },
  row: {
    display: 'flex',
    gap: '8px',
    alignItems: 'flex-start',
    padding: '8px',
    borderRadius: token.radius.sm,
    background: token.bg.secondary,
  },
  dot: { width: '8px', height: '8px', borderRadius: '50%', marginTop: '5px', flexShrink: 0 },
  body: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '2px' },
  top: { display: 'flex', justifyContent: 'space-between', gap: '8px' },
  channelLabel: { fontSize: token.size.xs, fontWeight: token.weight.semiBold },
  time: { fontSize: token.size.xxs, color: token.font.tertiary },
  preview: {
    fontSize: token.size.xs,
    color: token.font.secondary,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  tag: {
    alignSelf: 'flex-start',
    padding: '1px 7px',
    borderRadius: token.radius.pill,
    background: token.color.orange,
    color: '#fff',
    fontSize: token.size.xxs,
  },
  notice: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    height: '100%',
    width: '100%',
    padding: '16px',
    textAlign: 'center',
    fontSize: token.size.xs,
  },
};

export default defineFrontComponent({
  universalIdentifier: FC_RECORD_CONVERSATIONS_UNIVERSAL_IDENTIFIER,
  name: 'record-conversations',
  description: 'Shows every message thread with this contact, across all channels.',
  component: RecordConversations,
});
