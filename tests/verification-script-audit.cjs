#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(ROOT, 'verify.sh'), 'utf8');

assert.strictEqual(source.split('\n', 1)[0], '#!/usr/bin/env bash', 'verify.sh must begin with its shebang');
// ./verify.sh must run directly (a file rewrite can drop the bit; restore with chmod +x verify.sh).
if (process.platform !== 'win32') {
  assert((fs.statSync(path.join(__dirname, '..', 'verify.sh')).mode & 0o111) !== 0, 'verify.sh must be executable (chmod +x verify.sh)');
}
assert.match(source, /allowed_empty_json\(\)/, 'verify.sh must define an explicit empty-JSON whitelist');
assert.match(source, /allowed_empty_json\(\) \{/, 'empty JSON files must go through the explicit whitelist');
assert.ok(!/data\/core-games\.json|data\/maze\.json/.test(source), 'the removed empty placeholders are no longer whitelisted');
assert.match(source, /unexpected empty JSON:/, 'unexpected empty JSON files must fail verification');
assert.doesNotMatch(source, /wc -c < "\$f"\)" -le 2/, 'empty JSON handling must not rely on a size-only shortcut');
assert.match(source, /cache_warnings=\$\(node tools\/cache-bump-check\.cjs\)/, 'verify.sh must run the cache-routing check');
const { loadWorker, replacedFiles, cacheWarnings } = require('../tools/cache-bump-check.cjs');
const workerSource = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const worker = loadWorker(workerSource);

assert.deepStrictEqual(cacheWarnings([
  'index.html', 'akiya.html', 'theme/blocks.css', 'js/blocks-main.js',
  'content/talk_time/news.json', 'content/pb/january/juku.json',
  'tests/verification-manifest.json', 'tests/file-size-budget.json',
  'tools/example.json', '_drafts/room.webp', 'assets/.gitkeep',
  'assets/img/profile/medal-warm-up.webp',
], worker, worker), [], 'network-first, revisioned profile art, and repository-only paths need no cache bump');

const deck = 'content/pb/january/sentences.json';
const asset = 'assets/img/akiya/room.webp';
const audio = 'assets/audio/door.mp3';
const seasonal = 'assets/img/seasonal/winter/hub/maze.webp';
const intro = 'assets/intro/christmas/talk-time-house.webp';
const changed = [deck, asset, audio, seasonal, intro, asset];
const warnings = cacheWarnings(changed, worker, worker);
assert.strictEqual(warnings.length, 4, 'decks, general assets, and the two seasonal looks have independent cache versions');
assert.ok(warnings.some(warning => warning.startsWith(worker.cacheFor(deck) + ': 1 ')));
assert.ok(warnings.some(warning => warning.startsWith(worker.cacheFor(asset) + ': 2 ') && warning.includes(audio)));
assert.ok(warnings.some(warning => warning.startsWith(worker.cacheFor(seasonal) + ':')));
assert.ok(warnings.some(warning => warning.startsWith(worker.cacheFor(intro) + ':')));
assert.deepStrictEqual(cacheWarnings(['manifest.json'], worker, worker).length, 1);

const assetBumped = loadWorker(workerSource.replace(worker.cacheFor(asset), worker.cacheFor(asset) + '-next'));
assert.strictEqual(cacheWarnings([asset], worker, assetBumped).length, 0, 'an actual asset version change clears its warning');
assert.strictEqual(cacheWarnings([deck, seasonal, intro], worker, assetBumped).length, 3, 'an asset bump cannot clear a deck or seasonal warning');
const deckBumped = loadWorker(workerSource.replace(worker.cacheFor(deck), worker.cacheFor(deck) + '-next'));
assert.strictEqual(cacheWarnings([deck], worker, deckBumped).length, 0);
assert.strictEqual(cacheWarnings([asset], worker, deckBumped).length, 1);
const winterBumped = loadWorker(workerSource.replace(/(winter:\s*)(\d+)/, (_, prefix, version) => prefix + (Number(version) + 1)));
assert.strictEqual(cacheWarnings([seasonal], worker, winterBumped).length, 0, 'a seasonal bump covers only that look');
assert.strictEqual(cacheWarnings([intro, asset], worker, winterBumped).length, 2);
const commentOnly = loadWorker(workerSource + '\n// Unrelated edit');
assert.strictEqual(cacheWarnings([asset], worker, commentOnly).length, 1, 'editing sw.js alone does not count as a version change');

assert.deepStrictEqual(replacedFiles('0\t0\tassets/mode.webp\0-\t-\tassets/a room.webp\0' +
  '2\t1\tcontent/changed.json\0'), ['assets/a room.webp', 'content/changed.json']);
const helper = fs.readFileSync(path.join(ROOT, 'tools/cache-bump-check.cjs'), 'utf8');
assert.match(helper, /'--no-renames', '--numstat', '-z', '--diff-filter=MT', 'HEAD'/,
  'only replacements of existing paths are considered, including renamed files only if they replace an existing URL');
assert.match(source, /MANIFEST_EXTRA_TESTS/, 'verify.sh must retain the manifest extras runner marker');
assert.match(source, /if \[ \$FAIL -gt 0 \]; then/, 'verification failures must produce a non-zero exit');

// Every reporting call must use a helper verify.sh defines (ok / bad / warn).
// An undefined name such as "fail" only prints "command not found": the
// failure is never counted and verify.sh still reports success.
const defined = new Set([...source.matchAll(/^([a-z_]+)\(\)\s*\{/gm)].map(m => m[1]));
['ok', 'bad', 'warn'].forEach(name => assert.ok(defined.has(name), `verify.sh must define ${name}()`));
const REPORTING = ['ok', 'bad', 'warn', 'fail', 'pass', 'error', 'err', 'die', 'success', 'info'];
source.split('\n').forEach((line, i) => {
  const call = line.match(/^\s*([a-z_]+)\s+["']/);
  if (!call || !REPORTING.includes(call[1])) return;
  assert.ok(defined.has(call[1]), `verify.sh line ${i + 1} calls undefined helper "${call[1]}" (use ok, bad or warn)`);
});
const runner = source.match(/^run_node\(\) \{[\s\S]*?^\}/m)?.[0];
assert.ok(runner, 'verification must capture test diagnostics');
const { spawnSync } = require('child_process');
const failedRun = spawnSync('bash', ['-c', runner + '\nrun_node -e "console.error(\'test diagnostic\'); process.exit(7)"'], { encoding:'utf8' });
assert.strictEqual(failedRun.status, 7);
assert.match(failedRun.stdout, /test diagnostic/);
const passedRun = spawnSync('bash', ['-c', runner + '\nrun_node -e "console.log(\'quiet success\')"'], { encoding:'utf8' });
assert.strictEqual(passedRun.status, 0);
assert.strictEqual(passedRun.stdout, '');

console.log('Verification-script hardening audit passed.');
