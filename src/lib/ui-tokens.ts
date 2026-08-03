/**
 * Twenty's design tokens, as CSS custom properties.
 *
 * Front components must reach for the CSS variables rather than importing
 * theme constants from `twenty-ui`: the SDK mocks that package while it
 * extracts the app manifest, so a module-level import of a theme object is
 * `undefined` at build time and the component renders unstyled. The variables
 * are injected by the host page, so they also follow the workspace's light and
 * dark mode for free.
 */

export const token = {
  bg: {
    primary: 'var(--t-background-primary)',
    secondary: 'var(--t-background-secondary)',
    tertiary: 'var(--t-background-tertiary)',
    transparentLight: 'var(--t-background-transparent-light)',
    danger: 'var(--t-background-danger)',
  },
  font: {
    primary: 'var(--t-font-color-primary)',
    secondary: 'var(--t-font-color-secondary)',
    tertiary: 'var(--t-font-color-tertiary)',
    light: 'var(--t-font-color-light)',
    inverted: 'var(--t-font-color-inverted)',
    danger: 'var(--t-font-color-danger)',
  },
  size: {
    xxs: 'var(--t-font-size-xxs)',
    xs: 'var(--t-font-size-xs)',
    sm: 'var(--t-font-size-sm)',
    md: 'var(--t-font-size-md)',
    lg: 'var(--t-font-size-lg)',
    xl: 'var(--t-font-size-xl)',
  },
  weight: {
    regular: 'var(--t-font-weight-regular)',
    medium: 'var(--t-font-weight-medium)',
    semiBold: 'var(--t-font-weight-semi-bold)',
  },
  border: {
    light: 'var(--t-border-color-light)',
    medium: 'var(--t-border-color-medium)',
    strong: 'var(--t-border-color-strong)',
    blue: 'var(--t-border-color-blue)',
  },
  radius: {
    xs: 'var(--t-border-radius-xs)',
    sm: 'var(--t-border-radius-sm)',
    md: 'var(--t-border-radius-md)',
    pill: 'var(--t-border-radius-pill)',
  },
  accent: {
    primary: 'var(--t-accent-primary)',
    secondary: 'var(--t-accent-secondary)',
    tertiary: 'var(--t-accent-tertiary)',
  },
  color: {
    blue: 'var(--t-color-blue)',
    green: 'var(--t-color-green)',
    red: 'var(--t-color-red)',
    orange: 'var(--t-color-orange)',
    purple: 'var(--t-color-purple)',
    turquoise: 'var(--t-color-turquoise)',
    yellow: 'var(--t-color-yellow)',
    pink: 'var(--t-color-pink)',
    gray: 'var(--t-color-gray)',
  },
} as const;

/** Status pill colours, shared by the dispatch board and the run sheet. */
export const JOB_STATUS_STYLE: Record<string, { label: string; color: string }> = {
  SCHEDULED: { label: 'Scheduled', color: token.color.blue },
  CONFIRMED: { label: 'Confirmed', color: token.color.turquoise },
  IN_PROGRESS: { label: 'In progress', color: token.color.yellow },
  COMPLETED: { label: 'Completed', color: token.color.green },
  NEEDS_RESCHEDULE: { label: 'Needs reschedule', color: token.color.orange },
  SKIPPED: { label: 'Skipped', color: token.color.gray },
  CANCELLED: { label: 'Cancelled', color: token.color.red },
};

export const CHANNEL_STYLE: Record<string, { label: string; color: string; glyph: string }> = {
  SMS: { label: 'Text', color: token.color.green, glyph: '💬' },
  EMAIL: { label: 'Email', color: token.color.blue, glyph: '✉️' },
  FACEBOOK: { label: 'Facebook', color: token.color.purple, glyph: 'f' },
  INSTAGRAM: { label: 'Instagram', color: token.color.pink, glyph: '◉' },
  WEB_FORM: { label: 'Website', color: token.color.orange, glyph: '🌐' },
};

export const SERVICE_TYPE_LABEL: Record<string, string> = {
  STANDARD_CLEAN: 'Standard',
  DEEP_CLEAN: 'Deep clean',
  MOVE_IN_OUT: 'Move in/out',
  POST_CONSTRUCTION: 'Post-construction',
  TURNOVER: 'Turnover',
  OFFICE_CLEAN: 'Office',
};

export const ENTRY_METHOD_LABEL: Record<string, string> = {
  CLIENT_HOME: 'Client home',
  LOCKBOX: 'Lockbox',
  DOOR_CODE: 'Door code',
  SMART_LOCK: 'Smart lock',
  HIDDEN_KEY: 'Hidden key',
  KEY_ON_FILE: 'We hold a key',
  BUILDING_STAFF: 'Building staff',
};

/** "Mon 4 Aug" — the format the day columns and run sheet share. */
export const formatDayLabel = (isoDate: string): { weekday: string; dayMonth: string } => {
  const [year, month, day] = isoDate.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];

  return {
    weekday: weekdays[date.getUTCDay()],
    dayMonth: `${date.getUTCDate()} ${months[date.getUTCMonth()]}`,
  };
};

/** "2 hours ago" / "Yesterday" — relative time for the inbox list. */
export const formatRelativeTime = (isoTimestamp: string | null | undefined): string => {
  if (!isoTimestamp) {
    return '';
  }

  const then = Date.parse(isoTimestamp);

  if (Number.isNaN(then)) {
    return '';
  }

  const minutes = Math.round((Date.now() - then) / 60_000);

  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;

  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;

  const days = Math.round(hours / 24);
  if (days === 1) return 'yesterday';
  if (days < 7) return `${days}d ago`;

  return new Date(then).toISOString().slice(0, 10);
};
