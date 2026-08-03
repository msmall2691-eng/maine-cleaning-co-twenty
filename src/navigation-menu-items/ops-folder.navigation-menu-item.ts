import {
  defineNavigationMenuItem,
  NavigationMenuItemType,
} from 'twenty-sdk/define';

import {
  NAV_FOLDER_OPS_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

/** The whole app lives under one sidebar folder so it never crowds out Twenty's own Companies / People / Opportunities. */
export default defineNavigationMenuItem({
  universalIdentifier: NAV_FOLDER_OPS_UNIVERSAL_IDENTIFIER,
  name: 'Cleaning Ops',
  icon: 'IconSpray',
  color: 'turquoise',
  position: 0,
  type: NavigationMenuItemType.FOLDER,
});
