import { defineView, ViewFilterOperand, ViewType } from 'twenty-sdk/define';

import { ServicePlanStatus } from 'src/constants/domain';
import {
  SERVICE_PLAN_OBJECT_UNIVERSAL_IDENTIFIER,
  SP_DAY_OF_WEEK_FIELD_UNIVERSAL_IDENTIFIER,
  SP_FREQUENCY_FIELD_UNIVERSAL_IDENTIFIER,
  SP_GENERATED_THROUGH_FIELD_UNIVERSAL_IDENTIFIER,
  SP_PRICE_FIELD_UNIVERSAL_IDENTIFIER,
  SP_SERVICE_LOCATION_FIELD_UNIVERSAL_IDENTIFIER,
  SP_START_TIME_FIELD_UNIVERSAL_IDENTIFIER,
  SP_STATUS_FIELD_UNIVERSAL_IDENTIFIER,
  VF_ASP_DAY_UNIVERSAL_IDENTIFIER,
  VF_ASP_FREQUENCY_UNIVERSAL_IDENTIFIER,
  VF_ASP_GENERATED_THROUGH_UNIVERSAL_IDENTIFIER,
  VF_ASP_LOCATION_UNIVERSAL_IDENTIFIER,
  VF_ASP_PRICE_UNIVERSAL_IDENTIFIER,
  VF_ASP_STATUS_UNIVERSAL_IDENTIFIER,
  VF_ASP_TIME_UNIVERSAL_IDENTIFIER,
  VIEW_ACTIVE_SERVICE_PLANS_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

/**
 * Live recurring agreements — effectively the recurring revenue list.
 *
 * "Generated Through" is on it deliberately: if that date stops moving forward,
 * the nightly scheduler has stopped filling that plan's calendar, and this is
 * where you would notice.
 */
export default defineView({
  universalIdentifier: VIEW_ACTIVE_SERVICE_PLANS_UNIVERSAL_IDENTIFIER,
  name: 'Active Plans',
  objectUniversalIdentifier: SERVICE_PLAN_OBJECT_UNIVERSAL_IDENTIFIER,
  type: ViewType.TABLE,
  icon: 'IconRepeat',
  position: 1,
  filters: [
    {
      universalIdentifier: '8b0c4d21-f7a3-4b62-9d15-6e2c8a4f0b93',
      fieldMetadataUniversalIdentifier: SP_STATUS_FIELD_UNIVERSAL_IDENTIFIER,
      operand: ViewFilterOperand.IS,
      value: [ServicePlanStatus.ACTIVE],
    },
  ],
  fields: [
    {
      universalIdentifier: VF_ASP_LOCATION_UNIVERSAL_IDENTIFIER,
      fieldMetadataUniversalIdentifier: SP_SERVICE_LOCATION_FIELD_UNIVERSAL_IDENTIFIER,
      position: 0,
      isVisible: true,
      size: 220,
    },
    {
      universalIdentifier: VF_ASP_FREQUENCY_UNIVERSAL_IDENTIFIER,
      fieldMetadataUniversalIdentifier: SP_FREQUENCY_FIELD_UNIVERSAL_IDENTIFIER,
      position: 1,
      isVisible: true,
      size: 140,
    },
    {
      universalIdentifier: VF_ASP_DAY_UNIVERSAL_IDENTIFIER,
      fieldMetadataUniversalIdentifier: SP_DAY_OF_WEEK_FIELD_UNIVERSAL_IDENTIFIER,
      position: 2,
      isVisible: true,
      size: 130,
    },
    {
      universalIdentifier: VF_ASP_TIME_UNIVERSAL_IDENTIFIER,
      fieldMetadataUniversalIdentifier: SP_START_TIME_FIELD_UNIVERSAL_IDENTIFIER,
      position: 3,
      isVisible: true,
      size: 100,
    },
    {
      universalIdentifier: VF_ASP_PRICE_UNIVERSAL_IDENTIFIER,
      fieldMetadataUniversalIdentifier: SP_PRICE_FIELD_UNIVERSAL_IDENTIFIER,
      position: 4,
      isVisible: true,
      size: 120,
    },
    {
      universalIdentifier: VF_ASP_GENERATED_THROUGH_UNIVERSAL_IDENTIFIER,
      fieldMetadataUniversalIdentifier: SP_GENERATED_THROUGH_FIELD_UNIVERSAL_IDENTIFIER,
      position: 5,
      isVisible: true,
      size: 150,
    },
    {
      universalIdentifier: VF_ASP_STATUS_UNIVERSAL_IDENTIFIER,
      fieldMetadataUniversalIdentifier: SP_STATUS_FIELD_UNIVERSAL_IDENTIFIER,
      position: 6,
      isVisible: true,
      size: 120,
    },
  ],
});
