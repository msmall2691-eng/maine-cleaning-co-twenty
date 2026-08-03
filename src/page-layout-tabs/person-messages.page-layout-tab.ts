import {
  definePageLayoutTab,
  PageLayoutTabLayoutMode,
  STANDARD_PAGE_LAYOUT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import {
  FC_RECORD_CONVERSATIONS_UNIVERSAL_IDENTIFIER,
  PL_PERSON_MESSAGES_TAB_UNIVERSAL_IDENTIFIER,
  PL_PERSON_MESSAGES_WIDGET_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

/**
 * A "Messages" tab on every Person record.
 *
 * Position 1000 puts it after Twenty's built-in tabs — Emails and Calendar stay
 * where people expect them, and the cross-channel history sits alongside rather
 * than displacing them.
 */
export default definePageLayoutTab({
  universalIdentifier: PL_PERSON_MESSAGES_TAB_UNIVERSAL_IDENTIFIER,
  pageLayoutUniversalIdentifier:
    STANDARD_PAGE_LAYOUT_UNIVERSAL_IDENTIFIERS.personRecordPage.universalIdentifier,
  title: 'Messages',
  position: 1000,
  icon: 'IconMessages',
  layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
  widgets: [
    {
      universalIdentifier: PL_PERSON_MESSAGES_WIDGET_UNIVERSAL_IDENTIFIER,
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
