import {
  defineNavigationMenuItem,
  NavigationMenuItemType,
} from 'twenty-sdk/define';

import {
  CLEANER_OBJECT_UNIVERSAL_IDENTIFIER,
  NAV_CLEANERS_UNIVERSAL_IDENTIFIER,
  NAV_FOLDER_OPS_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

/** Individual cleaners, and which crew they are on. */
export default defineNavigationMenuItem({
  universalIdentifier: NAV_CLEANERS_UNIVERSAL_IDENTIFIER,
  name: 'Cleaners',
  icon: 'IconUser',
  color: 'gray',
  position: 9,
  type: NavigationMenuItemType.OBJECT,
  targetObjectUniversalIdentifier: CLEANER_OBJECT_UNIVERSAL_IDENTIFIER,
  folderUniversalIdentifier: NAV_FOLDER_OPS_UNIVERSAL_IDENTIFIER,
});
