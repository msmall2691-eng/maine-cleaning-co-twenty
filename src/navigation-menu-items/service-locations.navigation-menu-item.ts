import {
  defineNavigationMenuItem,
  NavigationMenuItemType,
} from 'twenty-sdk/define';

import {
  NAV_FOLDER_OPS_UNIVERSAL_IDENTIFIER,
  NAV_SERVICE_LOCATIONS_UNIVERSAL_IDENTIFIER,
  SERVICE_LOCATION_OBJECT_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

/** Every property we clean, with its access details. */
export default defineNavigationMenuItem({
  universalIdentifier: NAV_SERVICE_LOCATIONS_UNIVERSAL_IDENTIFIER,
  name: 'Properties',
  icon: 'IconHome',
  color: 'yellow',
  position: 7,
  type: NavigationMenuItemType.OBJECT,
  targetObjectUniversalIdentifier: SERVICE_LOCATION_OBJECT_UNIVERSAL_IDENTIFIER,
  folderUniversalIdentifier: NAV_FOLDER_OPS_UNIVERSAL_IDENTIFIER,
});
