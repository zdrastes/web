import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { spawnSync } from 'node:child_process';
import console from 'node:console';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';
import { gunzipSync } from 'node:zlib';

const root = new URL('../../', import.meta.url);
const baseline = new URL('tests/legacy-baseline/', root);
const manifest = JSON.parse(
  readFileSync(new URL('reference/manifest.json', baseline), 'utf8'),
);
const archive = readFileSync(
  new URL('reference/frontend-sources.json.gz', baseline),
);
const digest = (body) => createHash('sha256').update(body).digest('hex');
assert.equal(digest(archive), manifest.frontendArchiveSha256);

const legacyFiles = Object.entries(JSON.parse(gunzipSync(archive)));
for (const [name, encoded] of legacyFiles) {
  const file = Buffer.from(encoded, 'base64');
  assert.equal(
    digest(file),
    manifest.source.files[name],
    'Legacy source differs: ' + name,
  );
}
console.log('Frozen source files match the baseline: ' + legacyFiles.length);

const require = createRequire(import.meta.url);
const requirePlaywright = createRequire(require.resolve('@playwright/test'));
const run = spawnSync(
  process.execPath,
  [fileURLToPath(new URL('run.cjs', baseline)), 'replay'],
  {
    cwd: fileURLToPath(root),
    env: {
      ...process.env,
      BASELINE_PLAYWRIGHT: requirePlaywright.resolve('playwright'),
    },
    stdio: 'inherit',
  },
);
if (run.error) throw run.error;
process.exitCode = run.status ?? 1;
