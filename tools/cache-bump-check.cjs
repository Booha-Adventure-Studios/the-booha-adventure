#!/usr/bin/env node
'use strict';

// Report replaced URLs whose cache-first cache is still the one in HEAD.
// Run sw.js's own fetch handler with inert strategy helpers so this check
// follows the deployed routing order, exemptions, and per-look cache names.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const ORIGIN = 'https://verify.invalid';
const { VERSIONED: PROFILE_ART } = require('../tests/profile-art-rev-guard.cjs');

function loadWorker(source) {
  let fetchHandler;
  const context = vm.createContext({
    URL,
    location: new URL(ORIGIN),
    self: {
      addEventListener(type, handler) {
        if (type === 'fetch') fetchHandler = handler;
      },
    },
    fetch: async () => null,
  });
  const worker = vm.runInContext(source + `
    cacheFirst = (request, cacheName) => cacheName;
    networkFirst = () => null;
    staleWhileRevalidate = () => null;
    ({ base: BASE, names: [...Object.values(CURRENT_CACHES), ...currentSeasonalCacheNames()] })
  `, context, { filename: 'sw.js' });

  return {
    names: new Set(worker.names),
    cacheFor(file) {
      const pathname = file.split('/').map(encodeURIComponent).join('/');
      // Juku's own bank is always requested with ?juku=1 by juku-config.js.
      // Other curriculum JSON also has ordinary cache-first consumers.
      const query = file.startsWith('content/') && file.endsWith('/juku.json') ? '?juku=1' : '';
      const request = {
        url: `${ORIGIN}${worker.base}/${pathname}${query}`,
        method: 'GET',
        headers: { get: () => null },
      };
      let cacheName = null;
      fetchHandler({ request, respondWith: result => { cacheName = result; } });
      return typeof cacheName === 'string' ? cacheName : null;
    },
  };
}

function replacedFiles(numstat) {
  return numstat.split('\0').filter(Boolean).flatMap(record => {
    const firstTab = record.indexOf('\t');
    const secondTab = record.indexOf('\t', firstTab + 1);
    const added = record.slice(0, firstTab);
    const removed = record.slice(firstTab + 1, secondTab);
    // Mode-only edits have no replacement bytes. Binary edits report '-' twice.
    return added === '0' && removed === '0' ? [] : [record.slice(secondTab + 1)];
  });
}

function isRuntimeFile(file) {
  // Scope to shipped content and asset folders, plus the web app manifest.
  // Test manifests, tools, drafts and other repository bookkeeping aren't fetched.
  return file === 'manifest.json' ||
    (/^(assets|audio|icons|content|data|js|theme|booha-dash\/art)\//.test(file) &&
      !file.split('/').some(part => part.startsWith('.')));
}

function cacheWarnings(files, before, after) {
  const affected = new Map();
  for (const file of files) {
    if (!isRuntimeFile(file)) continue;
    // Profile art has its own URL revision and mandatory manifest guard.
    if (file.startsWith('assets/img/profile/') && PROFILE_ART.test(path.basename(file))) continue;
    const name = after.cacheFor(file);
    if (!name || !before.names.has(name)) continue;
    const paths = affected.get(name) || new Set();
    paths.add(file);
    affected.set(name, paths);
  }
  return [...affected].map(([name, paths]) => {
    const files = [...paths].sort();
    return `${name}: ${files.length} cache-first replacement(s) need a cache version bump (${files.slice(0, 3).join(', ')}${files.length > 3 ? ', …' : ''})`;
  });
}

function main() {
  const git = args => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' });
  // Only paths with changed bytes that already existed at HEAD matter.
  // Added, deleted, renamed-to-new paths and untracked files do not replace a URL.
  const files = replacedFiles(git(['diff', '--no-renames', '--numstat', '-z', '--diff-filter=MT', 'HEAD', '--']));
  if (!files.length) return;
  const before = loadWorker(git(['show', 'HEAD:sw.js']));
  const after = loadWorker(fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8'));
  for (const warning of cacheWarnings(files, before, after)) console.log(warning);
}

if (require.main === module) main();
module.exports = { loadWorker, replacedFiles, cacheWarnings };
