import { defineApplication, FieldType } from 'twenty-sdk/define';

import {
  APP_DESCRIPTION,
  APP_DISPLAY_NAME,
  APPLICATION_UNIVERSAL_IDENTIFIER,
  VAR_BUSINESS_NAME_UNIVERSAL_IDENTIFIER,
  VAR_BUSINESS_TIMEZONE_UNIVERSAL_IDENTIFIER,
  VAR_DEFAULT_JOB_DURATION_MINUTES_UNIVERSAL_IDENTIFIER,
  VAR_SCHEDULING_HORIZON_DAYS_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

/**
 * App identity and configuration.
 *
 * Two kinds of setting live here, and the split matters:
 *
 * - `applicationVariables` ship with the app and carry a sensible default. They
 *   are business preferences — how far ahead to schedule, which timezone — that
 *   someone might tune, and that are harmless if read.
 * - `serverVariables` ship with *no* value. The workspace operator fills them in
 *   under Settings → Applications, and the secret ones are injected only into
 *   logic functions, never into front components. Every third-party credential
 *   belongs in this second group: it is the difference between an API key that
 *   lives on the server and one that is handed to every browser session.
 */
export default defineApplication({
  universalIdentifier: APPLICATION_UNIVERSAL_IDENTIFIER,
  displayName: APP_DISPLAY_NAME,
  description: APP_DESCRIPTION,
  author: 'The Maine Cleaning Co.',
  logo: 'public/logo.svg',

  applicationVariables: {
    BUSINESS_NAME: {
      universalIdentifier: VAR_BUSINESS_NAME_UNIVERSAL_IDENTIFIER,
      description: 'Used when the app signs messages on your behalf.',
      type: FieldType.TEXT,
      value: 'The Maine Cleaning Co.',
      isSecret: false,
    },
    BUSINESS_TIMEZONE: {
      universalIdentifier: VAR_BUSINESS_TIMEZONE_UNIVERSAL_IDENTIFIER,
      description:
        'IANA timezone the schedule is written in. Job times are stored as real instants ' +
        'and displayed against this zone, so a 9am clean stays at 9am across the daylight ' +
        'saving changeover.',
      type: FieldType.TEXT,
      value: 'America/New_York',
      isSecret: false,
    },
    SCHEDULING_HORIZON_DAYS: {
      universalIdentifier: VAR_SCHEDULING_HORIZON_DAYS_UNIVERSAL_IDENTIFIER,
      description:
        'How far ahead the nightly scheduler fills the calendar from recurring plans. ' +
        'Eight weeks is far enough to plan around, close enough that changes stay cheap.',
      type: FieldType.NUMBER,
      value: 56,
      isSecret: false,
    },
    DEFAULT_JOB_DURATION_MINUTES: {
      universalIdentifier: VAR_DEFAULT_JOB_DURATION_MINUTES_UNIVERSAL_IDENTIFIER,
      description: 'Fallback visit length when a service plan does not set one.',
      type: FieldType.NUMBER,
      value: 120,
      isSecret: false,
    },
  },

  serverVariables: {
    /* ── Twilio (SMS) ──────────────────────────────────────────────────── */
    TWILIO_ACCOUNT_SID: {
      description: 'Twilio Account SID, from the Twilio Console dashboard.',
      // Secret, even though Twilio shows it next to the account name. It is the
      // username half of the Basic-Auth pair used to send messages, and marking
      // it secret keeps it out of front components entirely.
      isSecret: true,
      isRequired: false,
    },
    TWILIO_AUTH_TOKEN: {
      description:
        'Twilio Auth Token. Signs and verifies every webhook — inbound texts are rejected ' +
        'without it.',
      isSecret: true,
      isRequired: false,
    },
    TWILIO_FROM_NUMBER: {
      description:
        'Your Twilio number in E.164 form, e.g. +12075550143. Not needed if you use a ' +
        'Messaging Service instead.',
      isSecret: false,
      isRequired: false,
    },
    TWILIO_MESSAGING_SERVICE_SID: {
      description:
        'Messaging Service SID (MG…). Preferred over a bare number: it handles sender ' +
        'rotation and sticky sender for you.',
      isSecret: false,
      isRequired: false,
    },
    TWILIO_WEBHOOK_URL: {
      description:
        'The exact "A message comes in" URL set on the Twilio number, e.g. ' +
        'https://crm.yourdomain.com/s/channels/twilio/inbound — Twilio signs the URL it ' +
        'called, so this must match character for character.',
      isSecret: false,
      isRequired: false,
    },
    TWILIO_STATUS_CALLBACK_URL: {
      description:
        'The delivery-receipt URL, e.g. https://crm.yourdomain.com/s/channels/twilio/status',
      isSecret: false,
      isRequired: false,
    },

    /* ── Meta (Facebook Messenger and Instagram DMs) ───────────────────── */
    META_APP_SECRET: {
      description:
        'Meta app secret. Verifies the X-Hub-Signature-256 on every inbound message.',
      isSecret: true,
      isRequired: false,
    },
    META_VERIFY_TOKEN: {
      description:
        'A random string you invent. Paste the same value into the Meta App Dashboard ' +
        'webhook setup — it is only used for the subscription handshake.',
      isSecret: true,
      isRequired: false,
    },
    META_PAGE_ACCESS_TOKEN: {
      description: 'Page access token for the Facebook Page, used to send replies.',
      isSecret: true,
      isRequired: false,
    },
    META_INSTAGRAM_ACCESS_TOKEN: {
      description:
        'Access token for the linked Instagram professional account. Leave empty to reuse ' +
        'the Page token.',
      isSecret: true,
      isRequired: false,
    },

    /* ── Website contact form ──────────────────────────────────────────── */
    WEB_FORM_SECRET: {
      description:
        'A random string your website sends in the X-Form-Secret header. Keep it in the ' +
        'site’s server-side form handler — never in client-side JavaScript.',
      isSecret: true,
      isRequired: false,
    },
  },
});
