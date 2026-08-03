import {
  defineObject,
  FieldType,
  NumberDataType,
  OnDeleteAction,
  RelationType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import { ConversationStatus, MessageChannel } from 'src/constants/domain';
import {
  CHANNEL_MESSAGE_OBJECT_UNIVERSAL_IDENTIFIER,
  COMPANY_CONVERSATIONS_FIELD_UNIVERSAL_IDENTIFIER,
  CONV_ACCOUNT_FIELD_UNIVERSAL_IDENTIFIER,
  CONV_CHANNEL_FIELD_UNIVERSAL_IDENTIFIER,
  CONV_CONTACT_FIELD_UNIVERSAL_IDENTIFIER,
  CONV_CONTACT_HANDLE_FIELD_UNIVERSAL_IDENTIFIER,
  CONV_EXTERNAL_THREAD_ID_FIELD_UNIVERSAL_IDENTIFIER,
  CONV_IS_UNREAD_FIELD_UNIVERSAL_IDENTIFIER,
  CONV_LAST_MESSAGE_AT_FIELD_UNIVERSAL_IDENTIFIER,
  CONV_LAST_PREVIEW_FIELD_UNIVERSAL_IDENTIFIER,
  CONV_MESSAGES_FIELD_UNIVERSAL_IDENTIFIER,
  CONV_SERVICE_LOCATION_FIELD_UNIVERSAL_IDENTIFIER,
  CONV_STATUS_FIELD_UNIVERSAL_IDENTIFIER,
  CONV_SUBJECT_FIELD_UNIVERSAL_IDENTIFIER,
  CONV_UNREAD_COUNT_FIELD_UNIVERSAL_IDENTIFIER,
  CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  MSG_CONVERSATION_FIELD_UNIVERSAL_IDENTIFIER,
  PERSON_CONVERSATIONS_FIELD_UNIVERSAL_IDENTIFIER,
  SERVICE_LOCATION_OBJECT_UNIVERSAL_IDENTIFIER,
  SL_CONVERSATIONS_FIELD_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

/**
 * One thread with one person on one channel.
 *
 * The omni-channel inbox is really just a list of these sorted by
 * `lastMessageAt`. A person who texts *and* DMs on Instagram gets two
 * Conversations, both linked to the same Person record — so the client history
 * stays whole even though the channels are separate.
 *
 * Twenty already syncs Gmail natively into its own Message/MessageThread
 * objects. Rather than duplicate that mailbox, EMAIL conversations here are
 * only created for mail that arrives through the app's own routes (e.g. a
 * forwarded enquiry); day-to-day email still lives on the record's Emails tab.
 */
export default defineObject({
  universalIdentifier: CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  nameSingular: 'conversation',
  namePlural: 'conversations',
  labelSingular: 'Conversation',
  labelPlural: 'Conversations',
  description: 'A message thread with a client on a single channel',
  icon: 'IconMessages',
  fields: [
    {
      universalIdentifier: CONV_CHANNEL_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'channel',
      type: FieldType.SELECT,
      label: 'Channel',
      icon: 'IconAntenna',
      defaultValue: `'${MessageChannel.SMS}'`,
      options: [
        { value: MessageChannel.SMS, label: 'SMS', position: 0, color: 'green' },
        { value: MessageChannel.EMAIL, label: 'Email', position: 1, color: 'blue' },
        { value: MessageChannel.FACEBOOK, label: 'Facebook', position: 2, color: 'purple' },
        { value: MessageChannel.INSTAGRAM, label: 'Instagram', position: 3, color: 'pink' },
        { value: MessageChannel.WEB_FORM, label: 'Website Form', position: 4, color: 'orange' },
      ],
    },
    {
      universalIdentifier: CONV_STATUS_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'status',
      type: FieldType.SELECT,
      label: 'Status',
      icon: 'IconProgressCheck',
      defaultValue: `'${ConversationStatus.OPEN}'`,
      options: [
        { value: ConversationStatus.OPEN, label: 'Open', position: 0, color: 'blue' },
        {
          value: ConversationStatus.WAITING_ON_US,
          label: 'Needs Reply',
          position: 1,
          color: 'orange',
        },
        {
          value: ConversationStatus.WAITING_ON_CLIENT,
          label: 'Waiting on Client',
          position: 2,
          color: 'yellow',
        },
        { value: ConversationStatus.CLOSED, label: 'Closed', position: 3, color: 'gray' },
      ],
    },
    {
      universalIdentifier: CONV_CONTACT_HANDLE_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'contactHandle',
      type: FieldType.TEXT,
      label: 'Contact Handle',
      description:
        'The address on this channel: E.164 phone for SMS, email address for email, ' +
        'page-scoped user id for Facebook and Instagram',
      icon: 'IconAddressBook',
    },
    {
      universalIdentifier: CONV_EXTERNAL_THREAD_ID_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'externalThreadId',
      type: FieldType.TEXT,
      label: 'External Thread ID',
      description: 'The provider-side conversation id, used to match inbound messages',
      icon: 'IconHash',
    },
    {
      universalIdentifier: CONV_SUBJECT_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'subject',
      type: FieldType.TEXT,
      label: 'Subject',
      icon: 'IconTag',
    },
    {
      universalIdentifier: CONV_LAST_MESSAGE_AT_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'lastMessageAt',
      type: FieldType.DATE_TIME,
      label: 'Last Message At',
      icon: 'IconClock',
    },
    {
      universalIdentifier: CONV_LAST_PREVIEW_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'lastMessagePreview',
      type: FieldType.TEXT,
      label: 'Last Message',
      description: 'First 160 characters of the most recent message, for the inbox list',
      icon: 'IconMessageDots',
    },
    {
      universalIdentifier: CONV_UNREAD_COUNT_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'unreadCount',
      type: FieldType.NUMBER,
      label: 'Unread',
      icon: 'IconMailOpened',
      defaultValue: 0,
      universalSettings: { dataType: NumberDataType.INT },
    },
    {
      universalIdentifier: CONV_IS_UNREAD_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'isUnread',
      type: FieldType.BOOLEAN,
      label: 'Unread',
      icon: 'IconPointFilled',
      defaultValue: false,
    },

    /* ── Relations ─────────────────────────────────────────────────────── */
    {
      universalIdentifier: CONV_CONTACT_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'contact',
      type: FieldType.RELATION,
      label: 'Contact',
      icon: 'IconUser',
      relationTargetObjectMetadataUniversalIdentifier:
        STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
      relationTargetFieldMetadataUniversalIdentifier:
        PERSON_CONVERSATIONS_FIELD_UNIVERSAL_IDENTIFIER,
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'contactId',
      },
    },
    {
      universalIdentifier: CONV_ACCOUNT_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'account',
      type: FieldType.RELATION,
      label: 'Account',
      icon: 'IconBuilding',
      relationTargetObjectMetadataUniversalIdentifier:
        STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.company.universalIdentifier,
      relationTargetFieldMetadataUniversalIdentifier:
        COMPANY_CONVERSATIONS_FIELD_UNIVERSAL_IDENTIFIER,
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'accountId',
      },
    },
    {
      universalIdentifier: CONV_SERVICE_LOCATION_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'serviceLocation',
      type: FieldType.RELATION,
      label: 'Service Location',
      description: 'Set when a thread is about one specific property',
      icon: 'IconHome',
      relationTargetObjectMetadataUniversalIdentifier:
        SERVICE_LOCATION_OBJECT_UNIVERSAL_IDENTIFIER,
      relationTargetFieldMetadataUniversalIdentifier:
        SL_CONVERSATIONS_FIELD_UNIVERSAL_IDENTIFIER,
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'serviceLocationId',
      },
    },
    {
      universalIdentifier: CONV_MESSAGES_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'messages',
      type: FieldType.RELATION,
      label: 'Messages',
      icon: 'IconMessage',
      relationTargetObjectMetadataUniversalIdentifier:
        CHANNEL_MESSAGE_OBJECT_UNIVERSAL_IDENTIFIER,
      relationTargetFieldMetadataUniversalIdentifier:
        MSG_CONVERSATION_FIELD_UNIVERSAL_IDENTIFIER,
      universalSettings: { relationType: RelationType.ONE_TO_MANY },
    },
  ],
});
