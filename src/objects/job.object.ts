import {
  defineObject,
  FieldType,
  NumberDataType,
  OnDeleteAction,
  RelationType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import { JobStatus, ServiceType } from 'src/constants/domain';
import {
  CREW_JOBS_FIELD_UNIVERSAL_IDENTIFIER,
  CREW_OBJECT_UNIVERSAL_IDENTIFIER,
  JOB_ACTUAL_END_FIELD_UNIVERSAL_IDENTIFIER,
  JOB_ACTUAL_START_FIELD_UNIVERSAL_IDENTIFIER,
  JOB_CLIENT_FIELD_UNIVERSAL_IDENTIFIER,
  JOB_CLIENT_NOTES_FIELD_UNIVERSAL_IDENTIFIER,
  JOB_CREW_FIELD_UNIVERSAL_IDENTIFIER,
  JOB_CREW_NOTES_FIELD_UNIVERSAL_IDENTIFIER,
  JOB_CREW_SIZE_FIELD_UNIVERSAL_IDENTIFIER,
  JOB_DURATION_FIELD_UNIVERSAL_IDENTIFIER,
  JOB_IS_RECURRING_FIELD_UNIVERSAL_IDENTIFIER,
  JOB_OBJECT_UNIVERSAL_IDENTIFIER,
  JOB_OCCURRENCE_KEY_FIELD_UNIVERSAL_IDENTIFIER,
  JOB_ORIGINAL_START_FIELD_UNIVERSAL_IDENTIFIER,
  JOB_PRICE_FIELD_UNIVERSAL_IDENTIFIER,
  JOB_REMINDER_SENT_AT_FIELD_UNIVERSAL_IDENTIFIER,
  JOB_SCHEDULED_END_FIELD_UNIVERSAL_IDENTIFIER,
  JOB_SCHEDULED_START_FIELD_UNIVERSAL_IDENTIFIER,
  JOB_SERVICE_LOCATION_FIELD_UNIVERSAL_IDENTIFIER,
  JOB_SERVICE_PLAN_FIELD_UNIVERSAL_IDENTIFIER,
  JOB_SERVICE_TYPE_FIELD_UNIVERSAL_IDENTIFIER,
  JOB_STATUS_FIELD_UNIVERSAL_IDENTIFIER,
  PERSON_JOBS_FIELD_UNIVERSAL_IDENTIFIER,
  SERVICE_LOCATION_OBJECT_UNIVERSAL_IDENTIFIER,
  SERVICE_PLAN_OBJECT_UNIVERSAL_IDENTIFIER,
  SL_JOBS_FIELD_UNIVERSAL_IDENTIFIER,
  SP_JOBS_FIELD_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

/**
 * One scheduled visit — the atom of the dispatch board.
 *
 * A Job may come from a Service Plan (recurring) or stand alone (a one-off deep
 * clean). Either way it owns its own date, crew and status, so rescheduling a
 * single visit never rewrites the agreement behind it.
 */
export default defineObject({
  universalIdentifier: JOB_OBJECT_UNIVERSAL_IDENTIFIER,
  nameSingular: 'cleaningJob',
  namePlural: 'cleaningJobs',
  labelSingular: 'Job',
  labelPlural: 'Jobs',
  description: 'A single scheduled cleaning visit',
  icon: 'IconCalendarEvent',
  fields: [
    {
      universalIdentifier: JOB_SCHEDULED_START_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'scheduledStart',
      type: FieldType.DATE_TIME,
      label: 'Scheduled Start',
      icon: 'IconClockPlay',
    },
    {
      universalIdentifier: JOB_SCHEDULED_END_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'scheduledEnd',
      type: FieldType.DATE_TIME,
      label: 'Scheduled End',
      icon: 'IconClockStop',
    },
    {
      universalIdentifier: JOB_STATUS_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'status',
      type: FieldType.SELECT,
      label: 'Status',
      icon: 'IconProgressCheck',
      defaultValue: `'${JobStatus.SCHEDULED}'`,
      options: [
        { value: JobStatus.SCHEDULED, label: 'Scheduled', position: 0, color: 'blue' },
        { value: JobStatus.CONFIRMED, label: 'Confirmed', position: 1, color: 'turquoise' },
        { value: JobStatus.IN_PROGRESS, label: 'In Progress', position: 2, color: 'yellow' },
        { value: JobStatus.COMPLETED, label: 'Completed', position: 3, color: 'green' },
        {
          value: JobStatus.NEEDS_RESCHEDULE,
          label: 'Needs Reschedule',
          position: 4,
          color: 'orange',
        },
        { value: JobStatus.SKIPPED, label: 'Skipped', position: 5, color: 'gray' },
        { value: JobStatus.CANCELLED, label: 'Cancelled', position: 6, color: 'red' },
      ],
    },
    {
      universalIdentifier: JOB_SERVICE_TYPE_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'serviceType',
      type: FieldType.SELECT,
      label: 'Service Type',
      icon: 'IconSparkles',
      defaultValue: `'${ServiceType.STANDARD_CLEAN}'`,
      options: [
        { value: ServiceType.STANDARD_CLEAN, label: 'Standard Clean', position: 0, color: 'blue' },
        { value: ServiceType.DEEP_CLEAN, label: 'Deep Clean', position: 1, color: 'purple' },
        { value: ServiceType.MOVE_IN_OUT, label: 'Move In / Out', position: 2, color: 'orange' },
        {
          value: ServiceType.POST_CONSTRUCTION,
          label: 'Post-Construction',
          position: 3,
          color: 'red',
        },
        { value: ServiceType.TURNOVER, label: 'Turnover', position: 4, color: 'turquoise' },
        { value: ServiceType.OFFICE_CLEAN, label: 'Office Clean', position: 5, color: 'green' },
      ],
    },
    {
      universalIdentifier: JOB_PRICE_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'price',
      type: FieldType.CURRENCY,
      label: 'Price',
      icon: 'IconCurrencyDollar',
    },
    {
      universalIdentifier: JOB_DURATION_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'durationMinutes',
      type: FieldType.NUMBER,
      label: 'Duration (minutes)',
      icon: 'IconHourglass',
      universalSettings: { dataType: NumberDataType.INT },
    },
    {
      universalIdentifier: JOB_CREW_SIZE_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'crewSize',
      type: FieldType.NUMBER,
      label: 'Cleaners Needed',
      icon: 'IconUsers',
      universalSettings: { dataType: NumberDataType.INT },
    },
    {
      universalIdentifier: JOB_ACTUAL_START_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'actualStart',
      type: FieldType.DATE_TIME,
      label: 'Actual Start',
      icon: 'IconPlayerPlay',
    },
    {
      universalIdentifier: JOB_ACTUAL_END_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'actualEnd',
      type: FieldType.DATE_TIME,
      label: 'Actual End',
      icon: 'IconPlayerStop',
    },
    {
      universalIdentifier: JOB_CREW_NOTES_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'crewNotes',
      type: FieldType.TEXT,
      label: 'Crew Notes',
      description: 'What the crew wrote up after the visit',
      icon: 'IconNotes',
    },
    {
      universalIdentifier: JOB_CLIENT_NOTES_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'clientNotes',
      type: FieldType.TEXT,
      label: 'Client Notes',
      description: 'Anything the client asked for on this visit specifically',
      icon: 'IconMessage',
    },
    {
      universalIdentifier: JOB_IS_RECURRING_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'isRecurringInstance',
      type: FieldType.BOOLEAN,
      label: 'From Recurring Plan',
      icon: 'IconRepeat',
      defaultValue: false,
    },
    {
      universalIdentifier: JOB_OCCURRENCE_KEY_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'occurrenceKey',
      type: FieldType.TEXT,
      label: 'Occurrence Key',
      description:
        'Internal de-duplication key (<servicePlanId>:<YYYY-MM-DD>), enforced by a unique ' +
        'index. Stops the nightly scheduler creating the same visit twice. Do not edit ' +
        'by hand — and to call off a visit, set its Status to Cancelled or Skipped rather ' +
        'than deleting it: a deleted visit has no key left to match, so the scheduler ' +
        'recreates it the following night.',
      icon: 'IconFingerprint',
    },
    {
      universalIdentifier: JOB_ORIGINAL_START_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'originalStart',
      type: FieldType.DATE_TIME,
      label: 'Originally Scheduled For',
      description: 'Set when a visit is moved, so you can see what it was rescheduled from',
      icon: 'IconHistory',
    },

    {
      universalIdentifier: JOB_REMINDER_SENT_AT_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'reminderSentAt',
      type: FieldType.DATE_TIME,
      label: 'Reminder Sent',
      description:
        'When the client was texted about this visit. Set by the reminder run, and what stops anyone being texted twice.',
      icon: 'IconBellRinging',
    },

    /* ── Relations ─────────────────────────────────────────────────────── */
    {
      universalIdentifier: JOB_SERVICE_LOCATION_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'serviceLocation',
      type: FieldType.RELATION,
      label: 'Service Location',
      icon: 'IconHome',
      relationTargetObjectMetadataUniversalIdentifier:
        SERVICE_LOCATION_OBJECT_UNIVERSAL_IDENTIFIER,
      relationTargetFieldMetadataUniversalIdentifier: SL_JOBS_FIELD_UNIVERSAL_IDENTIFIER,
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.CASCADE,
        joinColumnName: 'serviceLocationId',
      },
    },
    {
      universalIdentifier: JOB_CLIENT_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'client',
      type: FieldType.RELATION,
      label: 'Client',
      description: 'Who to call about this visit. Copied from the property when the job is created.',
      icon: 'IconUser',
      relationTargetObjectMetadataUniversalIdentifier:
        STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
      relationTargetFieldMetadataUniversalIdentifier: PERSON_JOBS_FIELD_UNIVERSAL_IDENTIFIER,
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        // Never cascade. Deleting a client must not silently wipe the history
        // of work done at their house.
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'clientId',
      },
    },
    {
      universalIdentifier: JOB_SERVICE_PLAN_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'servicePlan',
      type: FieldType.RELATION,
      label: 'Service Plan',
      description: 'Empty for one-off jobs',
      icon: 'IconRepeat',
      relationTargetObjectMetadataUniversalIdentifier: SERVICE_PLAN_OBJECT_UNIVERSAL_IDENTIFIER,
      relationTargetFieldMetadataUniversalIdentifier: SP_JOBS_FIELD_UNIVERSAL_IDENTIFIER,
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'servicePlanId',
      },
    },
    {
      universalIdentifier: JOB_CREW_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'crew',
      type: FieldType.RELATION,
      label: 'Crew',
      icon: 'IconUsersGroup',
      relationTargetObjectMetadataUniversalIdentifier: CREW_OBJECT_UNIVERSAL_IDENTIFIER,
      relationTargetFieldMetadataUniversalIdentifier: CREW_JOBS_FIELD_UNIVERSAL_IDENTIFIER,
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'crewId',
      },
    },
  ],
});
