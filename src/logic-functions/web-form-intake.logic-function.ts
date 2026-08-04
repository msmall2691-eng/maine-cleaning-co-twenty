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

  /* ── Fields the maine-clean.co estimate widget sends ─────────────────── */
  /** Free-text from the customer. The website calls this `notes`, not `message`. */
  notes?: string;
  sqft?: number | string;
  bathrooms?: number | string;
  frequency?: string;
  petHair?: string;
  condition?: string;
  estimateMin?: number | string;
  estimateMax?: number | string;
  zip?: string;
  /** Base64 data URIs from the website. Counted, never stored — see below. */
  photos?: string[];

  /* ── The names /api/quotes actually uses ─────────────────────────────────
   * The site's optional WEBHOOK_URL branch builds its own payload with
   * `customer`-prefixed keys and a pre-formatted estimate string, rather than
   * the estimate widget's names above. Accepted here so the site needs no
   * code change. */
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  propertyAddress?: string;
  /** Already rendered, e.g. "$150-$200" or "Custom quote". */
  estimateRange?: string;
};

/**
 * Quote requests from maine-clean.co.
 *
 * Written against the website's existing lead webhook rather than inventing a
 * new contract, so wiring the two together is two environment variables on the
 * site (`WEBHOOK_URL`, `WEBHOOK_SECRET`) and no code change there.
 *
 * Those two are a *separate* pair from the site's `CRM_WEBHOOK_URL`, which
 * points at BrightBase. The site fans out to each destination independently, so
 * setting these adds this CRM as an additional sink and leaves BrightBase
 * receiving exactly what it receives today. Nothing here should ever be wired
 * up by repointing `CRM_WEBHOOK_URL`.
 *
 * - **Auth** accepts `X-Webhook-Secret` (what `/api/quotes` sends),
 *   `Authorization: Bearer <secret>`, or `X-Form-Secret`. All three go through
 *   the same constant-time comparison. Note that a header only arrives if it is
 *   also listed in `forwardedRequestHeaders` below — Twenty drops the rest.
 * - **Payload** accepts three vocabularies: the generic one, the estimate
 *   widget's (`notes`, `sqft`, `bathrooms`, `frequency`, `petHair`,
 *   `condition`, `estimateMin/Max`), and `/api/quotes`'s `customer`-prefixed
 *   one (`customerName`, `customerEmail`, `customerPhone`, `propertyAddress`,
 *   `estimateRange`).
 *
 * The property details are folded into the enquiry text rather than used to
 * create a Service Location automatically. Most estimate submissions are people
 * comparing prices, and a Properties list full of houses nobody ever cleaned is
 * worse than retyping an address for the ones that convert. The details are all
 * there in the message when that happens.
 */
const handler = async (event: RoutePayload) => {
  const expectedSecret = process.env.WEB_FORM_SECRET;

  if (!expectedSecret) {
    return new Response(JSON.stringify({ ok: false, error: 'Form intake is not configured.' }), {
      status: 503,
      headers: { 'content-type': 'application/json' },
    });
  }

  if (!isAuthorised(event, expectedSecret)) {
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
    subject: describeServiceType(submission.serviceType)
      ? `Website enquiry — ${describeServiceType(submission.serviceType)}`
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

  // The `customer`-prefixed keys are the same values under different names, so
  // they collapse into the canonical fields here rather than being threaded
  // through every helper below. Explicit names win when both are present.
  return {
    name: cap(submission.name ?? submission.customerName, 120),
    firstName: cap(submission.firstName, 60),
    lastName: cap(submission.lastName, 60),
    email: cap(submission.email ?? submission.customerEmail, 254),
    phone: cap(submission.phone ?? submission.customerPhone, 32),
    message: cap(submission.message, 4000),
    notes: cap(submission.notes, 4000),
    serviceType: cap(submission.serviceType, 60),
    address: cap(submission.address ?? submission.propertyAddress, 300),
    estimateRange: cap(submission.estimateRange, 60),
    preferredDate: cap(submission.preferredDate, 40),
    source: cap(submission.source, 60),
    website: cap(submission.website, 200),
    zip: cap(submission.zip, 16),
    frequency: cap(submission.frequency, 40),
    petHair: cap(submission.petHair, 40),
    condition: cap(submission.condition, 40),
    sqft: submission.sqft,
    bathrooms: submission.bathrooms,
    estimateMin: submission.estimateMin,
    estimateMax: submission.estimateMax,
    // Never carried through. The website sends up to three base64 data URIs at
    // 2 MB each; putting those in a text array would bloat every row and every
    // inbox query that touches it. Only the count reaches the message.
    photos: Array.isArray(submission.photos) ? submission.photos : undefined,
  };
};

/**
 * Accept the site's `Authorization: Bearer` or a plain `X-Form-Secret`.
 *
 * Both go through the constant-time comparison. The bearer branch is checked
 * first only because it is the one the live website uses.
 */
export const isAuthorised = (event: RoutePayload, expectedSecret: string): boolean => {
  // Refuse outright on an unconfigured secret. The handler already returns 503
  // before calling this, so today it is belt and braces — but without it,
  // `constantTimeEquals('', '')` is true, and any request with no auth header
  // at all would authorise. That is a bad thing to leave one refactor away.
  if (!expectedSecret) {
    return false;
  }

  const authorization = event.headers['authorization'] ?? '';
  const bearer = /^Bearer\s+(.+)$/i.exec(authorization.trim());

  if (bearer && constantTimeEquals(bearer[1].trim(), expectedSecret)) {
    return true;
  }

  // `x-webhook-secret` is the one the live site sends from /api/quotes;
  // `x-form-secret` is kept for anything else pointed here later. Both are
  // checked unconditionally rather than short-circuiting on the first
  // non-empty header, so a request carrying a junk value in one and the real
  // secret in the other still authorises — and, more importantly, so the work
  // done does not vary with which header was supplied.
  const viaWebhookHeader = constantTimeEquals(
    event.headers['x-webhook-secret'] ?? '',
    expectedSecret,
  );
  const viaFormHeader = constantTimeEquals(event.headers['x-form-secret'] ?? '', expectedSecret);

  return viaWebhookHeader || viaFormHeader;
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
 * Flatten the submission into one readable message.
 *
 * The inbox shows a conversation, not a form dump, so everything the estimate
 * widget collected is folded into the message body where whoever picks the
 * thread up will actually read it — and in the order they need it: what the
 * customer said first, then the quote, then the property.
 */
const buildEnquiryBody = (submission: FormSubmission): string => {
  const lines: string[] = [];
  const customerText = (submission.message ?? submission.notes ?? '').trim();

  if (customerText) {
    lines.push(customerText);
  }

  const quoted = formatQuoteRange(submission.estimateMin, submission.estimateMax);
  const details: Array<[string, string | undefined]> = [
    ['Service', describeServiceType(submission.serviceType)],
    ['Frequency', describeFrequency(submission.frequency)],
    // `/api/quotes` sends the range already rendered ("$150-$200", or the
    // literal "Custom quote") instead of the two numbers, so fall back to it.
    ['Website quote', quoted ?? submission.estimateRange?.trim()],
    ['Size', formatSqft(submission.sqft)],
    ['Bathrooms', formatBathrooms(submission.bathrooms)],
    ['Condition', describeCondition(submission.condition)],
    ['Pet hair', describePetHair(submission.petHair)],
    ['Address', joinAddress(submission.address, submission.zip)],
    ['Preferred date', submission.preferredDate],
    ['Phone', submission.phone],
    ['Email', submission.email],
    ['Photos', formatPhotoCount(submission.photos)],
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

/** The website's own service keys, spelled out for a human. */
const describeServiceType = (value: string | undefined): string | undefined =>
  ({
    standard: 'Standard clean',
    deep: 'Deep clean',
    str: 'Vacation rental turnover',
    commercial: 'Commercial',
  })[(value ?? '').trim().toLowerCase()] ?? value?.trim() ?? undefined;

const describeFrequency = (value: string | undefined): string | undefined =>
  ({
    weekly: 'Weekly',
    biweekly: 'Every 2 weeks',
    monthly: 'Monthly',
    'one-time': 'One time',
  })[(value ?? '').trim().toLowerCase()] ?? value?.trim() ?? undefined;

const describeCondition = (value: string | undefined): string | undefined => {
  const key = (value ?? '').trim().toLowerCase();

  // "maintenance" is the widget's default and says nothing useful — leave it out
  // so the message only carries the things that change the price.
  return key && key !== 'maintenance'
    ? ({ moderate: 'Moderate', heavy: 'Heavy' })[key] ?? value?.trim()
    : undefined;
};

const describePetHair = (value: string | undefined): string | undefined => {
  const key = (value ?? '').trim().toLowerCase();

  return key && key !== 'none'
    ? ({ some: 'Some', heavy: 'Heavy' })[key] ?? value?.trim()
    : undefined;
};

const formatSqft = (value: number | string | undefined): string | undefined => {
  const sqft = Number(value);

  return Number.isFinite(sqft) && sqft > 0 ? `${sqft.toLocaleString('en-US')} sq ft` : undefined;
};

/** The widget steps in halves, so 2.5 should read as 2½ rather than "2.5". */
const formatBathrooms = (value: number | string | undefined): string | undefined => {
  const baths = Number(value);

  if (!Number.isFinite(baths) || baths <= 0) {
    return undefined;
  }

  const whole = Math.floor(baths);
  const isHalf = baths - whole >= 0.5;

  return isHalf ? `${whole}½` : String(whole);
};

const formatQuoteRange = (
  min: number | string | undefined,
  max: number | string | undefined,
): string | undefined => {
  const low = Number(min);
  const high = Number(max);
  const hasLow = Number.isFinite(low) && low > 0;
  const hasHigh = Number.isFinite(high) && high > 0;

  if (hasLow && hasHigh) {
    return low === high ? `$${low}` : `$${low}–$${high}`;
  }

  return hasLow ? `$${low}` : hasHigh ? `$${high}` : undefined;
};

/**
 * Photos are counted, not carried.
 *
 * The website sends up to three base64 data URIs at 2 MB each. Storing those on
 * the message would put megabytes into a text column that the inbox list reads
 * on every load. The originals stay on the website, where the admin dashboard
 * already shows them.
 */
const formatPhotoCount = (photos: string[] | undefined): string | undefined => {
  const count = photos?.length ?? 0;

  return count > 0
    ? `${count} attached on the website — see the lead in /admin`
    : undefined;
};

const joinAddress = (address: string | undefined, zip: string | undefined): string | undefined => {
  const line = [address?.trim(), zip?.trim()].filter(Boolean).join(' ');

  return line || undefined;
};

const mapSource = (source: string | undefined): LeadSource => {
  const normalised = (source ?? '').trim().toUpperCase().replace(/[^A-Z]/g, '');

  const known: Record<string, LeadSource> = {
    WEBSITEFORM: LeadSource.WEBSITE,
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
    // Twenty drops every header that is not listed here, so an auth header the
    // handler checks for but which is missing from this list can never match.
    forwardedRequestHeaders: [
      'x-webhook-secret',
      'x-form-secret',
      'authorization',
      'content-type',
    ],
  },
});
