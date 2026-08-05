import {
  defineField,
  FieldType,
  RelationType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import {
  JOB_CLIENT_FIELD_UNIVERSAL_IDENTIFIER,
  JOB_OBJECT_UNIVERSAL_IDENTIFIER,
  PERSON_JOBS_FIELD_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

/**
 * The ONE_TO_MANY side of Job.client — every visit this client has ever had.
 *
 * Deliberately distinct from walking Properties → Jobs. A client can move house
 * or own two, and "when did we last clean for Anna" should not depend on which
 * address she was at. It also gives the client record a service history without
 * a second click.
 */
export default defineField({
  universalIdentifier: PERSON_JOBS_FIELD_UNIVERSAL_IDENTIFIER,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
  name: 'cleaningJobs',
  type: FieldType.RELATION,
  label: 'Cleaning History',
  description: 'Every visit booked for this client',
  icon: 'IconCalendarEvent',
  relationTargetObjectMetadataUniversalIdentifier: JOB_OBJECT_UNIVERSAL_IDENTIFIER,
  relationTargetFieldMetadataUniversalIdentifier: JOB_CLIENT_FIELD_UNIVERSAL_IDENTIFIER,
  universalSettings: { relationType: RelationType.ONE_TO_MANY },
});
