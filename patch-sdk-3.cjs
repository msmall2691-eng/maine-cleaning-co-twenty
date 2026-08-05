// Third and last piece of the Windows path fix — this one is for `twenty apply`.
//
// patch-sdk.cjs and patch-sdk-2.cjs fix the *manifest*: the paths that get
// written into manifest.json and into the tarball. `app:install` goes through
// that path, so it works.
//
// `twenty plan` / `twenty apply` take a different route. They upload each built
// file individually with the UploadApplicationFile mutation, and the `filePath`
// argument is the relative path exactly as Node's path module produced it —
// with backslashes on Windows. The server rejects any filePath containing a
// backslash as "unsafe characters or path traversal", so every one of the 33
// files fails and the apply aborts before the metadata change lands.
//
// This normalises that one argument at the call site. Re-run after any
// `yarn install`, same as the other two.

const fs = require('fs');
const path = require('path');

const BACKSLASH = 'String.fromCharCode(92)';
const MARKER = `filePath:String(t).split(${BACKSLASH}).join("/")`;

// Matches both the CJS bundle (`filePath:t,fileFolder:l`) and the ESM one,
// which is pretty-printed across lines.
const CALL_SITE = /filePath\s*:\s*t\s*,\s*fileFolder\s*:\s*l\b/g;

const targets = fs
  .readdirSync(path.join(__dirname, 'node_modules', 'twenty-sdk', 'dist'))
  .filter((name) => /^(login-|cli\.)/.test(name) && /\.(js|cjs|mjs)$/.test(name))
  .map((name) => path.join(__dirname, 'node_modules', 'twenty-sdk', 'dist', name));

let patched = 0;
let alreadyDone = 0;

for (const file of targets) {
  const src = fs.readFileSync(file, 'utf-8');

  if (src.includes(MARKER)) {
    alreadyDone += 1;
    continue;
  }

  const hits = src.match(CALL_SITE);

  if (!hits) {
    continue;
  }

  fs.writeFileSync(
    file,
    src.replace(CALL_SITE, `${MARKER},fileFolder:l`),
    'utf-8',
  );
  console.log(`PATCHED ${path.basename(file)} (${hits.length} call site${hits.length === 1 ? '' : 's'})`);
  patched += 1;
}

if (patched === 0 && alreadyDone === 0) {
  console.log('PATCH FAILED - upload call site not found. The SDK bundle has changed shape.');
  process.exit(1);
}

if (patched === 0) {
  console.log('ALREADY PATCHED');
}

const out = path.join(__dirname, '.twenty', 'output');

if (fs.existsSync(out)) {
  fs.rmSync(out, { recursive: true, force: true });
  console.log('Cleared stale build output');
}
