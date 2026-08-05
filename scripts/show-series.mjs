import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

const config = JSON.parse(await readFile(join(homedir(), '.twenty', 'config.json'), 'utf8'));
const remote = Object.values(config.remotes)[0];
const base = remote.apiUrl.replace(/\/+$/, '');
const needle = (process.argv[2] ?? '').toLowerCase();

const get = async (path) => {
  const res = await fetch(`${base}/rest/${path}`, {
    headers: { authorization: `Bearer ${remote.apiKey}` },
  });

  return Object.values((await res.json()).data)[0];
};

const [jobs, plans] = await Promise.all([
  get('cleaningJobs?limit=200'),
  get('servicePlans?limit=50'),
]);

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

for (const plan of plans) {
  if (needle && !plan.name.toLowerCase().includes(needle)) continue;

  console.log(`\nPLAN  ${plan.name}`);
  console.log(`      ${plan.frequency} · ${plan.dayOfWeek} · ${plan.startTime} · anchor ${plan.firstServiceDate}`);
  console.log(`      id=${plan.id}`);

  jobs
    .filter((j) => j.servicePlanId === plan.id)
    .sort((a, b) => String(a.scheduledStart).localeCompare(String(b.scheduledStart)))
    .forEach((j) => {
      const d = new Date(j.scheduledStart);
      console.log(
        `      ${j.scheduledStart.slice(0, 10)} ${DAYS[d.getUTCDay()]} ${j.scheduledStart.slice(11, 16)}Z  ${j.status.padEnd(9)} ${j.id}`,
      );
    });
}
