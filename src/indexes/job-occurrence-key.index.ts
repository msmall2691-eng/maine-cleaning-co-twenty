import { defineIndex } from 'twenty-sdk/define';

import {
  IDX_JOB_OCCURRENCE_KEY_FIELD_UNIVERSAL_IDENTIFIER,
  IDX_JOB_OCCURRENCE_KEY_UNIVERSAL_IDENTIFIER,
  JOB_OBJECT_UNIVERSAL_IDENTIFIER,
  JOB_OCCURRENCE_KEY_FIELD_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

/**
 * One visit per plan per date — enforced by the database, not by hope.
 *
 * The nightly scheduler already checks for existing occurrence keys before it
 * writes, but that check is a read followed by a write with no lock in between.
 * Two overlapping runs, or a run racing a manual "generate now", can both read
 * "not present" and both insert. A unique index is the only thing that actually
 * makes that impossible.
 *
 * It also makes the lookup the scheduler does on every plan an index scan
 * rather than a sequential one, which is the difference between the nightly run
 * staying quick and getting slower every month.
 *
 * Null keys are exempt — Postgres treats NULLs as distinct — so hand-created
 * one-off jobs, which have no occurrence key at all, are unaffected.
 */
export default defineIndex({
  universalIdentifier: IDX_JOB_OCCURRENCE_KEY_UNIVERSAL_IDENTIFIER,
  objectUniversalIdentifier: JOB_OBJECT_UNIVERSAL_IDENTIFIER,
  indexType: 'BTREE',
  isUnique: true,
  fields: [
    {
      universalIdentifier: IDX_JOB_OCCURRENCE_KEY_FIELD_UNIVERSAL_IDENTIFIER,
      fieldUniversalIdentifier: JOB_OCCURRENCE_KEY_FIELD_UNIVERSAL_IDENTIFIER,
    },
  ],
});
