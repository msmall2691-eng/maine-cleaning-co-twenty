#!/usr/bin/env node
/**
 * Point existing Jobs at their client.
 *
 * `Job.client` was added after the first batch of visits had already been
 * generated, so those jobs know their property but not the person to call.
 * The scheduler sets it on every job it creates from now on; this fills in the
 * ones that came before.
 *
 * Only ever writes to a job whose client is empty — a job someone has since
 * pointed at a different person by hand is left alone.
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

const [jobs, locations] = await Promise.all([
  request('GET', '/rest/cleaningJobs?limit=500'),
  request('GET', '/rest/serviceLocations?limit=200'),
]);

const clientByLocation = new Map(locations.map((l) => [l.id, l.clientId]));

const pending = jobs
  .filter((job) => !job.clientId)
  .map((job) => ({ job, clientId: clientByLocation.get(job.serviceLocationId) }))
  .filter((row) => Boolean(row.clientId));

const orphaned = jobs.filter((job) => !job.clientId && !clientByLocation.get(job.serviceLocationId));

console.log(`${jobs.length} jobs; ${jobs.length - pending.length - orphaned.length} already linked.`);

for (const { job, clientId } of pending) {
  if (COMMIT) {
    await request('PATCH', `/rest/cleaningJobs/${job.id}`, { clientId });
  }
  console.log(`  ${COMMIT ? 'linked' : 'would link'}  ${job.name}`);
}

// Say so out loud rather than reporting a clean run that quietly skipped work.
for (const job of orphaned) {
  console.log(`  SKIPPED  ${job.name} — its property has no client`);
}

console.log(`\n${COMMIT ? 'Linked' : 'Would link'} ${pending.length} job(s).`);

if (!COMMIT) {
  console.log('Re-run with --commit to write them.');
}
