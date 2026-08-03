import {
  defineNavigationMenuItem,
  NavigationMenuItemType,
} from 'twenty-sdk/define';

import {
  NAV_DISPATCH_BOARD_UNIVERSAL_IDENTIFIER,
  NAV_FOLDER_OPS_UNIVERSAL_IDENTIFIER,
  PL_DISPATCH_BOARD_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

/** The week board — the first thing the office opens in the morning. */
export default defineNavigationMenuItem({
  universalIdentifier: NAV_DISPATCH_BOARD_UNIVERSAL_IDENTIFIER,
  name: 'Dispatch',
  icon: 'IconCalendarWeek',
  color: 'blue',
  position: 1,
  type: NavigationMenuItemType.PAGE_LAYOUT,
  pageLayoutUniversalIdentifier: PL_DISPATCH_BOARD_UNIVERSAL_IDENTIFIER,
  folderUniversalIdentifier: NAV_FOLDER_OPS_UNIVERSAL_IDENTIFIER,
});
