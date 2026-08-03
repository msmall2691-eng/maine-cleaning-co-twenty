import { defineApplicationRole, STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS } from 'twenty-sdk/define';

import {
  APP_DISPLAY_NAME,
  CHANNEL_MESSAGE_OBJECT_UNIVERSAL_IDENTIFIER,
  CLEANER_OBJECT_UNIVERSAL_IDENTIFIER,
  CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  CREW_OBJECT_UNIVERSAL_IDENTIFIER,
  DEFAULT_ROLE_UNIVERSAL_IDENTIFIER,
  JOB_OBJECT_UNIVERSAL_IDENTIFIER,
  SERVICE_LOCATION_OBJECT_UNIVERSAL_IDENTIFIER,
  SERVICE_PLAN_OBJECT_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

/**
 * What this app's own code is allowed to touch.
 *
 * The scaffolded default grants read *and* write across every object in the
 * workspace. That is fine for a demo and wrong for a business: this app accepts
 * unauthenticated webhooks from the public internet, so a bug or a forged
 * request should be bounded by the permission model, not only by the signature
 * check sitting in front of it.
 *
 * So the blanket flags are off, and each object is listed with the narrowest
 * access its handlers actually need:
 *
 * - **Jobs, Conversations, Messages** — full read/write. The app creates these.
 * - **Service Plans** — read/write, but only so the nightly scheduler can move
 *   the `generatedThrough` watermark forward.
 * - **Properties, Crews, Cleaners** — read only. Roster and property data is
 *   maintained by people, never by a webhook.
 * - **People** — read/write, because inbound enquiries create leads and a STOP
 *   text has to flip the consent field.
 * - **Companies** — read only, enough to attach a thread to a commercial account.
 *
 * Nothing here can delete at all — soft or hard. No logic function in this app
 * issues a delete, so granting the ability would only widen what a bug or a
 * forged webhook could reach. Visits are retired by setting their status to
 * Cancelled or Skipped, which keeps the history intact anyway.
 */
export default defineApplicationRole({
  universalIdentifier: DEFAULT_ROLE_UNIVERSAL_IDENTIFIER,
  label: `${APP_DISPLAY_NAME} app role`,
  description:
    'Scoped permissions for the scheduling and inbox app: full access to jobs and ' +
    'conversations, read-only on crews and properties, no permanent deletes.',
  canReadAllObjectRecords: false,
  canUpdateAllObjectRecords: false,
  canSoftDeleteAllObjectRecords: false,
  canDestroyAllObjectRecords: false,
  canUpdateAllSettings: false,
  canBeAssignedToUsers: false,
  canBeAssignedToAgents: false,
  canBeAssignedToApiKeys: false,
  objectPermissions: [
    {
      objectUniversalIdentifier: JOB_OBJECT_UNIVERSAL_IDENTIFIER,
      canReadObjectRecords: true,
      canUpdateObjectRecords: true,
      canSoftDeleteObjectRecords: false,
      canDestroyObjectRecords: false,
    },
    {
      objectUniversalIdentifier: SERVICE_PLAN_OBJECT_UNIVERSAL_IDENTIFIER,
      canReadObjectRecords: true,
      canUpdateObjectRecords: true,
      canSoftDeleteObjectRecords: false,
      canDestroyObjectRecords: false,
    },
    {
      objectUniversalIdentifier: CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
      canReadObjectRecords: true,
      canUpdateObjectRecords: true,
      canSoftDeleteObjectRecords: false,
      canDestroyObjectRecords: false,
    },
    {
      objectUniversalIdentifier: CHANNEL_MESSAGE_OBJECT_UNIVERSAL_IDENTIFIER,
      canReadObjectRecords: true,
      canUpdateObjectRecords: true,
      canSoftDeleteObjectRecords: false,
      canDestroyObjectRecords: false,
    },
    {
      objectUniversalIdentifier: SERVICE_LOCATION_OBJECT_UNIVERSAL_IDENTIFIER,
      canReadObjectRecords: true,
      canUpdateObjectRecords: false,
      canSoftDeleteObjectRecords: false,
      canDestroyObjectRecords: false,
    },
    {
      objectUniversalIdentifier: CREW_OBJECT_UNIVERSAL_IDENTIFIER,
      canReadObjectRecords: true,
      canUpdateObjectRecords: false,
      canSoftDeleteObjectRecords: false,
      canDestroyObjectRecords: false,
    },
    {
      objectUniversalIdentifier: CLEANER_OBJECT_UNIVERSAL_IDENTIFIER,
      canReadObjectRecords: true,
      canUpdateObjectRecords: false,
      canSoftDeleteObjectRecords: false,
      canDestroyObjectRecords: false,
    },
    {
      objectUniversalIdentifier:
        STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
      canReadObjectRecords: true,
      canUpdateObjectRecords: true,
      canSoftDeleteObjectRecords: false,
      canDestroyObjectRecords: false,
    },
    {
      objectUniversalIdentifier:
        STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.company.universalIdentifier,
      canReadObjectRecords: true,
      canUpdateObjectRecords: false,
      canSoftDeleteObjectRecords: false,
      canDestroyObjectRecords: false,
    },
  ],
  fieldPermissions: [],
  permissionFlagUniversalIdentifiers: [],
});
