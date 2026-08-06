import { defineRole, STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS } from 'twenty-sdk/define';

import {
  AGENT_OPS_ROLE_UNIVERSAL_IDENTIFIER,
  CHANNEL_MESSAGE_OBJECT_UNIVERSAL_IDENTIFIER,
  CLEANER_OBJECT_UNIVERSAL_IDENTIFIER,
  CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  CREW_OBJECT_UNIVERSAL_IDENTIFIER,
  JOB_OBJECT_UNIVERSAL_IDENTIFIER,
  SERVICE_LOCATION_OBJECT_UNIVERSAL_IDENTIFIER,
  SERVICE_PLAN_OBJECT_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

/**
 * What the assistant is allowed to touch.
 *
 * A separate role from the app's own, because Twenty refuses to assign an
 * application role to an agent — and rightly: the app's permissions exist for
 * code whose behaviour is fixed and reviewable, and an assistant's are not the
 * same question.
 *
 * It reads everything it needs and writes almost nothing. The two exceptions
 * are the two things it is actually for: moving a visit, and replying in a
 * thread. Everything else — properties, crews, cleaners, the client book — is
 * read-only, so the worst a misread instruction can produce is a wrong answer
 * rather than a wrong record.
 *
 * No delete of any kind, soft or hard. The prompt says to ask before acting;
 * this is what holds if the prompt is ever talked around.
 */
export default defineRole({
  universalIdentifier: AGENT_OPS_ROLE_UNIVERSAL_IDENTIFIER,
  label: 'Ops Assistant',
  description:
    'What the in-CRM assistant may touch: reads the whole operation, changes only visits ' +
    'and conversations, deletes nothing.',
  canReadAllObjectRecords: false,
  canUpdateAllObjectRecords: false,
  canSoftDeleteAllObjectRecords: false,
  canDestroyAllObjectRecords: false,
  canUpdateAllSettings: false,
  canBeAssignedToUsers: false,
  canBeAssignedToAgents: true,
  canBeAssignedToApiKeys: false,
  objectPermissions: [
    // Rescheduling is the assistant's main job, so visits are writable.
    {
      objectUniversalIdentifier: JOB_OBJECT_UNIVERSAL_IDENTIFIER,
      canReadObjectRecords: true,
      canUpdateObjectRecords: true,
      canSoftDeleteObjectRecords: false,
      canDestroyObjectRecords: false,
    },
    // Replying in a thread updates both of these.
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
    // A plan governs every future visit. Changing one is a decision the owner
    // makes; the assistant can explain it and propose it, not perform it.
    {
      objectUniversalIdentifier: SERVICE_PLAN_OBJECT_UNIVERSAL_IDENTIFIER,
      canReadObjectRecords: true,
      canUpdateObjectRecords: false,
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
    // Read-only on the client book. An assistant editing a phone number or a
    // consent flag is a category of mistake nobody would catch.
    {
      objectUniversalIdentifier:
        STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
      canReadObjectRecords: true,
      canUpdateObjectRecords: false,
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
});
