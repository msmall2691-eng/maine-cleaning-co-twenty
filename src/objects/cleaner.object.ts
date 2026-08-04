import {
  defineObject,
  FieldType,
  OnDeleteAction,
  RelationType,
} from 'twenty-sdk/define';

import { CleanerRole } from 'src/constants/domain';
import {
  CLEANER_CREW_FIELD_UNIVERSAL_IDENTIFIER,
  CLEANER_EMAIL_FIELD_UNIVERSAL_IDENTIFIER,
  CLEANER_HIRE_DATE_FIELD_UNIVERSAL_IDENTIFIER,
  CLEANER_IS_ACTIVE_FIELD_UNIVERSAL_IDENTIFIER,
  CLEANER_OBJECT_UNIVERSAL_IDENTIFIER,
  CLEANER_PHONE_FIELD_UNIVERSAL_IDENTIFIER,
  CLEANER_ROLE_FIELD_UNIVERSAL_IDENTIFIER,
  CREW_CLEANERS_FIELD_UNIVERSAL_IDENTIFIER,
  CREW_OBJECT_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

/**
 * An individual cleaner.
 *
 * Kept separate from Twenty's Workspace Member on purpose: most cleaners never
 * need a CRM login, and paying for a seat per cleaner would be silly. Promote
 * someone to a Workspace Member only when they need to use the CRM themselves.
 */
export default defineObject({
  universalIdentifier: CLEANER_OBJECT_UNIVERSAL_IDENTIFIER,
  nameSingular: 'cleaner',
  namePlural: 'cleaners',
  labelSingular: 'Cleaner',
  labelPlural: 'Cleaners',
  description: 'An individual cleaner on the team',
  icon: 'IconUser',
  fields: [
    {
      universalIdentifier: CLEANER_PHONE_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'phone',
      type: FieldType.PHONES,
      label: 'Phone',
      icon: 'IconPhone',
    },
    {
      universalIdentifier: CLEANER_EMAIL_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'email',
      type: FieldType.EMAILS,
      label: 'Email',
      icon: 'IconMail',
    },
    {
      universalIdentifier: CLEANER_ROLE_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'cleanerRole',
      type: FieldType.SELECT,
      label: 'Role',
      icon: 'IconBadge',
      defaultValue: `'${CleanerRole.CLEANER}'`,
      options: [
        { value: CleanerRole.LEAD, label: 'Crew Lead', position: 0, color: 'purple' },
        { value: CleanerRole.CLEANER, label: 'Cleaner', position: 1, color: 'blue' },
        { value: CleanerRole.TRAINEE, label: 'Trainee', position: 2, color: 'yellow' },
      ],
    },
    {
      universalIdentifier: CLEANER_HIRE_DATE_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'hireDate',
      type: FieldType.DATE,
      label: 'Hire Date',
      icon: 'IconCalendarPlus',
    },
    {
      universalIdentifier: CLEANER_IS_ACTIVE_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'isActive',
      type: FieldType.BOOLEAN,
      label: 'Active',
      icon: 'IconCircleCheck',
      defaultValue: true,
    },

    /* ── Relations ─────────────────────────────────────────────────────── */
    {
      universalIdentifier: CLEANER_CREW_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'crew',
      type: FieldType.RELATION,
      label: 'Crew',
      icon: 'IconUsersGroup',
      relationTargetObjectMetadataUniversalIdentifier: CREW_OBJECT_UNIVERSAL_IDENTIFIER,
      relationTargetFieldMetadataUniversalIdentifier: CREW_CLEANERS_FIELD_UNIVERSAL_IDENTIFIER,
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'crewId',
      },
    },
  ],
});
