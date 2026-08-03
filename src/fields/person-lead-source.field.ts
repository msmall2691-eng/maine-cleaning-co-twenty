import {
  defineField,
  FieldType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import { LeadSource } from 'src/constants/domain';
import { PERSON_LEAD_SOURCE_FIELD_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';

/**
 * Where the lead came from. Set automatically by the intake routes — the web
 * form writes WEBSITE, a first-touch Instagram DM writes INSTAGRAM — so the
 * number is honest without anyone having to remember to fill it in.
 */
export default defineField({
  universalIdentifier: PERSON_LEAD_SOURCE_FIELD_UNIVERSAL_IDENTIFIER,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
  name: 'leadSource',
  type: FieldType.SELECT,
  label: 'Lead Source',
  icon: 'IconRoute',
  options: [
    { value: LeadSource.WEBSITE, label: 'Website', position: 0, color: 'blue' },
    { value: LeadSource.REFERRAL, label: 'Referral', position: 1, color: 'green' },
    { value: LeadSource.GOOGLE, label: 'Google', position: 2, color: 'red' },
    { value: LeadSource.FACEBOOK, label: 'Facebook', position: 3, color: 'purple' },
    { value: LeadSource.INSTAGRAM, label: 'Instagram', position: 4, color: 'pink' },
    { value: LeadSource.REPEAT_CLIENT, label: 'Repeat Client', position: 5, color: 'turquoise' },
    { value: LeadSource.OTHER, label: 'Other', position: 6, color: 'gray' },
  ],
});
