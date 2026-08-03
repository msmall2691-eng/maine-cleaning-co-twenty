import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineLogicFunction } from 'twenty-sdk/define';
import { Response, type RoutePayload } from 'twenty-sdk/logic-function';

import { LeadSource, MessageChannel } from 'src/constants/domain';
import { FN_WEB_FORM_INTAKE_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import { recordInboundMessage } from 'src/lib/conversations';
import { toE164 } from 'src/lib/phone';
import { constantTimeEquals } from 'src/lib/twilio';

type FormSubmission = {
  name?: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  message?: string;
  serviceType?: string;
  address?: string;
  preferredDate?: string;
  source?: string;
  /** Honeypot: a field real people never see and never fill in. */
  website?: string;
};

/**
 * "Request a quote" submissions from themainecleaningco.com.
 *
 * Authenticated with a shared secret in `X-Form-Secret` rather than a Twenty
 * bearer token, because the caller is a public web page and cannot hold a real
 * credential. Put the secret in the *server-side* form handler, never in
 * client-side JavaScript.
 */
const handler = async (event: RoutePayload) => {
  const expectedSecret = process.env.WEB_FORM_SECRET;

  if (!expectedSecret) {
    return new Response(JSON.stringify({ ok: false, error: 'Form intake is not configured.' }), {
      status: 503,
      headers: { 'content-type': 'application/json' },
    });
  }

  if (!constantTimeEquals(event.headers['x-form-secret'] ?? '', expectedSecret)) {
    return new Response(JSON.stringify({ ok: false, error: 'Unauthorised.' }), {
      status: 403,
      headers: { 'content-type': 'application/json' },
    });
  }

  const submission = clampFields((event.body ?? {}) as FormSubmission);

  // Bots fill in every field they find, including the hidden one. Answering 200
  // rather than 403 means the spammer never learns the trap exists.
  if (submission.website) {
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }

  const email = normaliseEmail(submission.email);
  const phone = toE164(submission.phone);

  if (!email && !phone) {
    return new Response(
      JSON.stringify({ ok: false, error: 'An email address or phone number is required.' }),
      { status: 400, headers: { 'content-type': 'application/json' } },
    );
  }

  const [firstName, lastName] = splitName(submission);
  const client = new CoreApiClient();

  const result = await recordInboundMessage(client, {
    channel: MessageChannel.WEB_FORM,
    // The handle keys the thread, so it has to be stable for a returning
    // visitor. Email is the more durable of the two identifiers.
    contactHandle: email ?? phone!,
    body: buildEnquiryBody(submission),
    subject: submission.serviceType
      ? `Website enquiry — ${submission.serviceType}`
      : 'Website enquiry',
    contactHints: {
      firstName,
      lastName,
      email: email ?? undefined,
      phone: phone ?? undefined,
      leadSource: mapSource(submission.source),
    },
  });

  return new Response(
    JSON.stringify({
      ok: true,
      conversationId: result.conversationId,
      contactId: result.contactId,
      createdContact: result.createdContact,
    }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  );
};

/**
 * Trim every field to a sane length before it goes anywhere near the database.
 *
 * The shared secret lives in a website's form handler, which makes it
 * semi-public — a compromised site, or a contractor with repo access, has it.
 * Length caps mean the worst that buys someone is noise in the inbox rather
 * than a table full of megabyte strings.
 */
const clampFields = (submission: FormSubmission): FormSubmission => {
  const cap = (value: string | undefined, max: number): string | undefined =>
    typeof value === 'string' ? value.slice(0, max) : undefined;

  return {
    name: cap(submission.name, 120),
    firstName: cap(submission.firstName, 60),
    lastName: cap(submission.lastName, 60),
    email: cap(submission.email, 254),
    phone: cap(submission.phone, 32),
    message: cap(submission.message, 4000),
    serviceType: cap(submission.serviceType, 60),
    address: cap(submission.address, 300),
    preferredDate: cap(submission.preferredDate, 40),
    source: cap(submission.source, 60),
    website: cap(submission.website, 200),
  };
};

const normaliseEmail = (email: string | undefined): string | null => {
  const trimmed = (email ?? '').trim().toLowerCase();

  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed) ? trimmed : null;
};

/** Accept either a single `name` field or split first/last. */
const splitName = (submission: FormSubmission): [string, string] => {
  if (submission.firstName || submission.lastName) {
    return [(submission.firstName ?? '').trim(), (submission.lastName ?? '').trim()];
  }

  const parts = (submission.name ?? '').trim().split(/\s+/).filter(Boolean);

  if (parts.length === 0) {
    return ['', ''];
  }

  return [parts[0], parts.slice(1).join(' ')];
};

/**
 * Flatten the form into one readable message.
 *
 * The inbox shows a conversation, not a form submission, so the extra fields
 * are folded into the message body where whoever picks the thread up will
 * actually read them.
 */
const buildEnquiryBody = (submission: FormSubmission): string => {
  const lines: string[] = [];

  if (submission.message) {
    lines.push(submission.message.trim());
  }

  const details: Array<[string, string | undefined]> = [
    ['Service', submission.serviceType],
    ['Address', submission.address],
    ['Preferred date', submission.preferredDate],
    ['Phone', submission.phone],
    ['Email', submission.email],
  ];

  const filled = details.filter(([, value]) => value?.trim());

  if (filled.length > 0) {
    if (lines.length > 0) {
      lines.push('');
    }
    for (const [label, value] of filled) {
      lines.push(`${label}: ${value!.trim()}`);
    }
  }

  return lines.join('\n') || 'Website enquiry (no message provided).';
};

const mapSource = (source: string | undefined): LeadSource => {
  const normalised = (source ?? '').trim().toUpperCase().replace(/[^A-Z]/g, '');

  const known: Record<string, LeadSource> = {
    REFERRAL: LeadSource.REFERRAL,
    GOOGLE: LeadSource.GOOGLE,
    FACEBOOK: LeadSource.FACEBOOK,
    INSTAGRAM: LeadSource.INSTAGRAM,
    REPEAT: LeadSource.REPEAT_CLIENT,
    REPEATCLIENT: LeadSource.REPEAT_CLIENT,
  };

  return known[normalised] ?? LeadSource.WEBSITE;
};

export default defineLogicFunction({
  universalIdentifier: FN_WEB_FORM_INTAKE_UNIVERSAL_IDENTIFIER,
  name: 'website-form-intake',
  description:
    'Receives contact-form submissions from the website, creates the lead and opens a ' +
    'conversation in the inbox.',
  timeoutSeconds: 15,
  handler,
  httpRouteTriggerSettings: {
    path: '/channels/web-form',
    httpMethod: 'POST',
    isAuthRequired: false,
    forwardedRequestHeaders: ['x-form-secret', 'content-type'],
  },
});
