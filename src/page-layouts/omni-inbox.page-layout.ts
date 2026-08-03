import { definePageLayout, PageLayoutTabLayoutMode } from 'twenty-sdk/define';

import {
  FC_OMNI_INBOX_UNIVERSAL_IDENTIFIER,
  PL_OMNI_INBOX_TAB_UNIVERSAL_IDENTIFIER,
  PL_OMNI_INBOX_UNIVERSAL_IDENTIFIER,
  PL_OMNI_INBOX_WIDGET_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

/** The Inbox page — one full-bleed widget, same reasoning as the Dispatch page. */
export default definePageLayout({
  universalIdentifier: PL_OMNI_INBOX_UNIVERSAL_IDENTIFIER,
  name: 'Inbox',
  type: 'STANDALONE_PAGE',
  tabs: [
    {
      universalIdentifier: PL_OMNI_INBOX_TAB_UNIVERSAL_IDENTIFIER,
      title: 'All Channels',
      position: 0,
      icon: 'IconInbox',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: PL_OMNI_INBOX_WIDGET_UNIVERSAL_IDENTIFIER,
          title: 'Omni-Channel Inbox',
          type: 'FRONT_COMPONENT',
          gridPosition: { row: 0, column: 0, rowSpan: 12, columnSpan: 12 },
          configuration: {
            configurationType: 'FRONT_COMPONENT',
            frontComponentUniversalIdentifier: FC_OMNI_INBOX_UNIVERSAL_IDENTIFIER,
          },
        },
      ],
    },
  ],
});
