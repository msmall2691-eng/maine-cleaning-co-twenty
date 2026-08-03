import {
  defineNavigationMenuItem,
  NavigationMenuItemType,
} from 'twenty-sdk/define';

import {
  NAV_FOLDER_OPS_UNIVERSAL_IDENTIFIER,
  NAV_OMNI_INBOX_UNIVERSAL_IDENTIFIER,
  PL_OMNI_INBOX_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

/** Texts, DMs and website enquiries in one list. */
export default defineNavigationMenuItem({
  universalIdentifier: NAV_OMNI_INBOX_UNIVERSAL_IDENTIFIER,
  name: 'Inbox',
  icon: 'IconInbox',
  color: 'green',
  position: 2,
  type: NavigationMenuItemType.PAGE_LAYOUT,
  pageLayoutUniversalIdentifier: PL_OMNI_INBOX_UNIVERSAL_IDENTIFIER,
  folderUniversalIdentifier: NAV_FOLDER_OPS_UNIVERSAL_IDENTIFIER,
});
