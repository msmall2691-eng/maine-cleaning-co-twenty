import { defineIndex } from 'twenty-sdk/define';

import {
  CHANNEL_MESSAGE_OBJECT_UNIVERSAL_IDENTIFIER,
  IDX_MSG_EXTERNAL_ID_FIELD_UNIVERSAL_IDENTIFIER,
  IDX_MSG_EXTERNAL_ID_UNIVERSAL_IDENTIFIER,
  MSG_EXTERNAL_ID_FIELD_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

/**
 * One row per provider message id.
 *
 * Every messaging provider redelivers on timeout, and Twilio's webhook budget
 * is 15 seconds — so redelivery is a normal Tuesday, not an edge case. The
 * inbound handlers check for an existing message before writing, but two
 * concurrent deliveries of the same text can both pass that check.
 *
 * This index is what makes the second insert fail instead of producing a
 * duplicate message in the client's thread.
 *
 * NULLs are distinct in Postgres, so messages with no provider id — a failed
 * send that never got a SID, say — are unaffected.
 */
export default defineIndex({
  universalIdentifier: IDX_MSG_EXTERNAL_ID_UNIVERSAL_IDENTIFIER,
  objectUniversalIdentifier: CHANNEL_MESSAGE_OBJECT_UNIVERSAL_IDENTIFIER,
  indexType: 'BTREE',
  isUnique: true,
  fields: [
    {
      universalIdentifier: IDX_MSG_EXTERNAL_ID_FIELD_UNIVERSAL_IDENTIFIER,
      fieldUniversalIdentifier: MSG_EXTERNAL_ID_FIELD_UNIVERSAL_IDENTIFIER,
    },
  ],
});
