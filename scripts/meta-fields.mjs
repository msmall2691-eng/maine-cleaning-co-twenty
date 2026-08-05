import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

const config = JSON.parse(await readFile(join(homedir(), '.twenty', 'config.json'), 'utf8'));
const remote = Object.values(config.remotes)[0];
const base = remote.apiUrl.replace(/\/+$/, '');
const want = (process.argv[2] ?? 'cleaningJob').toLowerCase();

const res = await fetch(`${base}/metadata`, {
  method: 'POST',
  headers: { authorization: `Bearer ${remote.apiKey}`, 'content-type': 'application/json' },
  body: JSON.stringify({
    query: `query {
      objects(paging: { first: 200 }) {
        edges { node {
          id nameSingular universalIdentifier
          fields(paging: { first: 200 }) {
            edges { node { id name type universalIdentifier isSystem } }
          }
        } }
      }
    }`,
  }),
});

const json = await res.json();

if (json.errors) {
  console.log(JSON.stringify(json.errors).slice(0, 800));
} else {
  for (const o of json.data.objects.edges) {
    if (o.node.nameSingular.toLowerCase() !== want) continue;
    console.log(`object ${o.node.nameSingular}  id=${o.node.id}  uid=${o.node.universalIdentifier}`);
    for (const f of o.node.fields.edges) {
      const n = f.node;
      if (process.argv[3] && !n.name.toLowerCase().includes(process.argv[3].toLowerCase())) continue;
      console.log(`  ${n.name}  type=${n.type}  id=${n.id}  uid=${n.universalIdentifier}`);
    }
  }
}
