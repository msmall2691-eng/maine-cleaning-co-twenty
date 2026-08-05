import { defineView, ViewCalendarLayout, ViewType } from 'twenty-sdk/define';

import {
  JOB_CLIENT_FIELD_UNIVERSAL_IDENTIFIER,
  JOB_CREW_FIELD_UNIVERSAL_IDENTIFIER,
  JOB_OBJECT_UNIVERSAL_IDENTIFIER,
  JOB_SCHEDULED_END_FIELD_UNIVERSAL_IDENTIFIER,
  JOB_SCHEDULED_START_FIELD_UNIVERSAL_IDENTIFIER,
  JOB_STATUS_FIELD_UNIVERSAL_IDENTIFIER,
  VF_JC_CLIENT_UNIVERSAL_IDENTIFIER,
  VF_JC_CREW_UNIVERSAL_IDENTIFIER,
  VF_JC_START_UNIVERSAL_IDENTIFIER,
  VF_JC_STATUS_UNIVERSAL_IDENTIFIER,
  VIEW_JOBS_CALENDAR_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

/**
 * Twenty's own calendar view of the same Jobs.
 *
 * The custom dispatch board is for *moving* work around; this is for looking at
 * it in a familiar month/week grid, and it keeps working even if the front
 * component is ever disabled.
 */
export default defineView({
  universalIdentifier: VIEW_JOBS_CALENDAR_UNIVERSAL_IDENTIFIER,
  name: 'Job Calendar',
  objectUniversalIdentifier: JOB_OBJECT_UNIVERSAL_IDENTIFIER,
  type: ViewType.CALENDAR,
  icon: 'IconCalendarMonth',
  position: 2,
  calendarLayout: ViewCalendarLayout.WEEK,
  calendarFieldMetadataUniversalIdentifier: JOB_SCHEDULED_START_FIELD_UNIVERSAL_IDENTIFIER,
  calendarEndFieldMetadataUniversalIdentifier: JOB_SCHEDULED_END_FIELD_UNIVERSAL_IDENTIFIER,
  fields: [
    {
      universalIdentifier: VF_JC_START_UNIVERSAL_IDENTIFIER,
      fieldMetadataUniversalIdentifier: JOB_SCHEDULED_START_FIELD_UNIVERSAL_IDENTIFIER,
      position: 0,
      isVisible: true,
      size: 180,
    },
    // Client is deliberately NOT a chip here: the card's title is already the
    // client's name, and Twenty adds a Service Location chip of its own. One
    // name, one address, no repeats.
    {
      universalIdentifier: VF_JC_CLIENT_UNIVERSAL_IDENTIFIER,
      fieldMetadataUniversalIdentifier: JOB_CLIENT_FIELD_UNIVERSAL_IDENTIFIER,
      position: 1,
      isVisible: false,
      size: 180,
    },
    {
      universalIdentifier: VF_JC_CREW_UNIVERSAL_IDENTIFIER,
      fieldMetadataUniversalIdentifier: JOB_CREW_FIELD_UNIVERSAL_IDENTIFIER,
      position: 2,
      isVisible: true,
      size: 160,
    },
    {
      universalIdentifier: VF_JC_STATUS_UNIVERSAL_IDENTIFIER,
      fieldMetadataUniversalIdentifier: JOB_STATUS_FIELD_UNIVERSAL_IDENTIFIER,
      position: 3,
      isVisible: true,
      size: 150,
    },
  ],
});
