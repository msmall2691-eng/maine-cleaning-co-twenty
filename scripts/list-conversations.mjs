import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

const config = JSON.parse(await readFile(join(homedir(), '.twenty', 'config.json'), 'utf8'));
const remote = Object.values(config.remotes)[0];
const base = remote.apiUrl.replace(/\/+$/, '');

const res = await fetch(`${base}/rest/conversations?limit=50`, {
  headers: { authorization: `Bearer ${remote.apiKey}` },
});

const rows = Object.values((await res.json()).data)[0];

for (const c of rows) {
  console.log(`${c.id}  [${c.channel}]  ${c.contactHandle}  ${(c.subject ?? '').slice(0, 40)}`);
}
