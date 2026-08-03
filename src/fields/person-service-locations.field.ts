import {
  defineField,
  FieldType,
  RelationType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import {
  PERSON_SERVICE_LOCATIONS_FIELD_UNIVERSAL_IDENTIFIER,
  SERVICE_LOCATION_OBJECT_UNIVERSAL_IDENTIFIER,
  SL_CLIENT_FIELD_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

/** The ONE_TO_MANY side of ServiceLocation.client — lets a client own several properties. */
export default defineField({
  universalIdentifier: PERSON_SERVICE_LOCATIONS_FIELD_UNIVERSAL_IDENTIFIER,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
  name: 'serviceLocations',
  type: FieldType.RELATION,
  label: 'Properties',
  description: 'Properties this client has us clean',
  icon: 'IconHome',
  relationTargetObjectMetadataUniversalIdentifier:
    SERVICE_LOCATION_OBJECT_UNIVERSAL_IDENTIFIER,
  relationTargetFieldMetadataUniversalIdentifier: SL_CLIENT_FIELD_UNIVERSAL_IDENTIFIER,
  universalSettings: { relationType: RelationType.ONE_TO_MANY },
});
