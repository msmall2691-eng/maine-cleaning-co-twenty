import { defineView, ViewType } from 'twenty-sdk/define';

import {
  JOB_CLIENT_FIELD_UNIVERSAL_IDENTIFIER,
  JOB_CREW_FIELD_UNIVERSAL_IDENTIFIER,
  JOB_OBJECT_UNIVERSAL_IDENTIFIER,
  JOB_SCHEDULED_START_FIELD_UNIVERSAL_IDENTIFIER,
  JOB_SERVICE_LOCATION_FIELD_UNIVERSAL_IDENTIFIER,
  JOB_STATUS_FIELD_UNIVERSAL_IDENTIFIER,
  VF_JBS_CLIENT_UNIVERSAL_IDENTIFIER,
  VF_JBS_CREW_UNIVERSAL_IDENTIFIER,
  VF_JBS_LOCATION_UNIVERSAL_IDENTIFIER,
  VF_JBS_START_UNIVERSAL_IDENTIFIER,
  VF_JBS_STATUS_UNIVERSAL_IDENTIFIER,
  VIEW_JOBS_BY_STATUS_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

/**
 * Jobs as a kanban board by status.
 *
 * The column that earns this view its place is **Needs Reschedule** — a visit
 * with nowhere to go is the one thing in this business that quietly rots, and a
 * board makes the pile impossible to ignore.
 */
export default defineView({
  universalIdentifier: VIEW_JOBS_BY_STATUS_UNIVERSAL_IDENTIFIER,
  name: 'Jobs by Status',
  objectUniversalIdentifier: JOB_OBJECT_UNIVERSAL_IDENTIFIER,
  type: ViewType.KANBAN,
  icon: 'IconLayoutKanban',
  position: 3,
  mainGroupByFieldMetadataUniversalIdentifier: JOB_STATUS_FIELD_UNIVERSAL_IDENTIFIER,
  fields: [
    {
      universalIdentifier: VF_JBS_START_UNIVERSAL_IDENTIFIER,
      fieldMetadataUniversalIdentifier: JOB_SCHEDULED_START_FIELD_UNIVERSAL_IDENTIFIER,
      position: 0,
      isVisible: true,
      size: 180,
    },
    {
      universalIdentifier: VF_JBS_CLIENT_UNIVERSAL_IDENTIFIER,
      fieldMetadataUniversalIdentifier: JOB_CLIENT_FIELD_UNIVERSAL_IDENTIFIER,
      position: 1,
      isVisible: true,
      size: 180,
    },
    {
      universalIdentifier: VF_JBS_LOCATION_UNIVERSAL_IDENTIFIER,
      fieldMetadataUniversalIdentifier: JOB_SERVICE_LOCATION_FIELD_UNIVERSAL_IDENTIFIER,
      position: 2,
      isVisible: true,
      size: 200,
    },
    {
      universalIdentifier: VF_JBS_CREW_UNIVERSAL_IDENTIFIER,
      fieldMetadataUniversalIdentifier: JOB_CREW_FIELD_UNIVERSAL_IDENTIFIER,
      position: 3,
      isVisible: true,
      size: 160,
    },
    {
      universalIdentifier: VF_JBS_STATUS_UNIVERSAL_IDENTIFIER,
      fieldMetadataUniversalIdentifier: JOB_STATUS_FIELD_UNIVERSAL_IDENTIFIER,
      position: 4,
      isVisible: true,
      size: 150,
    },
  ],
});
