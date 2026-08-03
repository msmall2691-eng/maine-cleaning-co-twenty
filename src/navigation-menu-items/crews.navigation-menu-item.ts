import {
  defineNavigationMenuItem,
  NavigationMenuItemType,
} from 'twenty-sdk/define';

import {
  CREW_OBJECT_UNIVERSAL_IDENTIFIER,
  NAV_CREWS_UNIVERSAL_IDENTIFIER,
  NAV_FOLDER_OPS_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

/** The teams that get dispatched. */
export default defineNavigationMenuItem({
  universalIdentifier: NAV_CREWS_UNIVERSAL_IDENTIFIER,
  name: 'Crews',
  icon: 'IconUsersGroup',
  color: 'purple',
  position: 8,
  type: NavigationMenuItemType.OBJECT,
  targetObjectUniversalIdentifier: CREW_OBJECT_UNIVERSAL_IDENTIFIER,
  folderUniversalIdentifier: NAV_FOLDER_OPS_UNIVERSAL_IDENTIFIER,
});
