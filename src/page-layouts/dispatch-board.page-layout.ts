import { definePageLayout, PageLayoutTabLayoutMode } from 'twenty-sdk/define';

import {
  FC_DISPATCH_BOARD_UNIVERSAL_IDENTIFIER,
  PL_DISPATCH_BOARD_TAB_UNIVERSAL_IDENTIFIER,
  PL_DISPATCH_BOARD_UNIVERSAL_IDENTIFIER,
  PL_DISPATCH_BOARD_WIDGET_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

/**
 * The Dispatch page — a standalone page, not a record page, because the week is
 * the unit of work here rather than any single job.
 *
 * `VERTICAL_LIST` with exactly one widget renders it full-bleed, so the board
 * gets the whole page instead of sitting in a card on a grid.
 */
export default definePageLayout({
  universalIdentifier: PL_DISPATCH_BOARD_UNIVERSAL_IDENTIFIER,
  name: 'Dispatch',
  type: 'STANDALONE_PAGE',
  tabs: [
    {
      universalIdentifier: PL_DISPATCH_BOARD_TAB_UNIVERSAL_IDENTIFIER,
      title: 'This Week',
      position: 0,
      icon: 'IconCalendarWeek',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: PL_DISPATCH_BOARD_WIDGET_UNIVERSAL_IDENTIFIER,
          title: 'Dispatch Board',
          type: 'FRONT_COMPONENT',
          gridPosition: { row: 0, column: 0, rowSpan: 12, columnSpan: 12 },
          configuration: {
            configurationType: 'FRONT_COMPONENT',
            frontComponentUniversalIdentifier: FC_DISPATCH_BOARD_UNIVERSAL_IDENTIFIER,
          },
        },
      ],
    },
  ],
});
