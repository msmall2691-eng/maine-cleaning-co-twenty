import {
  defineNavigationMenuItem,
  NavigationMenuItemType,
} from 'twenty-sdk/define';

import {
  NAV_CONVERSATIONS_UNIVERSAL_IDENTIFIER,
  NAV_FOLDER_OPS_UNIVERSAL_IDENTIFIER,
  VIEW_OPEN_CONVERSATIONS_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

/** The same threads as the inbox, as a filterable table. */
export default defineNavigationMenuItem({
  universalIdentifier: NAV_CONVERSATIONS_UNIVERSAL_IDENTIFIER,
  name: 'Needs Reply',
  icon: 'IconMessageExclamation',
  color: 'orange',
  position: 3,
  type: NavigationMenuItemType.VIEW,
  viewUniversalIdentifier: VIEW_OPEN_CONVERSATIONS_UNIVERSAL_IDENTIFIER,
  folderUniversalIdentifier: NAV_FOLDER_OPS_UNIVERSAL_IDENTIFIER,
});
