import { sendTwilioSms } from 'src/lib/twilio';

/**
 * Tell the office something needs a human.
 *
 * Deliberately a text and not an email: the two things that use this — a
 * client waiting on a reply, and tomorrow's reminders waiting for approval —
 * are both time-boxed, and the office already misses email. That is the whole
 * reason these exist.
 *
 * Silent when `OPS_ALERT_PHONE` is unset, so nothing has to be configured for
 * the rest of the app to work, and an unconfigured alert never becomes a
 * failed run.
 */
export const sendOpsAlert = async (
  text: string,
): Promise<{ sent: boolean; reason?: string }> => {
  const to = process.env.OPS_ALERT_PHONE;
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;

  if (!to) {
    return { sent: false, reason: 'OPS_ALERT_PHONE is not set, so no alert was sent.' };
  }

  if (!accountSid || !authToken) {
    return { sent: false, reason: 'Twilio is not configured, so no alert was sent.' };
  }

  const result = await sendTwilioSms({
    accountSid,
    authToken,
    to,
    body: text,
    from: process.env.TWILIO_FROM_NUMBER,
    messagingServiceSid: process.env.TWILIO_MESSAGING_SERVICE_SID,
  });

  return result.ok ? { sent: true } : { sent: false, reason: result.errorMessage };
};

/**
 * Keep an alert inside one or two SMS segments.
 *
 * An alert that arrives as six texts is an alert people mute.
 */
export const clampAlert = (lines: string[], maxLength = 300): string => {
  const text = lines.join('\n');

  if (text.length <= maxLength) {
    return text;
  }

  const kept: string[] = [];
  let used = 0;

  for (const line of lines) {
    if (used + line.length + 1 > maxLength - 20) {
      break;
    }

    kept.push(line);
    used += line.length + 1;
  }

  return `${kept.join('\n')}\n…and ${lines.length - kept.length} more.`;
};
