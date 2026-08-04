// Fixes the Twenty SDK's Windows path bug.
// The SDK records each logic function's path using path.relative(), which on
// Windows yields "src\logic-functions\x.ts". It then looks that name up inside
// a tar archive, whose entries are ALWAYS forward-slashed per the tar spec.
// So install fails with "File not found in package: src\logic-functions\...".
// We normalise the separator at the single point the path is produced.

const fs = require('fs');
const path = require('path');

const BS = String.fromCharCode(92);
const NORMALISE = '.split(String.fromCharCode(92)).join("/")';

const dist = path.join(__dirname, 'node_modules', 'twenty-sdk', 'dist');

const TARGETS = [
  // CJS bundle - this is the one `twenty` actually runs (bin -> dist/cli.cjs)
  { file: 'login-CY_XIBxf.js', find: 'l=(0,n.relative)(e,r);a.push(' },
  // ESM bundle - belt and braces, in case a future entrypoint uses it
  { file: 'login-CAb32cRd.mjs', find: null },
];

let patched = 0;
let already = 0;
let failed = [];

for (const target of TARGETS) {
  const full = path.join(dist, target.file);

  if (!fs.existsSync(full)) {
    console.log('SKIP (absent): ' + target.file);
    continue;
  }

  let src = fs.readFileSync(full, 'utf-8');

  if (src.indexOf(NORMALISE) !== -1) {
    console.log('ALREADY PATCHED: ' + target.file);
    already++;
    continue;
  }

  let hit = false;

  // Preferred: the exact known anchor.
  if (target.find && src.indexOf(target.find) !== -1) {
    const replacement = target.find.replace(';a.push(', NORMALISE + ';a.push(');
    src = src.split(target.find).join(replacement);
    hit = true;
  }

  // Fallback: find whichever `<x>=(0,<p>.relative)(e,r)` feeds sourceHandlerPath.
  if (!hit) {
    const re = /([A-Za-z_$][\w$]*)=\(0,([A-Za-z_$][\w$]*)\.relative\)\(e,r\)(?!\.split)/g;
    const before = src;
    src = src.replace(re, (m) => m + NORMALISE);
    hit = src !== before;
  }

  if (!hit) {
    console.log('PATCH FAILED: ' + target.file + ' (anchor not found)');
    failed.push(target.file);
    continue;
  }

  fs.writeFileSync(full, src, 'utf-8');
  console.log('PATCHED OK: ' + target.file);
  patched++;
}

// Any stale build output would be reused with the old backslash names in it.
const out = path.join(__dirname, '.twenty', 'output');
if (fs.existsSync(out)) {
  fs.rmSync(out, { recursive: true, force: true });
  console.log('Cleared stale build output (.twenty' + BS + 'output)');
}

console.log('');
console.log('RESULT: ' + patched + ' patched, ' + already + ' already done, ' + failed.length + ' failed');
process.exit(failed.length > 0 && patched === 0 && already === 0 ? 1 : 0);
