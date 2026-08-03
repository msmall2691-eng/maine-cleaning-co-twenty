import {
  defineField,
  FieldType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import { SmsConsent } from 'src/constants/domain';
import { PERSON_SMS_CONSENT_FIELD_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';

/**
 * Texting consent, tracked on the client record.
 *
 * US carriers require that a business honour STOP immediately and keep a record
 * of consent. The `send-message` logic function refuses to send an SMS to
 * anyone whose consent is OPTED_OUT, and the Twilio inbound handler flips this
 * field the moment someone texts STOP or START — so the CRM and the carrier
 * never disagree about who may be contacted.
 */
export default defineField({
  universalIdentifier: PERSON_SMS_CONSENT_FIELD_UNIVERSAL_IDENTIFIER,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
  name: 'smsConsent',
  type: FieldType.SELECT,
  label: 'SMS Consent',
  description: 'Whether this person has agreed to receive texts from us',
  icon: 'IconMessageCheck',
  defaultValue: `'${SmsConsent.UNKNOWN}'`,
  options: [
    { value: SmsConsent.UNKNOWN, label: 'Not asked', position: 0, color: 'gray' },
    { value: SmsConsent.OPTED_IN, label: 'Opted in', position: 1, color: 'green' },
    { value: SmsConsent.OPTED_OUT, label: 'Opted out', position: 2, color: 'red' },
  ],
});
