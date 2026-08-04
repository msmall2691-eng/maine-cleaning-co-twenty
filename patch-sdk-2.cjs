// Second half of the Windows path fix.
//
// patch-sdk.cjs fixed logic-function paths at source. Front components and
// public assets are produced by different code paths, so rather than chase
// each one, this patches the single choke point where the manifest is written
// to disk: every key ending in "Path"/"path" gets its separators normalised
// to "/", which is what tar entries always use.

const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, 'node_modules', 'twenty-sdk', 'dist', 'login-CY_XIBxf.js');

const FIND =
  'AI=async(e,t)=>{let r=n.default.join(e,sN);await fN(r);' +
  'let i=n.default.join(r,`manifest.json`);return await vN(i,t),i}';

const REPLACE =
  'AI=async(e,t)=>{let r=n.default.join(e,sN);await fN(r);' +
  'let i=n.default.join(r,`manifest.json`);' +
  '(function W(o){if(Array.isArray(o))return o.forEach(W);' +
  'if(o&&typeof o==="object"){for(const k of Object.keys(o)){const v=o[k];' +
  'if(typeof v==="string"){if(/[Pp]ath$/.test(k))' +
  'o[k]=v.split(String.fromCharCode(92)).join("/")}else W(v)}}})(t);' +
  'return await vN(i,t),i}';

let src = fs.readFileSync(file, 'utf-8');

if (src.indexOf('function W(o)') !== -1) {
  console.log('ALREADY PATCHED');
} else if (src.indexOf(FIND) === -1) {
  console.log('PATCH FAILED - manifest write anchor not found');
  process.exit(1);
} else {
  fs.writeFileSync(file, src.split(FIND).join(REPLACE), 'utf-8');
  console.log('PATCHED OK - manifest paths will be normalised on write');
}

const out = path.join(__dirname, '.twenty', 'output');
if (fs.existsSync(out)) {
  fs.rmSync(out, { recursive: true, force: true });
  console.log('Cleared stale build output');
}
