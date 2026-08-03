import { defineCommandMenuItem } from 'twenty-sdk/define';

import {
  CMD_OPEN_INBOX_UNIVERSAL_IDENTIFIER,
  FC_OMNI_INBOX_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

/** The omni-channel inbox in the side panel, from anywhere in the CRM. */
export default defineCommandMenuItem({
  universalIdentifier: CMD_OPEN_INBOX_UNIVERSAL_IDENTIFIER,
  label: 'Open inbox',
  shortLabel: 'Inbox',
  isPinned: true,
  availabilityType: 'GLOBAL',
  frontComponentUniversalIdentifier: FC_OMNI_INBOX_UNIVERSAL_IDENTIFIER,
});
