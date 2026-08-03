import {
  defineField,
  FieldType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import { MessageChannel } from 'src/constants/domain';
import { PERSON_PREFERRED_CHANNEL_FIELD_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';

/** How this client would rather hear from us. */
export default defineField({
  universalIdentifier: PERSON_PREFERRED_CHANNEL_FIELD_UNIVERSAL_IDENTIFIER,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
  name: 'preferredChannel',
  type: FieldType.SELECT,
  label: 'Preferred Channel',
  icon: 'IconAntenna',
  options: [
    { value: MessageChannel.SMS, label: 'Text', position: 0, color: 'green' },
    { value: MessageChannel.EMAIL, label: 'Email', position: 1, color: 'blue' },
    { value: MessageChannel.FACEBOOK, label: 'Facebook', position: 2, color: 'purple' },
    { value: MessageChannel.INSTAGRAM, label: 'Instagram', position: 3, color: 'pink' },
  ],
});
