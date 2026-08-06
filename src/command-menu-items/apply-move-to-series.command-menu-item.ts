import { defineCommandMenuItem } from 'twenty-sdk/define';

import {
  CMD_APPLY_MOVE_TO_SERIES_UNIVERSAL_IDENTIFIER,
  FC_APPLY_MOVE_TO_SERIES_UNIVERSAL_IDENTIFIER,
  JOB_OBJECT_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

/**
 * The "and all future visits" half of a move, offered after the fact.
 *
 * The dispatch board asks before it moves anything, because it owns that form.
 * Twenty's own calendar cannot: dragging a card is a plain field edit with
 * nowhere to put the question. Rather than leave the calendar as a second-class
 * way to work — or take it away — the same choice lives on the visit itself.
 * Drag it wherever, then run this if it turns out to be their new regular day.
 *
 * Deliberately not pinned: this is a considered action on one record, not
 * something anyone should hit by muscle memory from the command bar.
 */
export default defineCommandMenuItem({
  universalIdentifier: CMD_APPLY_MOVE_TO_SERIES_UNIVERSAL_IDENTIFIER,
  label: 'Apply this date to all future visits',
  shortLabel: 'Apply to series',
  isPinned: false,
  availabilityType: 'RECORD_SELECTION',
  availabilityObjectUniversalIdentifier: JOB_OBJECT_UNIVERSAL_IDENTIFIER,
  frontComponentUniversalIdentifier: FC_APPLY_MOVE_TO_SERIES_UNIVERSAL_IDENTIFIER,
});
