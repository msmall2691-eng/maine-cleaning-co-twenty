import {
  defineNavigationMenuItem,
  NavigationMenuItemType,
} from 'twenty-sdk/define';

import {
  JOB_OBJECT_UNIVERSAL_IDENTIFIER,
  NAV_FOLDER_OPS_UNIVERSAL_IDENTIFIER,
  NAV_JOBS_THIS_WEEK_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

/** Every job, past and future. */
export default defineNavigationMenuItem({
  universalIdentifier: NAV_JOBS_THIS_WEEK_UNIVERSAL_IDENTIFIER,
  name: 'Jobs',
  icon: 'IconCalendarEvent',
  color: 'blue',
  position: 5,
  type: NavigationMenuItemType.OBJECT,
  targetObjectUniversalIdentifier: JOB_OBJECT_UNIVERSAL_IDENTIFIER,
  folderUniversalIdentifier: NAV_FOLDER_OPS_UNIVERSAL_IDENTIFIER,
});
