import {
  defineObject,
  FieldType,
  NumberDataType,
  OnDeleteAction,
  RelationType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import { EntryMethod, PropertyType, SuppliesProvidedBy } from 'src/constants/domain';
import {
  COMPANY_SERVICE_LOCATIONS_FIELD_UNIVERSAL_IDENTIFIER,
  CONV_SERVICE_LOCATION_FIELD_UNIVERSAL_IDENTIFIER,
  CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  JOB_OBJECT_UNIVERSAL_IDENTIFIER,
  JOB_SERVICE_LOCATION_FIELD_UNIVERSAL_IDENTIFIER,
  PERSON_SERVICE_LOCATIONS_FIELD_UNIVERSAL_IDENTIFIER,
  SERVICE_LOCATION_OBJECT_UNIVERSAL_IDENTIFIER,
  SERVICE_PLAN_OBJECT_UNIVERSAL_IDENTIFIER,
  SL_ACCESS_NOTES_FIELD_UNIVERSAL_IDENTIFIER,
  SL_ACCOUNT_FIELD_UNIVERSAL_IDENTIFIER,
  SL_ADDRESS_FIELD_UNIVERSAL_IDENTIFIER,
  SL_BATHROOMS_FIELD_UNIVERSAL_IDENTIFIER,
  SL_BEDROOMS_FIELD_UNIVERSAL_IDENTIFIER,
  SL_CLIENT_FIELD_UNIVERSAL_IDENTIFIER,
  SL_CONVERSATIONS_FIELD_UNIVERSAL_IDENTIFIER,
  SL_ENTRY_CODE_FIELD_UNIVERSAL_IDENTIFIER,
  SL_ENTRY_METHOD_FIELD_UNIVERSAL_IDENTIFIER,
  SL_IS_ACTIVE_FIELD_UNIVERSAL_IDENTIFIER,
  SL_JOBS_FIELD_UNIVERSAL_IDENTIFIER,
  SL_PARKING_NOTES_FIELD_UNIVERSAL_IDENTIFIER,
  SL_PETS_FIELD_UNIVERSAL_IDENTIFIER,
  SL_PROPERTY_TYPE_FIELD_UNIVERSAL_IDENTIFIER,
  SL_SERVICE_PLANS_FIELD_UNIVERSAL_IDENTIFIER,
  SL_SPECIAL_INSTRUCTIONS_FIELD_UNIVERSAL_IDENTIFIER,
  SL_SQUARE_FEET_FIELD_UNIVERSAL_IDENTIFIER,
  SL_SUPPLIES_FIELD_UNIVERSAL_IDENTIFIER,
  SP_SERVICE_LOCATION_FIELD_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

/**
 * A physical property we clean.
 *
 * This is deliberately separate from the client (Person / Company): one client
 * can own several properties, and a property can outlive a client when a house
 * changes hands. Everything a crew needs to actually get in the door lives
 * here rather than on the client record.
 */
export default defineObject({
  universalIdentifier: SERVICE_LOCATION_OBJECT_UNIVERSAL_IDENTIFIER,
  nameSingular: 'serviceLocation',
  namePlural: 'serviceLocations',
  labelSingular: 'Service Location',
  labelPlural: 'Service Locations',
  description: 'A property The Maine Cleaning Co. services',
  icon: 'IconHome',
  fields: [
    {
      universalIdentifier: SL_ADDRESS_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'serviceAddress',
      type: FieldType.ADDRESS,
      label: 'Address',
      description: 'Street address of the property',
      icon: 'IconMapPin',
    },
    {
      universalIdentifier: SL_PROPERTY_TYPE_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'propertyType',
      type: FieldType.SELECT,
      label: 'Property Type',
      icon: 'IconBuildingCottage',
      defaultValue: `'${PropertyType.RESIDENTIAL}'`,
      options: [
        { value: PropertyType.RESIDENTIAL, label: 'Residential', position: 0, color: 'blue' },
        { value: PropertyType.COMMERCIAL, label: 'Commercial', position: 1, color: 'purple' },
        {
          value: PropertyType.VACATION_RENTAL,
          label: 'Vacation Rental',
          position: 2,
          color: 'turquoise',
        },
        { value: PropertyType.MULTI_UNIT, label: 'Multi-Unit', position: 3, color: 'orange' },
      ],
    },
    {
      universalIdentifier: SL_SQUARE_FEET_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'squareFeet',
      type: FieldType.NUMBER,
      label: 'Square Feet',
      icon: 'IconRulerMeasure',
      universalSettings: { dataType: NumberDataType.INT },
    },
    {
      universalIdentifier: SL_BEDROOMS_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'bedrooms',
      type: FieldType.NUMBER,
      label: 'Bedrooms',
      icon: 'IconBed',
      universalSettings: { dataType: NumberDataType.INT },
    },
    {
      universalIdentifier: SL_BATHROOMS_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'bathrooms',
      type: FieldType.NUMBER,
      label: 'Bathrooms',
      description: 'Half baths count as 0.5',
      icon: 'IconBath',
      universalSettings: { dataType: NumberDataType.FLOAT },
    },
    {
      universalIdentifier: SL_ENTRY_METHOD_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'entryMethod',
      type: FieldType.SELECT,
      label: 'Entry Method',
      description: 'How the crew gets in',
      icon: 'IconKey',
      options: [
        { value: EntryMethod.CLIENT_HOME, label: 'Client is home', position: 0, color: 'green' },
        { value: EntryMethod.LOCKBOX, label: 'Lockbox', position: 1, color: 'blue' },
        { value: EntryMethod.DOOR_CODE, label: 'Door code', position: 2, color: 'purple' },
        { value: EntryMethod.SMART_LOCK, label: 'Smart lock', position: 3, color: 'turquoise' },
        { value: EntryMethod.HIDDEN_KEY, label: 'Hidden key', position: 4, color: 'orange' },
        { value: EntryMethod.KEY_ON_FILE, label: 'We hold a key', position: 5, color: 'yellow' },
        { value: EntryMethod.BUILDING_STAFF, label: 'Building staff', position: 6, color: 'gray' },
      ],
    },
    {
      universalIdentifier: SL_ENTRY_CODE_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'entryCode',
      type: FieldType.TEXT,
      label: 'Entry Code',
      description: 'Lockbox / keypad / alarm code. Restrict this field to staff who need it.',
      icon: 'IconLock',
    },
    {
      universalIdentifier: SL_ACCESS_NOTES_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'accessNotes',
      type: FieldType.TEXT,
      label: 'Access Notes',
      description: 'Which door, alarm steps, anything the crew needs before they arrive',
      icon: 'IconDoor',
    },
    {
      universalIdentifier: SL_PARKING_NOTES_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'parkingNotes',
      type: FieldType.TEXT,
      label: 'Parking Notes',
      icon: 'IconCar',
    },
    {
      universalIdentifier: SL_PETS_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'pets',
      type: FieldType.TEXT,
      label: 'Pets',
      description: 'Names, temperament, whether they get crated',
      icon: 'IconDog',
    },
    {
      universalIdentifier: SL_SUPPLIES_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'suppliesProvidedBy',
      type: FieldType.SELECT,
      label: 'Supplies Provided By',
      icon: 'IconSpray',
      defaultValue: `'${SuppliesProvidedBy.MAINE_CLEANING_CO}'`,
      options: [
        {
          value: SuppliesProvidedBy.MAINE_CLEANING_CO,
          label: 'We bring everything',
          position: 0,
          color: 'green',
        },
        { value: SuppliesProvidedBy.CLIENT, label: 'Client supplies', position: 1, color: 'blue' },
        { value: SuppliesProvidedBy.MIXED, label: 'Mixed', position: 2, color: 'orange' },
      ],
    },
    {
      universalIdentifier: SL_SPECIAL_INSTRUCTIONS_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'specialInstructions',
      type: FieldType.TEXT,
      label: 'Special Instructions',
      description: 'Standing requests — skip the office, use the blue mop, etc.',
      icon: 'IconNotes',
    },
    {
      universalIdentifier: SL_IS_ACTIVE_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'isActive',
      type: FieldType.BOOLEAN,
      label: 'Active',
      icon: 'IconCircleCheck',
      defaultValue: true,
    },

    /* ── Relations ─────────────────────────────────────────────────────── */
    {
      universalIdentifier: SL_CLIENT_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'client',
      type: FieldType.RELATION,
      label: 'Client',
      description: 'The person who books and pays for this property',
      icon: 'IconUser',
      relationTargetObjectMetadataUniversalIdentifier:
        STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
      relationTargetFieldMetadataUniversalIdentifier:
        PERSON_SERVICE_LOCATIONS_FIELD_UNIVERSAL_IDENTIFIER,
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'clientId',
      },
    },
    {
      universalIdentifier: SL_ACCOUNT_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'account',
      type: FieldType.RELATION,
      label: 'Account',
      description: 'Commercial account this property belongs to, if any',
      icon: 'IconBuilding',
      relationTargetObjectMetadataUniversalIdentifier:
        STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.company.universalIdentifier,
      relationTargetFieldMetadataUniversalIdentifier:
        COMPANY_SERVICE_LOCATIONS_FIELD_UNIVERSAL_IDENTIFIER,
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'accountId',
      },
    },
    {
      universalIdentifier: SL_SERVICE_PLANS_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'servicePlans',
      type: FieldType.RELATION,
      label: 'Service Plans',
      icon: 'IconRepeat',
      relationTargetObjectMetadataUniversalIdentifier: SERVICE_PLAN_OBJECT_UNIVERSAL_IDENTIFIER,
      relationTargetFieldMetadataUniversalIdentifier:
        SP_SERVICE_LOCATION_FIELD_UNIVERSAL_IDENTIFIER,
      universalSettings: { relationType: RelationType.ONE_TO_MANY },
    },
    {
      universalIdentifier: SL_JOBS_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'cleaningJobs',
      type: FieldType.RELATION,
      label: 'Jobs',
      icon: 'IconCalendarEvent',
      relationTargetObjectMetadataUniversalIdentifier: JOB_OBJECT_UNIVERSAL_IDENTIFIER,
      relationTargetFieldMetadataUniversalIdentifier:
        JOB_SERVICE_LOCATION_FIELD_UNIVERSAL_IDENTIFIER,
      universalSettings: { relationType: RelationType.ONE_TO_MANY },
    },
    {
      universalIdentifier: SL_CONVERSATIONS_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'conversations',
      type: FieldType.RELATION,
      label: 'Conversations',
      icon: 'IconMessages',
      relationTargetObjectMetadataUniversalIdentifier: CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
      relationTargetFieldMetadataUniversalIdentifier:
        CONV_SERVICE_LOCATION_FIELD_UNIVERSAL_IDENTIFIER,
      universalSettings: { relationType: RelationType.ONE_TO_MANY },
    },
  ],
});
