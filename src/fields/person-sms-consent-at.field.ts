import {
  defineField,
  FieldType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import { PERSON_SMS_CONSENT_AT_FIELD_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';

/** When SMS consent last changed — the audit trail carriers ask for. */
export default defineField({
  universalIdentifier: PERSON_SMS_CONSENT_AT_FIELD_UNIVERSAL_IDENTIFIER,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
  name: 'smsConsentAt',
  type: FieldType.DATE_TIME,
  label: 'SMS Consent Updated',
  description: 'Timestamp of the most recent opt-in or opt-out',
  icon: 'IconClockCheck',
});
