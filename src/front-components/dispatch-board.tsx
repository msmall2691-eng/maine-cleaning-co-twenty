import { useCallback, useEffect, useMemo, useState } from 'react';
import { RestApiClient } from 'twenty-client-sdk/rest';
import { defineFrontComponent } from 'twenty-sdk/define';
import { enqueueSnackbar } from 'twenty-sdk/front-component';

import { FC_DISPATCH_BOARD_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import {
  ENTRY_METHOD_LABEL,
  JOB_STATUS_STYLE,
  SERVICE_TYPE_LABEL,
  formatDayLabel,
  token,
} from 'src/lib/ui-tokens';

/**
 * The week-at-a-glance dispatch board.
 *
 * ## Why there is no drag-and-drop
 *
 * Front components render through Remote DOM in a Web Worker. Drag events fire,
 * but `event.dataTransfer` is `undefined` and `document`-level listeners never
 * fire — so a drag stops the moment the pointer leaves the card it started on.
 * A drag-to-reschedule board would look right and silently fail.
 *
 * Instead: **tap a job, then tap a day.** One tap to pick up, one to put down.
 * It is faster than dragging on a phone, which is where a dispatcher usually
 * is, and it degrades to an explicit date/time/crew form in the detail panel
 * when the move needs to be precise.
 */

type DispatchJob = {
  id: string;
  name: string;
  isoDate: string;
  startLabel: string;
  scheduledStart: string;
  status: string;
  serviceType?: string | null;
  durationMinutes?: number | null;
  crewSize?: number | null;
  crewId?: string | null;
  locationName?: string | null;
  addressLine?: string | null;
  entryMethod?: string | null;
  entryCode?: string | null;
  accessNotes?: string | null;
  pets?: string | null;
  clientName?: string | null;
  clientNotes?: string | null;
};

type DispatchCrew = { id: string; name: string; colorHex: string; capacityPerDay: number };

type DispatchBoard = {
  timeZone: string;
  todayIsoDate: string;
  weekStart: string;
  days: string[];
  crews: DispatchCrew[];
  jobs: DispatchJob[];
  truncated: boolean;
};

const UNASSIGNED = '__unassigned__';

const addDays = (isoDate: string, days: number): string => {
  const [year, month, day] = isoDate.split('-').map(Number);

  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
};

const DispatchBoardComponent = () => {
  const [weekStart, setWeekStart] = useState<string | undefined>(undefined);
  const [board, setBoard] = useState<DispatchBoard | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [crewFilter, setCrewFilter] = useState<string | null>(null);
  const [isRunSheetOpen, setIsRunSheetOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const load = useCallback(async (targetWeekStart?: string) => {
    setIsLoading(true);
    setLoadError(null);

    try {
      const result = await new RestApiClient().post<DispatchBoard>('/s/dispatch/board', {
        weekStart: targetWeekStart,
      });

      setBoard(result);
      setWeekStart(result.weekStart);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Could not load the schedule.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const visibleJobs = useMemo(() => {
    if (!board) {
      return [];
    }

    if (crewFilter === null) {
      return board.jobs;
    }

    return board.jobs.filter((job) =>
      crewFilter === UNASSIGNED ? !job.crewId : job.crewId === crewFilter,
    );
  }, [board, crewFilter]);

  const jobsByDay = useMemo(() => {
    const grouped: Record<string, DispatchJob[]> = {};

    for (const job of visibleJobs) {
      (grouped[job.isoDate] ??= []).push(job);
    }

    return grouped;
  }, [visibleJobs]);

  const selectedJob = useMemo(
    () => board?.jobs.find((job) => job.id === selectedJobId) ?? null,
    [board, selectedJobId],
  );

  const crewById = useMemo(() => {
    const map: Record<string, DispatchCrew> = {};

    for (const crew of board?.crews ?? []) {
      map[crew.id] = crew;
    }

    return map;
  }, [board]);

  /** The one-tap move: a job is selected, a day column is tapped. */
  const moveSelectedJobToDay = async (isoDate: string) => {
    if (!selectedJob || selectedJob.isoDate === isoDate) {
      return;
    }

    await applyReschedule({ jobId: selectedJob.id, date: isoDate });
  };

  const applyReschedule = async (payload: {
    jobId: string;
    date?: string;
    startTime?: string;
    crewId?: string | null;
    scope?: 'this' | 'future';
  }) => {
    setIsSaving(true);

    try {
      const result = await new RestApiClient().post<{
        ok: boolean;
        warnings?: string[];
        error?: string;
      }>('/s/dispatch/reschedule', payload);

      if (!result.ok) {
        await enqueueSnackbar({
          message: result.error ?? 'Could not move that job.',
          variant: 'error',
        });

        return;
      }

      // Capacity warnings are shown but never block — see reschedule-job.
      await enqueueSnackbar({
        message: result.warnings?.join(' ') ?? 'Job moved.',
        variant: result.warnings && result.warnings.length > 1 ? 'warning' : 'success',
      });

      await load(weekStart);
    } catch (error) {
      await enqueueSnackbar({
        message: error instanceof Error ? error.message : 'Could not move that job.',
        variant: 'error',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const applyStatus = async (jobId: string, status: string) => {
    setIsSaving(true);

    try {
      const result = await new RestApiClient().post<{ ok: boolean; error?: string }>(
        '/s/dispatch/job-status',
        { jobId, status },
      );

      await enqueueSnackbar({
        message: result.ok ? 'Job updated.' : result.error ?? 'Could not update that job.',
        variant: result.ok ? 'success' : 'error',
      });

      if (result.ok) {
        await load(weekStart);
      }
    } catch (error) {
      await enqueueSnackbar({
        message: error instanceof Error ? error.message : 'Could not update that job.',
        variant: 'error',
      });
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading && !board) {
    return <CentredNotice text="Loading the schedule…" />;
  }

  if (loadError && !board) {
    return <CentredNotice text={loadError} isError onRetry={() => void load(weekStart)} />;
  }

  if (!board) {
    return <CentredNotice text="No schedule to show." />;
  }

  const weekLabel = `${formatDayLabel(board.days[0]).dayMonth} – ${
    formatDayLabel(board.days[board.days.length - 1]).dayMonth
  }`;

  return (
    <div style={styles.root}>
      <div style={styles.toolbar}>
        <div style={styles.toolbarGroup}>
          <GhostButton label="‹" title="Previous week" onClick={() => void load(addDays(board.weekStart, -7))} />
          <GhostButton label="Today" onClick={() => void load(undefined)} />
          <GhostButton label="›" title="Next week" onClick={() => void load(addDays(board.weekStart, 7))} />
          <span style={styles.weekLabel}>{weekLabel}</span>
          <span style={styles.mutedSmall}>
            {visibleJobs.length} job{visibleJobs.length === 1 ? '' : 's'}
          </span>
        </div>

        <div style={styles.toolbarGroup}>
          <FilterChip
            label="All crews"
            isActive={crewFilter === null}
            onClick={() => setCrewFilter(null)}
          />
          {board.crews.map((crew) => (
            <FilterChip
              key={crew.id}
              label={crew.name}
              dotColor={crew.colorHex}
              isActive={crewFilter === crew.id}
              onClick={() => setCrewFilter(crewFilter === crew.id ? null : crew.id)}
            />
          ))}
          <FilterChip
            label="Unassigned"
            isActive={crewFilter === UNASSIGNED}
            onClick={() => setCrewFilter(crewFilter === UNASSIGNED ? null : UNASSIGNED)}
          />
          <GhostButton
            label={isRunSheetOpen ? 'Board' : 'Run sheet'}
            onClick={() => setIsRunSheetOpen(!isRunSheetOpen)}
          />
        </div>
      </div>

      {selectedJob && (
        <div style={styles.moveHint}>
          <strong>{selectedJob.locationName ?? selectedJob.name}</strong> is picked up — tap a day
          to move it, or use the panel below.
          <button type="button" style={styles.linkButton} onClick={() => setSelectedJobId(null)}>
            Cancel
          </button>
        </div>
      )}

      {board.truncated && (
        <div style={styles.warningBanner}>
          More jobs this week than the board loads at once — the latest ones are missing
          from the end of the week. Filter by crew to see them.
        </div>
      )}

      <div style={styles.body}>
        {isRunSheetOpen ? (
          <RunSheet board={board} jobs={visibleJobs} crewById={crewById} />
        ) : (
          <div style={styles.weekGrid}>
            {board.days.map((isoDate) => (
              <DayColumn
                key={isoDate}
                isoDate={isoDate}
                todayIsoDate={board.todayIsoDate}
                jobs={jobsByDay[isoDate] ?? []}
                crewById={crewById}
                selectedJobId={selectedJobId}
                isMoveTarget={selectedJob !== null && selectedJob.isoDate !== isoDate}
                onSelectJob={(jobId) => setSelectedJobId(jobId === selectedJobId ? null : jobId)}
                onPickDay={() => void moveSelectedJobToDay(isoDate)}
              />
            ))}
          </div>
        )}

        {selectedJob && (
          <JobPanel
            job={selectedJob}
            crews={board.crews}
            isSaving={isSaving}
            onClose={() => setSelectedJobId(null)}
            onReschedule={applyReschedule}
            onStatus={applyStatus}
          />
        )}
      </div>
    </div>
  );
};

const DayColumn = ({
  isoDate,
  todayIsoDate,
  jobs,
  crewById,
  selectedJobId,
  isMoveTarget,
  onSelectJob,
  onPickDay,
}: {
  isoDate: string;
  todayIsoDate: string;
  jobs: DispatchJob[];
  crewById: Record<string, DispatchCrew>;
  selectedJobId: string | null;
  isMoveTarget: boolean;
  onSelectJob: (jobId: string) => void;
  onPickDay: () => void;
}) => {
  const { weekday, dayMonth } = formatDayLabel(isoDate);
  // Compared against the server's business-local date, not the browser's UTC
  // one — see the note where `todayIsoDate` is built.
  const isToday = isoDate === todayIsoDate;

  return (
    <div
      style={{
        ...styles.dayColumn,
        ...(isMoveTarget ? styles.dayColumnTarget : {}),
        ...(isToday ? styles.dayColumnToday : {}),
      }}
    >
      <button
        type="button"
        title={isMoveTarget ? `Move the selected job to ${weekday} ${dayMonth}` : undefined}
        onClick={onPickDay}
        style={{
          ...styles.dayHeader,
          cursor: isMoveTarget ? 'copy' : 'default',
        }}
      >
        <span style={styles.dayWeekday}>{weekday}</span>
        <span style={styles.dayDate}>{dayMonth}</span>
        <span style={styles.dayCount}>{jobs.length || ''}</span>
      </button>

      <div style={styles.dayJobs}>
        {jobs.length === 0 && <div style={styles.emptyDay}>—</div>}
        {jobs.map((job) => (
          <JobCard
            key={job.id}
            job={job}
            crew={job.crewId ? crewById[job.crewId] : undefined}
            isSelected={job.id === selectedJobId}
            onClick={() => onSelectJob(job.id)}
          />
        ))}
      </div>
    </div>
  );
};

const JobCard = ({
  job,
  crew,
  isSelected,
  onClick,
}: {
  job: DispatchJob;
  crew?: DispatchCrew;
  isSelected: boolean;
  onClick: () => void;
}) => {
  const status = JOB_STATUS_STYLE[job.status] ?? JOB_STATUS_STYLE.SCHEDULED;

  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        ...styles.jobCard,
        borderLeft: `3px solid ${crew?.colorHex ?? token.border.medium}`,
        ...(isSelected ? styles.jobCardSelected : {}),
      }}
    >
      <div style={styles.jobCardTop}>
        <span style={styles.jobTime}>{job.startLabel}</span>
        <span style={{ ...styles.statusDot, background: status.color }} title={status.label} />
      </div>
      <div style={styles.jobTitle}>{job.locationName ?? job.name}</div>
      {job.clientName && <div style={styles.jobSubtitle}>{job.clientName}</div>}
      <div style={styles.jobMeta}>
        {crew?.name ?? 'Unassigned'}
        {job.serviceType ? ` · ${SERVICE_TYPE_LABEL[job.serviceType] ?? job.serviceType}` : ''}
      </div>
    </button>
  );
};

const JobPanel = ({
  job,
  crews,
  isSaving,
  onClose,
  onReschedule,
  onStatus,
}: {
  job: DispatchJob;
  crews: DispatchCrew[];
  isSaving: boolean;
  onClose: () => void;
  onReschedule: (payload: {
    jobId: string;
    date?: string;
    startTime?: string;
    crewId?: string | null;
    scope?: 'this' | 'future';
  }) => Promise<void>;
  onStatus: (jobId: string, status: string) => Promise<void>;
}) => {
  const [date, setDate] = useState(job.isoDate);
  const [time, setTime] = useState(toTimeInput(job.scheduledStart));
  const [crewId, setCrewId] = useState(job.crewId ?? '');
  const [scope, setScope] = useState<'this' | 'future'>('this');

  // Re-seed the form whenever a different job is picked up. Scope resets to the
  // safe option every time, so a series move can never be inherited by the next
  // job someone happens to open.
  useEffect(() => {
    setDate(job.isoDate);
    setTime(toTimeInput(job.scheduledStart));
    setCrewId(job.crewId ?? '');
    setScope('this');
  }, [job.id, job.isoDate, job.scheduledStart, job.crewId]);

  const status = JOB_STATUS_STYLE[job.status] ?? JOB_STATUS_STYLE.SCHEDULED;

  return (
    <div style={styles.panel}>
      <div style={styles.panelHeader}>
        <div>
          <div style={styles.panelTitle}>{job.locationName ?? job.name}</div>
          <div style={styles.mutedSmall}>
            {job.clientName ?? 'No client on file'} · {job.startLabel}
          </div>
        </div>
        <button type="button" style={styles.linkButton} onClick={onClose}>
          Close
        </button>
      </div>

      <div style={{ ...styles.statusPill, background: status.color }}>{status.label}</div>

      <div style={styles.panelSection}>
        {job.addressLine && <PanelRow label="Address" value={job.addressLine} />}
        {job.entryMethod && (
          <PanelRow
            label="Entry"
            value={`${ENTRY_METHOD_LABEL[job.entryMethod] ?? job.entryMethod}${
              job.entryCode ? ` · ${job.entryCode}` : ''
            }`}
          />
        )}
        {job.accessNotes && <PanelRow label="Access" value={job.accessNotes} />}
        {job.pets && <PanelRow label="Pets" value={job.pets} />}
        {job.durationMinutes && <PanelRow label="Duration" value={`${job.durationMinutes} min`} />}
        {job.crewSize && <PanelRow label="Cleaners" value={String(job.crewSize)} />}
        {job.clientNotes && <PanelRow label="Notes" value={job.clientNotes} />}
      </div>

      <div style={styles.panelSection}>
        <div style={styles.panelLabel}>Move this visit</div>
        <div style={styles.formRow}>
          <input
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            style={styles.input}
          />
          <input
            type="time"
            value={time}
            onChange={(event) => setTime(event.target.value)}
            style={styles.input}
          />
        </div>
        <select
          value={crewId}
          onChange={(event) => setCrewId(event.target.value)}
          style={{ ...styles.input, width: '100%' }}
        >
          <option value="">Unassigned</option>
          {crews.map((crew) => (
            <option key={crew.id} value={crew.id}>
              {crew.name}
            </option>
          ))}
        </select>
        {/*
          The two intentions, named in the client's words rather than the
          system's. "This visit only" is preselected on purpose: it is the
          reversible one, and it is what most moves actually are.
        */}
        <div style={styles.scopeGroup}>
          {(
            [
              ['this', 'This visit only', 'A one-off. The standing schedule is unchanged.'],
              [
                'future',
                'This and all future visits',
                'They have changed their regular day or time.',
              ],
            ] as const
          ).map(([value, label, help]) => (
            <label
              key={value}
              style={{
                ...styles.scopeOption,
                ...(scope === value ? styles.scopeOptionSelected : {}),
              }}
            >
              <input
                type="radio"
                name={`scope-${job.id}`}
                value={value}
                checked={scope === value}
                onChange={() => setScope(value)}
              />
              <span>
                <span style={styles.scopeLabel}>{label}</span>
                <span style={styles.scopeHelp}>{help}</span>
              </span>
            </label>
          ))}
        </div>
        <button
          type="button"
          disabled={isSaving}
          onClick={() =>
            void onReschedule({
              jobId: job.id,
              date,
              startTime: time,
              crewId: crewId || null,
              scope,
            })
          }
          style={{ ...styles.primaryButton, ...(isSaving ? styles.buttonDisabled : {}) }}
        >
          {isSaving ? 'Saving…' : scope === 'future' ? 'Move this and future visits' : 'Move job'}
        </button>
        {scope === 'future' && (
          <div style={styles.hint}>
            Later visits line up on the usual cadence counting from this one, and the plan's
            regular day and time change to match. Visits already completed are left alone.
          </div>
        )}
      </div>

      <div style={styles.panelSection}>
        <div style={styles.panelLabel}>Mark as</div>
        <div style={styles.statusButtons}>
          {['CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'NEEDS_RESCHEDULE', 'SKIPPED', 'CANCELLED'].map(
            (statusKey) => (
              <button
                key={statusKey}
                type="button"
                disabled={isSaving || job.status === statusKey}
                onClick={() => void onStatus(job.id, statusKey)}
                style={{
                  ...styles.statusButton,
                  ...(job.status === statusKey ? styles.buttonDisabled : {}),
                  borderColor: JOB_STATUS_STYLE[statusKey]?.color ?? token.border.medium,
                }}
              >
                {JOB_STATUS_STYLE[statusKey]?.label ?? statusKey}
              </button>
            ),
          )}
        </div>
      </div>
    </div>
  );
};

/**
 * The printable version. A crew lead needs the address, the entry code and the
 * pets — not a colour-coded grid — so this collapses the week into a flat list
 * grouped by day and crew.
 */
const RunSheet = ({
  board,
  jobs,
  crewById,
}: {
  board: DispatchBoard;
  jobs: DispatchJob[];
  crewById: Record<string, DispatchCrew>;
}) => (
  <div style={styles.runSheet}>
    {board.days.map((isoDate) => {
      const dayJobs = jobs.filter((job) => job.isoDate === isoDate);

      if (dayJobs.length === 0) {
        return null;
      }

      const { weekday, dayMonth } = formatDayLabel(isoDate);

      return (
        <div key={isoDate} style={styles.runSheetDay}>
          <div style={styles.runSheetDayTitle}>
            {weekday} {dayMonth}
            <span style={styles.mutedSmall}> · {dayJobs.length} jobs</span>
          </div>
          {dayJobs.map((job) => (
            <div key={job.id} style={styles.runSheetRow}>
              <div style={styles.runSheetTime}>{job.startLabel}</div>
              <div style={styles.runSheetDetail}>
                <div style={styles.runSheetName}>
                  {job.locationName ?? job.name}
                  <span style={styles.mutedSmall}>
                    {' '}
                    · {job.crewId ? crewById[job.crewId]?.name ?? 'Crew' : 'Unassigned'}
                  </span>
                </div>
                {job.addressLine && <div style={styles.runSheetMuted}>{job.addressLine}</div>}
                <div style={styles.runSheetMuted}>
                  {job.entryMethod
                    ? `Entry: ${ENTRY_METHOD_LABEL[job.entryMethod] ?? job.entryMethod}`
                    : ''}
                  {job.entryCode ? ` (${job.entryCode})` : ''}
                  {job.pets ? ` · Pets: ${job.pets}` : ''}
                </div>
                {job.clientNotes && <div style={styles.runSheetMuted}>{job.clientNotes}</div>}
              </div>
            </div>
          ))}
        </div>
      );
    })}
    {jobs.length === 0 && <CentredNotice text="Nothing scheduled this week." />}
  </div>
);

const PanelRow = ({ label, value }: { label: string; value: string }) => (
  <div style={styles.panelRow}>
    <span style={styles.panelRowLabel}>{label}</span>
    <span style={styles.panelRowValue}>{value}</span>
  </div>
);

const GhostButton = ({
  label,
  title,
  onClick,
}: {
  label: string;
  title?: string;
  onClick: () => void;
}) => (
  <button type="button" title={title} onClick={onClick} style={styles.ghostButton}>
    {label}
  </button>
);

const FilterChip = ({
  label,
  isActive,
  dotColor,
  onClick,
}: {
  label: string;
  isActive: boolean;
  dotColor?: string;
  onClick: () => void;
}) => (
  <button
    type="button"
    onClick={onClick}
    style={{ ...styles.chip, ...(isActive ? styles.chipActive : {}) }}
  >
    {dotColor && <span style={{ ...styles.chipDot, background: dotColor }} />}
    {label}
  </button>
);

const CentredNotice = ({
  text,
  isError,
  onRetry,
}: {
  text: string;
  isError?: boolean;
  onRetry?: () => void;
}) => (
  <div style={styles.notice}>
    <span style={{ color: isError ? token.font.danger : token.font.tertiary }}>{text}</span>
    {onRetry && (
      <button type="button" style={styles.linkButton} onClick={onRetry}>
        Try again
      </button>
    )}
  </div>
);

/** ISO instant → "HH:mm" for a time input, in the viewer's own timezone. */
const toTimeInput = (isoTimestamp: string): string => {
  const date = new Date(isoTimestamp);

  if (Number.isNaN(date.getTime())) {
    return '09:00';
  }

  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
};

const styles: Record<string, React.CSSProperties> = {
  root: {
    display: 'flex',
    flexDirection: 'column',
    height: '100%',
    width: '100%',
    minHeight: 0,
    background: token.bg.primary,
    color: token.font.primary,
    fontSize: token.size.sm,
  },
  toolbar: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '8px',
    padding: '10px 12px',
    borderBottom: `1px solid ${token.border.light}`,
  },
  toolbarGroup: { display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' },
  weekLabel: { fontWeight: token.weight.semiBold, fontSize: token.size.md, marginLeft: '4px' },
  mutedSmall: { color: token.font.tertiary, fontSize: token.size.xs },
  moveHint: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '8px 12px',
    background: token.bg.transparentLight,
    borderBottom: `1px solid ${token.border.light}`,
    fontSize: token.size.xs,
  },
  warningBanner: {
    padding: '8px 12px',
    background: token.bg.transparentLight,
    color: token.font.secondary,
    fontSize: token.size.xs,
    borderBottom: `1px solid ${token.border.light}`,
  },
  body: { display: 'flex', flex: 1, minHeight: 0, overflow: 'hidden' },
  weekGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
    gap: '1px',
    flex: 1,
    minHeight: 0,
    background: token.border.light,
    overflow: 'auto',
  },
  dayColumn: {
    display: 'flex',
    flexDirection: 'column',
    minWidth: 0,
    background: token.bg.primary,
  },
  dayColumnToday: { background: token.bg.secondary },
  dayColumnTarget: { outline: `1px dashed ${token.border.blue}`, outlineOffset: '-2px' },
  dayHeader: {
    display: 'flex',
    alignItems: 'baseline',
    gap: '6px',
    padding: '8px 10px',
    border: 'none',
    background: 'transparent',
    color: 'inherit',
    textAlign: 'left',
    borderBottom: `1px solid ${token.border.light}`,
    font: 'inherit',
  },
  dayWeekday: { fontWeight: token.weight.semiBold, fontSize: token.size.sm },
  dayDate: { color: token.font.tertiary, fontSize: token.size.xs },
  dayCount: { marginLeft: 'auto', color: token.font.tertiary, fontSize: token.size.xs },
  dayJobs: {
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
    padding: '8px',
    overflowY: 'auto',
    flex: 1,
    minHeight: 0,
  },
  emptyDay: { color: token.font.light, fontSize: token.size.xs, textAlign: 'center', padding: '8px' },
  jobCard: {
    display: 'flex',
    flexDirection: 'column',
    gap: '2px',
    padding: '8px',
    borderRadius: token.radius.sm,
    border: `1px solid ${token.border.light}`,
    background: token.bg.secondary,
    color: 'inherit',
    textAlign: 'left',
    cursor: 'pointer',
    font: 'inherit',
    width: '100%',
  },
  jobCardSelected: {
    border: `1px solid ${token.border.blue}`,
    background: token.bg.tertiary,
  },
  jobCardTop: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' },
  jobTime: { fontWeight: token.weight.semiBold, fontSize: token.size.xs },
  statusDot: { width: '8px', height: '8px', borderRadius: '50%', flexShrink: 0 },
  jobTitle: {
    fontSize: token.size.sm,
    fontWeight: token.weight.medium,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  jobSubtitle: {
    fontSize: token.size.xs,
    color: token.font.secondary,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  jobMeta: {
    fontSize: token.size.xxs,
    color: token.font.tertiary,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  panel: {
    width: '300px',
    flexShrink: 0,
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
    padding: '12px',
    borderLeft: `1px solid ${token.border.light}`,
    background: token.bg.secondary,
    overflowY: 'auto',
  },
  panelHeader: { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '8px' },
  panelTitle: { fontSize: token.size.md, fontWeight: token.weight.semiBold },
  panelSection: { display: 'flex', flexDirection: 'column', gap: '6px' },
  panelLabel: {
    fontSize: token.size.xxs,
    textTransform: 'uppercase',
    letterSpacing: '0.06em',
    color: token.font.tertiary,
  },
  panelRow: { display: 'flex', gap: '8px', fontSize: token.size.xs },
  panelRowLabel: { color: token.font.tertiary, minWidth: '68px', flexShrink: 0 },
  panelRowValue: { color: token.font.primary, wordBreak: 'break-word' },
  statusPill: {
    alignSelf: 'flex-start',
    padding: '2px 10px',
    borderRadius: token.radius.pill,
    color: token.font.inverted,
    fontSize: token.size.xxs,
    fontWeight: token.weight.semiBold,
  },
  formRow: { display: 'flex', gap: '6px' },
  input: {
    flex: 1,
    minWidth: 0,
    padding: '6px 8px',
    borderRadius: token.radius.sm,
    border: `1px solid ${token.border.medium}`,
    background: token.bg.primary,
    color: token.font.primary,
    font: 'inherit',
    fontSize: token.size.xs,
  },
  primaryButton: {
    padding: '8px 12px',
    borderRadius: token.radius.sm,
    border: 'none',
    background: token.color.blue,
    color: '#fff',
    fontWeight: token.weight.semiBold,
    fontSize: token.size.xs,
    cursor: 'pointer',
    font: 'inherit',
  },
  statusButtons: { display: 'flex', flexWrap: 'wrap', gap: '6px' },
  statusButton: {
    padding: '4px 8px',
    borderRadius: token.radius.pill,
    border: `1px solid ${token.border.medium}`,
    background: token.bg.primary,
    color: token.font.primary,
    fontSize: token.size.xxs,
    cursor: 'pointer',
    font: 'inherit',
  },
  buttonDisabled: { opacity: 0.5, cursor: 'default' },
  ghostButton: {
    padding: '4px 10px',
    borderRadius: token.radius.sm,
    border: `1px solid ${token.border.light}`,
    background: token.bg.primary,
    color: token.font.primary,
    fontSize: token.size.xs,
    cursor: 'pointer',
    font: 'inherit',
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
  chip: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '5px',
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
  chipDot: { width: '8px', height: '8px', borderRadius: '50%' },
  hint: { fontSize: token.size.xxs, color: token.font.tertiary },
  scopeGroup: { display: 'flex', flexDirection: 'column', gap: '4px', margin: '8px 0' },
  scopeOption: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: '8px',
    padding: '8px',
    borderRadius: '4px',
    border: `1px solid ${token.border.light}`,
    cursor: 'pointer',
  },
  scopeOptionSelected: {
    borderColor: token.border.strong,
    background: token.bg.tertiary,
  },
  scopeLabel: { display: 'block', fontSize: token.size.xs, color: token.font.primary },
  scopeHelp: {
    display: 'block',
    fontSize: token.size.xxs,
    color: token.font.tertiary,
    marginTop: '2px',
  },
  notice: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px',
    height: '100%',
    width: '100%',
    padding: '24px',
    fontSize: token.size.sm,
  },
  runSheet: { flex: 1, overflowY: 'auto', padding: '12px', minHeight: 0 },
  runSheetDay: { marginBottom: '18px' },
  runSheetDayTitle: {
    fontSize: token.size.md,
    fontWeight: token.weight.semiBold,
    paddingBottom: '6px',
    borderBottom: `1px solid ${token.border.light}`,
    marginBottom: '8px',
  },
  runSheetRow: { display: 'flex', gap: '12px', padding: '6px 0' },
  runSheetTime: {
    width: '72px',
    flexShrink: 0,
    fontWeight: token.weight.semiBold,
    fontSize: token.size.xs,
  },
  runSheetDetail: { flex: 1, minWidth: 0 },
  runSheetName: { fontSize: token.size.sm, fontWeight: token.weight.medium },
  runSheetMuted: { fontSize: token.size.xs, color: token.font.secondary },
};

export default defineFrontComponent({
  universalIdentifier: FC_DISPATCH_BOARD_UNIVERSAL_IDENTIFIER,
  name: 'dispatch-board',
  description:
    'Week view of every cleaning job, grouped by day, with tap-to-move rescheduling and a ' +
    'printable crew run sheet.',
  component: DispatchBoardComponent,
});
