import {
  defineObject,
  FieldType,
  OnDeleteAction,
  RelationType,
} from 'twenty-sdk/define';

import { DeliveryStatus, MessageChannel, MessageDirection } from 'src/constants/domain';
import {
  CHANNEL_MESSAGE_OBJECT_UNIVERSAL_IDENTIFIER,
  CONV_MESSAGES_FIELD_UNIVERSAL_IDENTIFIER,
  CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  MSG_BODY_FIELD_UNIVERSAL_IDENTIFIER,
  MSG_CHANNEL_FIELD_UNIVERSAL_IDENTIFIER,
  MSG_CONVERSATION_FIELD_UNIVERSAL_IDENTIFIER,
  MSG_DELIVERY_STATUS_FIELD_UNIVERSAL_IDENTIFIER,
  MSG_DIRECTION_FIELD_UNIVERSAL_IDENTIFIER,
  MSG_ERROR_FIELD_UNIVERSAL_IDENTIFIER,
  MSG_EXTERNAL_ID_FIELD_UNIVERSAL_IDENTIFIER,
  MSG_MEDIA_URLS_FIELD_UNIVERSAL_IDENTIFIER,
  MSG_RECIPIENT_HANDLE_FIELD_UNIVERSAL_IDENTIFIER,
  MSG_SENDER_HANDLE_FIELD_UNIVERSAL_IDENTIFIER,
  MSG_SENT_AT_FIELD_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

/**
 * A single message inside a Conversation, in or out, on any channel.
 *
 * `externalMessageId` is what makes webhook delivery safe to retry: every
 * provider redelivers on timeout, and every inbound handler checks for an
 * existing message with the same provider id before writing a new one.
 */
export default defineObject({
  universalIdentifier: CHANNEL_MESSAGE_OBJECT_UNIVERSAL_IDENTIFIER,
  nameSingular: 'channelMessage',
  namePlural: 'channelMessages',
  labelSingular: 'Message',
  labelPlural: 'Messages',
  description: 'A single inbound or outbound message on any channel',
  icon: 'IconMessage',
  fields: [
    {
      universalIdentifier: MSG_DIRECTION_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'direction',
      type: FieldType.SELECT,
      label: 'Direction',
      icon: 'IconArrowsExchange',
      defaultValue: `'${MessageDirection.INBOUND}'`,
      options: [
        { value: MessageDirection.INBOUND, label: 'Received', position: 0, color: 'blue' },
        { value: MessageDirection.OUTBOUND, label: 'Sent', position: 1, color: 'green' },
      ],
    },
    {
      universalIdentifier: MSG_CHANNEL_FIELD_UNIVERSAL_IDENTIFIER,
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
      universalIdentifier: MSG_BODY_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'body',
      type: FieldType.TEXT,
      label: 'Message',
      icon: 'IconMessageDots',
    },
    {
      universalIdentifier: MSG_SENDER_HANDLE_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'senderHandle',
      type: FieldType.TEXT,
      label: 'From',
      icon: 'IconUserUp',
    },
    {
      universalIdentifier: MSG_RECIPIENT_HANDLE_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'recipientHandle',
      type: FieldType.TEXT,
      label: 'To',
      icon: 'IconUserDown',
    },
    {
      universalIdentifier: MSG_EXTERNAL_ID_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'externalMessageId',
      type: FieldType.TEXT,
      label: 'Provider Message ID',
      description: 'Twilio SID / Meta message id. Used to make webhook retries idempotent.',
      icon: 'IconFingerprint',
    },
    {
      universalIdentifier: MSG_SENT_AT_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'sentAt',
      type: FieldType.DATE_TIME,
      label: 'Sent At',
      icon: 'IconClock',
    },
    {
      universalIdentifier: MSG_DELIVERY_STATUS_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'deliveryStatus',
      type: FieldType.SELECT,
      label: 'Delivery',
      icon: 'IconSend',
      defaultValue: `'${DeliveryStatus.DELIVERED}'`,
      options: [
        { value: DeliveryStatus.PENDING, label: 'Pending', position: 0, color: 'gray' },
        { value: DeliveryStatus.SENT, label: 'Sent', position: 1, color: 'blue' },
        { value: DeliveryStatus.DELIVERED, label: 'Delivered', position: 2, color: 'green' },
        { value: DeliveryStatus.READ, label: 'Read', position: 3, color: 'turquoise' },
        { value: DeliveryStatus.FAILED, label: 'Failed', position: 4, color: 'red' },
        { value: DeliveryStatus.UNDELIVERED, label: 'Undelivered', position: 5, color: 'orange' },
      ],
    },
    {
      universalIdentifier: MSG_ERROR_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'errorMessage',
      type: FieldType.TEXT,
      label: 'Error',
      icon: 'IconAlertTriangle',
    },
    {
      universalIdentifier: MSG_MEDIA_URLS_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'mediaUrls',
      type: FieldType.ARRAY,
      label: 'Attachments',
      description: 'Photo / file URLs from MMS or a social DM',
      icon: 'IconPaperclip',
    },

    /* ── Relations ─────────────────────────────────────────────────────── */
    {
      universalIdentifier: MSG_CONVERSATION_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'conversation',
      type: FieldType.RELATION,
      label: 'Conversation',
      icon: 'IconMessages',
      relationTargetObjectMetadataUniversalIdentifier: CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
      relationTargetFieldMetadataUniversalIdentifier: CONV_MESSAGES_FIELD_UNIVERSAL_IDENTIFIER,
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.CASCADE,
        joinColumnName: 'conversationId',
      },
    },
  ],
});
