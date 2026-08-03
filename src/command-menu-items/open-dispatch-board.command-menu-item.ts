import { defineCommandMenuItem } from 'twenty-sdk/define';

import {
  CMD_OPEN_DISPATCH_BOARD_UNIVERSAL_IDENTIFIER,
  FC_DISPATCH_BOARD_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

/**
 * The dispatch board as a Cmd+K action, opening in the side panel.
 *
 * Pinned, because "where is Tuesday's crew" is a question that gets asked
 * mid-task — usually while already looking at a client record — and walking
 * back out to the sidebar loses the thread.
 */
export default defineCommandMenuItem({
  universalIdentifier: CMD_OPEN_DISPATCH_BOARD_UNIVERSAL_IDENTIFIER,
  label: 'Open dispatch board',
  shortLabel: 'Dispatch',
  isPinned: true,
  availabilityType: 'GLOBAL',
  frontComponentUniversalIdentifier: FC_DISPATCH_BOARD_UNIVERSAL_IDENTIFIER,
});
