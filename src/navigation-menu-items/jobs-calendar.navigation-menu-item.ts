import {
  defineNavigationMenuItem,
  NavigationMenuItemType,
} from 'twenty-sdk/define';

import {
  NAV_FOLDER_OPS_UNIVERSAL_IDENTIFIER,
  NAV_JOBS_CALENDAR_UNIVERSAL_IDENTIFIER,
  VIEW_JOBS_CALENDAR_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

/** Twenty's native calendar over the same Jobs. */
export default defineNavigationMenuItem({
  universalIdentifier: NAV_JOBS_CALENDAR_UNIVERSAL_IDENTIFIER,
  name: 'Job Calendar',
  icon: 'IconCalendarMonth',
  color: 'purple',
  position: 4,
  type: NavigationMenuItemType.VIEW,
  viewUniversalIdentifier: VIEW_JOBS_CALENDAR_UNIVERSAL_IDENTIFIER,
  folderUniversalIdentifier: NAV_FOLDER_OPS_UNIVERSAL_IDENTIFIER,
});
