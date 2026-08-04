import {
  defineObject,
  FieldType,
  NumberDataType,
  RelationType,
} from 'twenty-sdk/define';

import {
  CLEANER_CREW_FIELD_UNIVERSAL_IDENTIFIER,
  CLEANER_OBJECT_UNIVERSAL_IDENTIFIER,
  CREW_CAPACITY_FIELD_UNIVERSAL_IDENTIFIER,
  CREW_CLEANERS_FIELD_UNIVERSAL_IDENTIFIER,
  CREW_COLOR_FIELD_UNIVERSAL_IDENTIFIER,
  CREW_HOME_BASE_FIELD_UNIVERSAL_IDENTIFIER,
  CREW_IS_ACTIVE_FIELD_UNIVERSAL_IDENTIFIER,
  CREW_JOBS_FIELD_UNIVERSAL_IDENTIFIER,
  CREW_OBJECT_UNIVERSAL_IDENTIFIER,
  CREW_PHONE_FIELD_UNIVERSAL_IDENTIFIER,
  CREW_SERVICE_PLANS_FIELD_UNIVERSAL_IDENTIFIER,
  JOB_CREW_FIELD_UNIVERSAL_IDENTIFIER,
  JOB_OBJECT_UNIVERSAL_IDENTIFIER,
  SERVICE_PLAN_OBJECT_UNIVERSAL_IDENTIFIER,
  SP_CREW_FIELD_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

/**
 * A team that gets dispatched together. The dispatch board draws one column
 * per active crew, and `capacityPerDay` is what the board compares against to
 * flag an over-booked day.
 */
export default defineObject({
  universalIdentifier: CREW_OBJECT_UNIVERSAL_IDENTIFIER,
  nameSingular: 'crew',
  namePlural: 'crews',
  labelSingular: 'Crew',
  labelPlural: 'Crews',
  description: 'A cleaning team that gets dispatched together',
  icon: 'IconUsersGroup',
  fields: [
    {
      universalIdentifier: CREW_COLOR_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'colorHex',
      type: FieldType.TEXT,
      label: 'Colour',
      description: 'Hex colour used for this crew on the dispatch board, e.g. #2E7D6B',
      icon: 'IconPalette',
      defaultValue: "'#4C7DE0'",
    },
    {
      universalIdentifier: CREW_CAPACITY_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'capacityPerDay',
      type: FieldType.NUMBER,
      label: 'Jobs per Day',
      description: 'How many visits this crew can realistically take in a day',
      icon: 'IconGauge',
      defaultValue: 3,
      universalSettings: { dataType: NumberDataType.INT },
    },
    {
      universalIdentifier: CREW_HOME_BASE_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'homeBase',
      type: FieldType.TEXT,
      label: 'Home Base',
      description: 'Where the crew starts the day — used to keep routes sane',
      icon: 'IconMapPin',
    },
    {
      universalIdentifier: CREW_PHONE_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'phone',
      type: FieldType.PHONES,
      label: 'Crew Phone',
      icon: 'IconPhone',
    },
    {
      universalIdentifier: CREW_IS_ACTIVE_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'isActive',
      type: FieldType.BOOLEAN,
      label: 'Active',
      description: 'Inactive crews stop appearing on the dispatch board',
      icon: 'IconCircleCheck',
      defaultValue: true,
    },

    /* ── Relations ─────────────────────────────────────────────────────── */
    {
      universalIdentifier: CREW_CLEANERS_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'cleaners',
      type: FieldType.RELATION,
      label: 'Cleaners',
      icon: 'IconUser',
      relationTargetObjectMetadataUniversalIdentifier: CLEANER_OBJECT_UNIVERSAL_IDENTIFIER,
      relationTargetFieldMetadataUniversalIdentifier: CLEANER_CREW_FIELD_UNIVERSAL_IDENTIFIER,
      universalSettings: { relationType: RelationType.ONE_TO_MANY },
    },
    {
      universalIdentifier: CREW_JOBS_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'cleaningJobs',
      type: FieldType.RELATION,
      label: 'Jobs',
      icon: 'IconCalendarEvent',
      relationTargetObjectMetadataUniversalIdentifier: JOB_OBJECT_UNIVERSAL_IDENTIFIER,
      relationTargetFieldMetadataUniversalIdentifier: JOB_CREW_FIELD_UNIVERSAL_IDENTIFIER,
      universalSettings: { relationType: RelationType.ONE_TO_MANY },
    },
    {
      universalIdentifier: CREW_SERVICE_PLANS_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'servicePlans',
      type: FieldType.RELATION,
      label: 'Service Plans',
      icon: 'IconRepeat',
      relationTargetObjectMetadataUniversalIdentifier: SERVICE_PLAN_OBJECT_UNIVERSAL_IDENTIFIER,
      relationTargetFieldMetadataUniversalIdentifier: SP_CREW_FIELD_UNIVERSAL_IDENTIFIER,
      universalSettings: { relationType: RelationType.ONE_TO_MANY },
    },
  ],
});
