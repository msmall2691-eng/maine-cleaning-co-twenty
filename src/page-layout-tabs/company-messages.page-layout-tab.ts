import {
  definePageLayoutTab,
  PageLayoutTabLayoutMode,
  STANDARD_PAGE_LAYOUT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import {
  FC_RECORD_CONVERSATIONS_UNIVERSAL_IDENTIFIER,
  PL_COMPANY_MESSAGES_TAB_UNIVERSAL_IDENTIFIER,
  PL_COMPANY_MESSAGES_WIDGET_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

/** The same Messages tab on commercial accounts. */
export default definePageLayoutTab({
  universalIdentifier: PL_COMPANY_MESSAGES_TAB_UNIVERSAL_IDENTIFIER,
  pageLayoutUniversalIdentifier:
    STANDARD_PAGE_LAYOUT_UNIVERSAL_IDENTIFIERS.companyRecordPage.universalIdentifier,
  title: 'Messages',
  position: 1000,
  icon: 'IconMessages',
  layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
  widgets: [
    {
      universalIdentifier: PL_COMPANY_MESSAGES_WIDGET_UNIVERSAL_IDENTIFIER,
      title: 'Messages',
      type: 'FRONT_COMPONENT',
      gridPosition: { row: 0, column: 0, rowSpan: 8, columnSpan: 12 },
      configuration: {
        configurationType: 'FRONT_COMPONENT',
        frontComponentUniversalIdentifier: FC_RECORD_CONVERSATIONS_UNIVERSAL_IDENTIFIER,
      },
    },
  ],
});
