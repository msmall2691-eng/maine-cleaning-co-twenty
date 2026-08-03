import {
  defineField,
  FieldType,
  RelationType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import {
  COMPANY_SERVICE_LOCATIONS_FIELD_UNIVERSAL_IDENTIFIER,
  SERVICE_LOCATION_OBJECT_UNIVERSAL_IDENTIFIER,
  SL_ACCOUNT_FIELD_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

/** The ONE_TO_MANY side of ServiceLocation.account — commercial accounts with several sites. */
export default defineField({
  universalIdentifier: COMPANY_SERVICE_LOCATIONS_FIELD_UNIVERSAL_IDENTIFIER,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.company.universalIdentifier,
  name: 'serviceLocations',
  type: FieldType.RELATION,
  label: 'Properties',
  icon: 'IconBuildingWarehouse',
  relationTargetObjectMetadataUniversalIdentifier:
    SERVICE_LOCATION_OBJECT_UNIVERSAL_IDENTIFIER,
  relationTargetFieldMetadataUniversalIdentifier: SL_ACCOUNT_FIELD_UNIVERSAL_IDENTIFIER,
  universalSettings: { relationType: RelationType.ONE_TO_MANY },
});
