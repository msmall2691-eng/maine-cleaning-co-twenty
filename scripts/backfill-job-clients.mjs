#!/usr/bin/env node
/**
 * Bring Jobs created before `Job.client` existed up to date.
 *
 * Two things, both only ever applied to jobs that still look untouched:
 *
 *  1. Point the job at its client, taken from the property. The scheduler does
 *     this for every job it creates now; this fills in the ones that came
 *     before.
 *  2. Rename it after that client. Those jobs were named after the address,
 *     which the calendar also renders as a Service Location chip — so every
 *     card printed the same street twice and never said whose house it was.
 *
 * A job whose client was set by hand keeps its client, and a job whose name no
 * longer matches the old "<property> — <date>" pattern keeps its name: someone
 * typed that, and it is not this script's to overwrite.
 *
 *   node scripts/backfill-job-clients.mjs            # dry run
 *   node scripts/backfill-job-clients.mjs --commit
 */

import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

const COMMIT = process.argv.includes('--commit');

const config = JSON.parse(await readFile(join(homedir(), '.twenty', 'config.json'), 'utf8'));
const remote = Object.values(config.remotes)[0];
const base = remote.apiUrl.replace(/\/+$/, '');

const request = async (method, path, body) => {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${remote.apiKey}`,
      ...(body ? { 'content-type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

  const text = await res.text();

  if (!res.ok) {
    throw new Error(`${method} ${path} → ${res.status}: ${text.slice(0, 400)}`);
  }

  const json = text ? JSON.parse(text) : null;
  const data = json?.data;

  return data && typeof data === 'object' && !Array.isArray(data) && Object.values(data).length === 1
    ? Object.values(data)[0]
    : (data ?? json);
};

const [jobs, locations, people] = await Promise.all([
  request('GET', '/rest/cleaningJobs?limit=500'),
  request('GET', '/rest/serviceLocations?limit=200'),
  request('GET', '/rest/people?limit=500'),
]);

const clientByLocation = new Map(locations.map((l) => [l.id, l.clientId]));
const locationNameById = new Map(locations.map((l) => [l.id, l.name]));
const personNameById = new Map(
  people.map((p) => [p.id, [p.name?.firstName, p.name?.lastName].filter(Boolean).join(' ').trim()]),
);

/** The date the job was generated for, read off its occurrence key. */
const dateOf = (job) => job.occurrenceKey?.split(':').pop() ?? '';

/**
 * True when the name still looks machine-generated from the property. Anything
 * else has been edited by a human and is left exactly as it is.
 */
const isGeneratedFromProperty = (job) => {
  const place = locationNameById.get(job.serviceLocationId);

  return Boolean(place) && job.name === `${place} — ${dateOf(job)}`;
};

const updates = [];
const orphaned = [];

for (const job of jobs) {
  const clientId = job.clientId ?? clientByLocation.get(job.serviceLocationId);

  if (!clientId) {
    orphaned.push(job);
    continue;
  }

  const patch = {};

  if (!job.clientId) {
    patch.clientId = clientId;
  }

  const who = personNameById.get(clientId);

  if (who && isGeneratedFromProperty(job)) {
    patch.name = `${who} — ${dateOf(job)}`;
  }

  if (Object.keys(patch).length > 0) {
    updates.push({ job, patch });
  }
}

console.log(`${jobs.length} jobs; ${jobs.length - updates.length - orphaned.length} already correct.`);

for (const { job, patch } of updates) {
  if (COMMIT) {
    await request('PATCH', `/rest/cleaningJobs/${job.id}`, patch);
  }

  const what = [patch.clientId ? 'client' : null, patch.name ? `name → "${patch.name}"` : null]
    .filter(Boolean)
    .join(', ');

  console.log(`  ${COMMIT ? 'updated' : 'would update'}  ${job.name}  (${what})`);
}

// Say so out loud rather than reporting a clean run that quietly skipped work.
for (const job of orphaned) {
  console.log(`  SKIPPED  ${job.name} — its property has no client`);
}

console.log(`\n${COMMIT ? 'Updated' : 'Would update'} ${updates.length} job(s).`);

if (!COMMIT) {
  console.log('Re-run with --commit to write them.');
}
