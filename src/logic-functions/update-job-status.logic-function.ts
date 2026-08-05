import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineLogicFunction } from 'twenty-sdk/define';
import { jsonSchemaToInputSchema, type InputJsonSchema } from 'twenty-sdk/logic-function';

import { JobStatus } from 'src/constants/domain';
import { FN_UPDATE_JOB_STATUS_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import { triggerParams } from 'src/lib/trigger-payload';

const VALID_STATUSES = new Set<string>(Object.values(JobStatus));

const inputSchema: InputJsonSchema = {
  type: 'object',
  properties: {
    jobId: { type: 'string', label: 'Job' },
    status: {
      type: 'string',
      label: 'Status',
      description: `One of: ${Object.values(JobStatus).join(', ')}`,
    },
    crewNotes: { type: 'string', label: 'Crew notes' },
  },
  required: ['jobId', 'status'],
};

/**
 * Mark a visit started, finished, skipped or cancelled.
 *
 * Timestamps are set here rather than left to whoever is tapping the button:
 * starting a job stamps `actualStart`, completing it stamps `actualEnd`. That
 * makes "how long does this house actually take" answerable later without
 * anyone having had to remember to record it.
 */
const handler = async (
  payload: unknown,
): Promise<{ ok: boolean; jobId?: string; status?: string; error?: string }> => {
  const params = triggerParams<{ jobId?: string; status?: string; crewNotes?: string }>(payload);
  const jobId = params.jobId?.trim();
  const status = params.status?.trim().toUpperCase();

  if (!jobId || !status) {
    return { ok: false, error: 'A job and a status are both required.' };
  }

  if (!VALID_STATUSES.has(status)) {
    return {
      ok: false,
      error: `"${status}" is not a job status. Use one of: ${Object.values(JobStatus).join(', ')}.`,
    };
  }

  const client = new CoreApiClient();
  const now = new Date().toISOString();

  const { cleaningJobs: jobs } = await client.query({
    cleaningJobs: {
      __args: { filter: { id: { eq: jobId } }, first: 1 },
      edges: { node: { id: true, actualStart: true, actualEnd: true } },
    },
  });

  const job = jobs?.edges?.[0]?.node as
    | { id: string; actualStart?: string | null; actualEnd?: string | null }
    | undefined;

  if (!job) {
    return { ok: false, error: 'Job not found.' };
  }

  const timestamps: Record<string, string> = {};

  if (status === JobStatus.IN_PROGRESS && !job.actualStart) {
    timestamps.actualStart = now;
  }

  if (status === JobStatus.COMPLETED) {
    // A crew that forgot to hit "start" still gets a start time, so the
    // duration figures stay usable.
    if (!job.actualStart) {
      timestamps.actualStart = now;
    }
    if (!job.actualEnd) {
      timestamps.actualEnd = now;
    }
  }

  await client.mutation({
    updateCleaningJob: {
      __args: {
        id: jobId,
        data: {
          status,
          ...timestamps,
          ...(params.crewNotes ? { crewNotes: params.crewNotes } : {}),
        },
      },
      id: true,
      status: true,
    },
  });

  return { ok: true, jobId, status };
};

export default defineLogicFunction({
  universalIdentifier: FN_UPDATE_JOB_STATUS_UNIVERSAL_IDENTIFIER,
  name: 'update-job-status',
  description:
    'Set a job to scheduled, confirmed, in progress, completed, skipped or cancelled, ' +
    'stamping the actual start and end times automatically.',
  timeoutSeconds: 20,
  handler,
  httpRouteTriggerSettings: {
    path: '/dispatch/job-status',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  toolTriggerSettings: { inputSchema },
  workflowActionTriggerSettings: {
    label: 'Update Job Status',
    icon: 'IconProgressCheck',
    inputSchema: jsonSchemaToInputSchema(inputSchema),
    outputSchema: [
      { type: 'object', properties: { ok: { type: 'boolean' }, status: { type: 'string' } } },
    ],
  },
});
