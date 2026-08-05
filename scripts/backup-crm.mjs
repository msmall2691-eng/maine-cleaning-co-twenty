#!/usr/bin/env node
/**
 * Take a copy of the CRM you actually hold.
 *
 * Railway keeps its own database backups, which is exactly the wrong place for
 * the only copy to live: a lapsed subscription, a deleted service or a bad
 * migration takes the backups with the database. This writes everything to one
 * plain JSON file on your own disk, readable without Twenty, Railway or an
 * internet connection.
 *
 *   node scripts/backup-crm.mjs                     # ./backups/crm-<date>.json
 *   node scripts/backup-crm.mjs --out D:\Backups    # somewhere else
 *
 * Credentials come from the Twenty CLI's own config, so there is no key to
 * pass in and none is written to the file.
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));

/**
 * What gets saved. Ordered so a human reading the file top to bottom meets the
 * clients before the visits.
 */
const COLLECTIONS = [
  'people',
  'companies',
  'serviceLocations',
  'servicePlans',
  'cleaningJobs',
  'crews',
  'cleaners',
  'conversations',
  'channelMessages',
  'notes',
  'tasks',
];

const arg = (flag) => {
  const index = process.argv.indexOf(flag);

  return index >= 0 ? process.argv[index + 1] : undefined;
};

const config = JSON.parse(await readFile(join(homedir(), '.twenty', 'config.json'), 'utf8'));
const remoteName = arg('--remote');
const entries = Object.entries(config.remotes ?? {});
const picked = remoteName ? entries.find(([name]) => name === remoteName) : entries[0];

if (!picked) {
  console.error(`No remote named "${remoteName}". Run \`yarn twenty remote:list\`.`);
  process.exit(1);
}

const [name, remote] = picked;
const base = remote.apiUrl.replace(/\/+$/, '');

/** Page through a collection until it stops returning rows. */
const fetchAll = async (plural) => {
  const rows = [];
  let startingAfter;

  for (let page = 0; page < 200; page += 1) {
    const url = new URL(`${base}/rest/${plural}`);

    url.searchParams.set('limit', '60');

    if (startingAfter) {
      url.searchParams.set('starting_after', startingAfter);
    }

    const response = await fetch(url, {
      headers: { authorization: `Bearer ${remote.apiKey}` },
    });

    if (!response.ok) {
      // A collection this workspace does not have is not a failed backup.
      if (response.status === 400 || response.status === 404) {
        return { rows, skipped: `${response.status}` };
      }

      throw new Error(`GET /rest/${plural} → ${response.status}`);
    }

    const json = await response.json();
    const batch = Object.values(json.data ?? {})[0] ?? [];

    rows.push(...batch);

    if (batch.length < 60) {
      return { rows };
    }

    startingAfter = json.pageInfo?.endCursor ?? batch[batch.length - 1]?.id;

    if (!startingAfter) {
      return { rows };
    }
  }

  return { rows, skipped: 'stopped at 200 pages' };
};

const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const outDir = resolve(arg('--out') ?? join(HERE, '..', 'backups'));
const outFile = join(outDir, `crm-${stamp}.json`);

const backup = {
  takenAt: new Date().toISOString(),
  source: base,
  remote: name,
  counts: {},
  records: {},
};

for (const plural of COLLECTIONS) {
  const { rows, skipped } = await fetchAll(plural);

  backup.records[plural] = rows;
  backup.counts[plural] = rows.length;

  // Say what was not captured rather than letting a short file look complete.
  console.log(`${String(rows.length).padStart(5)}  ${plural}${skipped ? `  (partial: ${skipped})` : ''}`);
}

await mkdir(outDir, { recursive: true });
await writeFile(outFile, JSON.stringify(backup, null, 2), 'utf8');

const total = Object.values(backup.counts).reduce((sum, n) => sum + n, 0);

console.log(`\n${total} records → ${outFile}`);
console.log('Keep a copy somewhere that is not Railway and not this laptop.');
