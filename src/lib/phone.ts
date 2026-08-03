/**
 * Phone number handling for a US/Maine business.
 *
 * Twilio always hands us E.164 (`+12075550143`), but people type numbers into
 * the CRM however they like — `(207) 555-0143`, `207-555-0143`, `2075550143`.
 * Matching an inbound text to the right client depends on both sides collapsing
 * to the same string, so every comparison goes through here.
 */

const DEFAULT_COUNTRY_CODE = '1';

/**
 * Normalise to E.164, or return null when the input can't be a phone number.
 *
 * Deliberately conservative: a 10-digit number is assumed North American, an
 * 11-digit number starting with 1 is assumed to already carry the country code,
 * and anything else is only accepted if it already arrived in `+` form.
 */
export const toE164 = (raw: string | null | undefined): string | null => {
  if (!raw) {
    return null;
  }

  const trimmed = raw.trim();
  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');

  if (digits.length === 0) {
    return null;
  }

  if (hasPlus) {
    return digits.length >= 8 ? `+${digits}` : null;
  }

  if (digits.length === 10) {
    return `+${DEFAULT_COUNTRY_CODE}${digits}`;
  }

  if (digits.length === 11 && digits.startsWith(DEFAULT_COUNTRY_CODE)) {
    return `+${digits}`;
  }

  return null;
};

/** True when two numbers refer to the same line, whatever their formatting. */
export const isSamePhoneNumber = (
  a: string | null | undefined,
  b: string | null | undefined,
): boolean => {
  const normalisedA = toE164(a);
  const normalisedB = toE164(b);

  return normalisedA !== null && normalisedA === normalisedB;
};

/** Pretty US formatting for the inbox header — falls back to the raw value. */
export const formatUsPhone = (e164: string | null | undefined): string => {
  const normalised = toE164(e164);

  if (!normalised || !normalised.startsWith('+1') || normalised.length !== 12) {
    return e164 ?? '';
  }

  const digits = normalised.slice(2);

  return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
};

/**
 * Strip Twilio's channel prefix. WhatsApp and other channels arrive as
 * `whatsapp:+12075550143`; SMS arrives bare.
 */
export const stripChannelPrefix = (handle: string | null | undefined): string =>
  (handle ?? '').replace(/^[a-z]+:/i, '');
