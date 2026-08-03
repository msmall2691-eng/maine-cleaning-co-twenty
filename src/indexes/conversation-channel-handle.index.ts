import { defineIndex } from 'twenty-sdk/define';

import {
  CONV_CHANNEL_FIELD_UNIVERSAL_IDENTIFIER,
  CONV_CONTACT_HANDLE_FIELD_UNIVERSAL_IDENTIFIER,
  CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  IDX_CONV_CHANNEL_FIELD_UNIVERSAL_IDENTIFIER,
  IDX_CONV_HANDLE_FIELD_UNIVERSAL_IDENTIFIER,
  IDX_CONV_CHANNEL_HANDLE_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

/**
 * Backs the (channel, contactHandle) lookup every inbound message performs.
 *
 * Deliberately **not** unique, unlike the two idempotency indexes next to it.
 *
 * Uniqueness here was tempting — two threads for one number means a STOP
 * recorded on one says nothing about the other. But the SDK cannot express a
 * partial index, so a unique constraint would also be held by soft-deleted
 * rows: delete a conversation in the UI, and the next text from that number
 * fails to insert, the webhook 500s, and Twilio retries forever while the
 * message is lost. Trading a silently-broken inbox for a data-integrity nicety
 * is a bad deal.
 *
 * The consent problem it would have solved is handled properly instead, at the
 * point that matters: `send-message` resolves opt-out by phone number rather
 * than by whichever contact happens to be linked to the thread.
 */
export default defineIndex({
  universalIdentifier: IDX_CONV_CHANNEL_HANDLE_UNIVERSAL_IDENTIFIER,
  objectUniversalIdentifier: CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  indexType: 'BTREE',
  isUnique: false,
  fields: [
    {
      universalIdentifier: IDX_CONV_CHANNEL_FIELD_UNIVERSAL_IDENTIFIER,
      fieldUniversalIdentifier: CONV_CHANNEL_FIELD_UNIVERSAL_IDENTIFIER,
    },
    {
      universalIdentifier: IDX_CONV_HANDLE_FIELD_UNIVERSAL_IDENTIFIER,
      fieldUniversalIdentifier: CONV_CONTACT_HANDLE_FIELD_UNIVERSAL_IDENTIFIER,
    },
  ],
});
