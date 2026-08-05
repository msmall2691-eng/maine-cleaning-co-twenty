import { defineView, ViewFilterOperand, ViewSortDirection, ViewType } from 'twenty-sdk/define';

import {
  JOB_CLIENT_FIELD_UNIVERSAL_IDENTIFIER,
  JOB_CREW_FIELD_UNIVERSAL_IDENTIFIER,
  JOB_OBJECT_UNIVERSAL_IDENTIFIER,
  JOB_PRICE_FIELD_UNIVERSAL_IDENTIFIER,
  JOB_SCHEDULED_START_FIELD_UNIVERSAL_IDENTIFIER,
  JOB_SERVICE_LOCATION_FIELD_UNIVERSAL_IDENTIFIER,
  JOB_STATUS_FIELD_UNIVERSAL_IDENTIFIER,
  VF_JTW_CLIENT_UNIVERSAL_IDENTIFIER,
  VF_JTW_CREW_UNIVERSAL_IDENTIFIER,
  VF_JTW_LOCATION_UNIVERSAL_IDENTIFIER,
  VF_JTW_PRICE_UNIVERSAL_IDENTIFIER,
  VF_JTW_START_UNIVERSAL_IDENTIFIER,
  VF_JTW_STATUS_UNIVERSAL_IDENTIFIER,
  VIEW_JOBS_THIS_WEEK_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

/** Everything still to come, soonest first — the default "what's next" list. */
export default defineView({
  universalIdentifier: VIEW_JOBS_THIS_WEEK_UNIVERSAL_IDENTIFIER,
  name: 'Upcoming Jobs',
  objectUniversalIdentifier: JOB_OBJECT_UNIVERSAL_IDENTIFIER,
  type: ViewType.TABLE,
  icon: 'IconCalendarUp',
  position: 1,
  filters: [
    {
      universalIdentifier: '3f26b1d0-8c4a-4c33-9a2e-5b3f0d1a7c11',
      fieldMetadataUniversalIdentifier: JOB_SCHEDULED_START_FIELD_UNIVERSAL_IDENTIFIER,
      operand: ViewFilterOperand.IS_IN_FUTURE,
      value: '',
    },
  ],
  sorts: [
    {
      universalIdentifier: 'a4d7f2e1-6b93-4c58-8e07-2f1b5c9d3a44',
      fieldMetadataUniversalIdentifier: JOB_SCHEDULED_START_FIELD_UNIVERSAL_IDENTIFIER,
      direction: ViewSortDirection.ASC,
    },
  ],
  fields: [
    {
      universalIdentifier: VF_JTW_START_UNIVERSAL_IDENTIFIER,
      fieldMetadataUniversalIdentifier: JOB_SCHEDULED_START_FIELD_UNIVERSAL_IDENTIFIER,
      position: 0,
      isVisible: true,
      size: 180,
    },
    // Client before property. Whoever is looking at this list is usually about
    // to ring someone, and the address is the second question.
    {
      universalIdentifier: VF_JTW_CLIENT_UNIVERSAL_IDENTIFIER,
      fieldMetadataUniversalIdentifier: JOB_CLIENT_FIELD_UNIVERSAL_IDENTIFIER,
      position: 1,
      isVisible: true,
      size: 180,
    },
    {
      universalIdentifier: VF_JTW_LOCATION_UNIVERSAL_IDENTIFIER,
      fieldMetadataUniversalIdentifier: JOB_SERVICE_LOCATION_FIELD_UNIVERSAL_IDENTIFIER,
      position: 2,
      isVisible: true,
      size: 220,
    },
    {
      universalIdentifier: VF_JTW_CREW_UNIVERSAL_IDENTIFIER,
      fieldMetadataUniversalIdentifier: JOB_CREW_FIELD_UNIVERSAL_IDENTIFIER,
      position: 3,
      isVisible: true,
      size: 160,
    },
    {
      universalIdentifier: VF_JTW_STATUS_UNIVERSAL_IDENTIFIER,
      fieldMetadataUniversalIdentifier: JOB_STATUS_FIELD_UNIVERSAL_IDENTIFIER,
      position: 4,
      isVisible: true,
      size: 150,
    },
    {
      universalIdentifier: VF_JTW_PRICE_UNIVERSAL_IDENTIFIER,
      fieldMetadataUniversalIdentifier: JOB_PRICE_FIELD_UNIVERSAL_IDENTIFIER,
      position: 5,
      isVisible: true,
      size: 120,
    },
  ],
});
