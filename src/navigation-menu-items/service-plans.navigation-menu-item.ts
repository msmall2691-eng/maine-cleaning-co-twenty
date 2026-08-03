import {
  defineNavigationMenuItem,
  NavigationMenuItemType,
} from 'twenty-sdk/define';

import {
  NAV_FOLDER_OPS_UNIVERSAL_IDENTIFIER,
  NAV_SERVICE_PLANS_UNIVERSAL_IDENTIFIER,
  SERVICE_PLAN_OBJECT_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

/** The recurring agreements that fill the calendar. */
export default defineNavigationMenuItem({
  universalIdentifier: NAV_SERVICE_PLANS_UNIVERSAL_IDENTIFIER,
  name: 'Service Plans',
  icon: 'IconRepeat',
  color: 'green',
  position: 6,
  type: NavigationMenuItemType.OBJECT,
  targetObjectUniversalIdentifier: SERVICE_PLAN_OBJECT_UNIVERSAL_IDENTIFIER,
  folderUniversalIdentifier: NAV_FOLDER_OPS_UNIVERSAL_IDENTIFIER,
});
