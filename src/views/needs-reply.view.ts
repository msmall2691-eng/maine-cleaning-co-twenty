import { defineView, ViewFilterOperand, ViewSortDirection, ViewType } from 'twenty-sdk/define';

import { ConversationStatus } from 'src/constants/domain';
import {
  CONV_CHANNEL_FIELD_UNIVERSAL_IDENTIFIER,
  CONV_CONTACT_FIELD_UNIVERSAL_IDENTIFIER,
  CONV_LAST_MESSAGE_AT_FIELD_UNIVERSAL_IDENTIFIER,
  CONV_LAST_PREVIEW_FIELD_UNIVERSAL_IDENTIFIER,
  CONV_STATUS_FIELD_UNIVERSAL_IDENTIFIER,
  CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  VF_OC_CHANNEL_UNIVERSAL_IDENTIFIER,
  VF_OC_CONTACT_UNIVERSAL_IDENTIFIER,
  VF_OC_LAST_MESSAGE_AT_UNIVERSAL_IDENTIFIER,
  VF_OC_PREVIEW_UNIVERSAL_IDENTIFIER,
  VF_OC_STATUS_UNIVERSAL_IDENTIFIER,
  VIEW_OPEN_CONVERSATIONS_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

/**
 * Threads waiting on us, oldest first.
 *
 * Oldest first is the point: sorting newest-first is how the enquiry from
 * Tuesday quietly never gets answered.
 */
export default defineView({
  universalIdentifier: VIEW_OPEN_CONVERSATIONS_UNIVERSAL_IDENTIFIER,
  name: 'Needs Reply',
  objectUniversalIdentifier: CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  type: ViewType.TABLE,
  icon: 'IconMessageExclamation',
  position: 1,
  filters: [
    {
      universalIdentifier: 'c17e9a44-2d38-4f0e-8b6a-91d4c7e2f5a8',
      fieldMetadataUniversalIdentifier: CONV_STATUS_FIELD_UNIVERSAL_IDENTIFIER,
      operand: ViewFilterOperand.IS,
      value: [ConversationStatus.WAITING_ON_US],
    },
  ],
  sorts: [
    {
      universalIdentifier: 'e92b1c60-4a75-4d3f-b118-7c0e6a2d8f35',
      fieldMetadataUniversalIdentifier: CONV_LAST_MESSAGE_AT_FIELD_UNIVERSAL_IDENTIFIER,
      direction: ViewSortDirection.ASC,
    },
  ],
  fields: [
    {
      universalIdentifier: VF_OC_CONTACT_UNIVERSAL_IDENTIFIER,
      fieldMetadataUniversalIdentifier: CONV_CONTACT_FIELD_UNIVERSAL_IDENTIFIER,
      position: 0,
      isVisible: true,
      size: 200,
    },
    {
      universalIdentifier: VF_OC_CHANNEL_UNIVERSAL_IDENTIFIER,
      fieldMetadataUniversalIdentifier: CONV_CHANNEL_FIELD_UNIVERSAL_IDENTIFIER,
      position: 1,
      isVisible: true,
      size: 120,
    },
    {
      universalIdentifier: VF_OC_PREVIEW_UNIVERSAL_IDENTIFIER,
      fieldMetadataUniversalIdentifier: CONV_LAST_PREVIEW_FIELD_UNIVERSAL_IDENTIFIER,
      position: 2,
      isVisible: true,
      size: 320,
    },
    {
      universalIdentifier: VF_OC_LAST_MESSAGE_AT_UNIVERSAL_IDENTIFIER,
      fieldMetadataUniversalIdentifier: CONV_LAST_MESSAGE_AT_FIELD_UNIVERSAL_IDENTIFIER,
      position: 3,
      isVisible: true,
      size: 170,
    },
    {
      universalIdentifier: VF_OC_STATUS_UNIVERSAL_IDENTIFIER,
      fieldMetadataUniversalIdentifier: CONV_STATUS_FIELD_UNIVERSAL_IDENTIFIER,
      position: 4,
      isVisible: true,
      size: 140,
    },
  ],
});
