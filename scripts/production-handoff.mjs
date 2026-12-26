// Offline only. Generate the first main release's temporary health-only boot
// command and standalone holder from the reviewed, clean merge checkout.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, sep } from 'node:path';
import { build } from 'esbuild';
import { PRODUCTION_BACKEND_ORIGIN } from '../shared/native-transport.mjs';

const outgoing = '045e74959206b8f35f6ca21fc66681c15752f6a7';
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const revision = ref => git('rev-parse', '--verify', ref);
const candidate = revision('HEAD');
const source = revision('refs/remotes/origin/staging');
assert.equal(process.argv.length, 3, 'Expected one private output directory');
assert(!process.env.RENDER && isAbsolute(process.argv[2]));
assert.equal(git('rev-parse', '--show-toplevel'), process.cwd());
assert.equal(git('status', '--porcelain'), '', 'Expected a clean merge checkout');
assert.equal(revision('refs/remotes/origin/main'), outgoing);
assert.match(candidate, /^[a-f0-9]{40}$/);
assert.equal(git('show', '-s', '--format=%P', 'HEAD'), outgoing + ' ' + source);
assert.equal(revision('HEAD^{tree}'), revision(source + '^{tree}'));

const parent = realpathSync(dirname(process.argv[2]));
const dir = join(parent, basename(process.argv[2]));
assert(!dir.startsWith(process.cwd() + sep));
const info = statSync(parent);
assert(info.uid === process.getuid() && !(info.mode & 0o077), 'Use a private recovery directory');

// Both programs only operate on the original, still-unmigrated main disk.
const guard = `
  import { DatabaseSync } from 'node:sqlite';
  import { serverConfiguration } from './server/src/release-config.ts';
  import { checkSchema } from './server/src/database-schema.ts';
  const { environment, database } = serverConfiguration();
  const runtime = process.env.RENDER_GIT_COMMIT;
  if (process.env.RENDER !== 'true' || environment !== 'production' || runtime !== '${outgoing}')
    throw new Error('Production transition identity mismatch.');
  function inspect(db, read) {
    db.exec('PRAGMA trusted_schema=OFF; BEGIN');
    try {
      if (checkSchema(db) !== 0 ||
          db.prepare("SELECT 1 FROM profile_store_metadata WHERE key IN ('release_cutover','staging_cutover_07b2')").get())
        throw new Error('Expected the original production schema and no prior release receipt.');
      return read?.(db);
    } finally { db.exec('ROLLBACK'); }
  }
`;
async function bundle(code) {
  const result = await build({
    bundle: true, platform: 'node', target: 'node22', format: 'esm', write: false, metafile: true,
    // The retention module also defines the scheduled S3 client. The
    // offline handoff must never bundle or depend on that optional path.
    external: ['@aws-sdk/client-s3'],
    stdin: { resolveDir: process.cwd(), contents: guard + code },
  });
  // Refuse ignored/untracked shadow modules in either bundle.
  for (const file of Object.keys(result.metafile.inputs)) {
    if (file === '<stdin>') continue;
    assert.match(file, /^(server\/src|shared)\/[\w.-]+$/);
    assert.equal(revision('HEAD:' + file), git('hash-object', '--no-filters', file));
  }
  // Fail closed if tree shaking ever leaves a non-Node runtime import.
  for (const output of Object.values(result.metafile.outputs)) {
    for (const dependency of output.imports) {
      assert.match(dependency.path, /^node:[a-z0-9_/-]+$/, 'Unexpected handoff dependency');
    }
  }
  return result.outputFiles[0].contents;
}

// Recovery insurance before replacing old main. Use the normal backup job
// lock, never hold a writer lock on the legacy app or issue cutover evidence.
const legacy = await bundle(`
  import { lstatSync } from 'node:fs';
  import { join } from 'node:path';
  import { createBackup } from './server/src/database-backup.ts';
  import { committedStateSha256 } from './server/src/staging-cutover.ts';
  const mode = process.argv[2];
  if (process.argv.length !== 3 || !['backup','digest'].includes(mode) ||
      lstatSync(database + '.paused-' + runtime, { throwIfNoEntry: false }))
    throw new Error('Expected an unpaused first transition and an explicit operation.');
  const db = new DatabaseSync(database, { readOnly: true });
  try {
    const version = () => db.prepare('PRAGMA data_version').get().data_version;
    const before = version();
    const digest = inspect(db, committedStateSha256);
    const output = { committedStateSha256: digest };
    if (mode === 'backup') {
      const entry = await createBackup(database, 'predeploy');
      if (entry.revision !== runtime || entry.schemaVersion !== 0) throw new Error('Invalid recovery copy.');
      const copy = new DatabaseSync(join(database + '.backups', entry.id, 'snapshot.sqlite'), { readOnly: true });
      try {
        if (inspect(copy, committedStateSha256) !== digest) throw new Error('Recovery snapshot mismatch.');
      } finally { copy.close(); }
      output.id = entry.id;
      output.sha256 = entry.sha256;
    }
    if (version() !== before) throw new Error('Legacy database changed. Recheck drain.');
    console.log(JSON.stringify(output));
  } finally { db.close(); }
`);

// Only the real release controller owns the final lock, seal and timeout.
const bytes = await bundle(`
  import { standby } from './server/src/release-snapshot.ts';
  const port = Number(process.env.PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid service port.');
  const db = new DatabaseSync(database, { readOnly: true });
  try { inspect(db); } finally { db.close(); }
  await standby(database, environment, runtime, port);
`);
const digest = createHash('sha256').update(bytes).digest('hex');
const file = '/var/data/.airport-chaos-handoff/holder.mjs';
// POSIX shell. No cwd changes, no secret expansion, no generic old-app fallback.
// Configuration may be changed while the health-only holder is still serving.
const command = [
  'set -eu',
  'test "$RENDER" = true',
  'test "$RENDER_SERVICE_ID" = srv-dahokh1594qs73ftqjdg',
  'test "$RENDER_GIT_BRANCH" = main',
  'test "${IS_PULL_REQUEST-false}" = false',
  'test "$NODE_ENV" = production',
  'test "$AIRPORT_CHAOS_PROFILE_DB" = /var/data/player-profiles.sqlite',
  `test "$AIRPORT_CHAOS_WEB_ORIGIN" = "${PRODUCTION_BACKEND_ORIGIN}"`,
  `case "$RENDER_GIT_COMMIT" in ${outgoing}) test "$(sha256sum ${file})" = "${digest}  ${file}"`,
  `exec node --input-type=module -e 'import "${file}"' ;; ${candidate}) test "$AIRPORT_CHAOS_SKY_TOKEN_COMMERCE_ENABLED" = false`,
  'test "$AIRPORT_CHAOS_SKY_TOKEN_LIVE_ENABLED" = false',
  'test "${AIRPORT_CHAOS_MAX_ACTIVE_PLAYERS-6}" = 6',
  'test "${REDSPEAR_TESTER_CODE_HASH+x}" != x',
  'exec npm start ;; *) exit 1 ;; esac',
].join('; ');
mkdirSync(dir, { mode: 0o700 });
for (const [name, data] of [['holder.mjs', bytes], ['legacy.mjs', legacy],
  ['start.txt', command + '\n'], ['sha256', digest + '  holder.mjs\n']])
  writeFileSync(join(dir, name), data, { flag: 'wx', mode: 0o600, flush: true });
console.log({ outgoing, source, candidate, digest });
