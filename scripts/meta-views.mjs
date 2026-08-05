import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

const config = JSON.parse(await readFile(join(homedir(), '.twenty', 'config.json'), 'utf8'));
const remote = Object.values(config.remotes)[0];
const base = remote.apiUrl.replace(/\/+$/, '');
const wanted = process.argv[2];

const res = await fetch(`${base}/metadata`, {
  method: 'POST',
  headers: { authorization: `Bearer ${remote.apiKey}`, 'content-type': 'application/json' },
  body: JSON.stringify({
    query: `query {
      getViews {
        id name type
        viewFields { id position isVisible fieldMetadataId }
      }
    }`,
  }),
});

const json = await res.json();

if (json.errors) {
  console.log(JSON.stringify(json.errors).slice(0, 800));
} else {
  // Field ids are opaque; pair them with names so the output is readable.
  const fieldRes = await fetch(`${base}/metadata`, {
    method: 'POST',
    headers: { authorization: `Bearer ${remote.apiKey}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      query: `query { objects(paging: { first: 200 }) { edges { node { nameSingular fields(paging: { first: 200 }) { edges { node { id name } } } } } } }`,
    }),
  });
  const fieldJson = await fieldRes.json();
  const nameById = new Map();

  for (const o of fieldJson.data.objects.edges) {
    for (const f of o.node.fields.edges) {
      nameById.set(f.node.id, `${o.node.nameSingular}.${f.node.name}`);
    }
  }

  for (const view of json.data.getViews) {
    if (wanted && !view.name.toLowerCase().includes(wanted.toLowerCase())) continue;
    console.log(`\n${view.name}  [${view.type}]  id=${view.id}`);
    for (const vf of [...view.viewFields].sort((a, b) => a.position - b.position)) {
      console.log(
        `   pos=${vf.position} visible=${vf.isVisible}  ${nameById.get(vf.fieldMetadataId) ?? vf.fieldMetadataId}`,
      );
    }
  }
}
