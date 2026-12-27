#!/usr/bin/env node
'use strict';

// Seasonal art caches in sw.js: one cache per look (assets/img/seasonal/<look>/),
// SEASONAL_KEEP deletes every other look, current seasonal caches survive an
// app update while an older version of a look is removed, files cached under
// the old folder names are cleared from the asset cache, and CACHE_URLS sends
// seasonal files to their look's cache.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const loadClassicScript = require('./helpers/load-classic-script.cjs');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const ORIGIN = 'https://example.test';
const BASE = '/the-booha-adventure';

function makeCaches() {
  const store = new Map();   // name -> Map(url -> response)
  const keyOf = request => (typeof request === 'string' ? new URL(request, ORIGIN).href : request.url);
  const open = async name => {
    if (!store.has(name)) store.set(name, new Map());
    const entries = store.get(name);
    return {
      match: async request => entries.get(keyOf(request)),
      put: async (request, response) => { entries.set(keyOf(request), response); },
      keys: async () => [...entries.keys()].map(url => ({ url })),
      delete: async request => entries.delete(keyOf(request)),
    };
  };
  return {
    store,
    api: {
      open,
      keys: async () => [...store.keys()],
      delete: async name => store.delete(name),
      match: async request => {
        for (const entries of store.values()) {
          const hit = entries.get(keyOf(request));
          if (hit) return hit;
        }
        return undefined;
      },
    },
  };
}

function loadWorker() {
  const listeners = {};
  const caches = makeCaches();
  const fetched = [];
  const net = { offline: false };
  const response = url => ({ ok: true, url, clone() { return this; } });
  const self = {
    addEventListener: (type, fn) => { listeners[type] = fn; },
    skipWaiting: () => Promise.resolve(),
    clients: { claim: () => Promise.resolve() },
    location: { href: `${ORIGIN}${BASE}/sw.js`, origin: ORIGIN },
  };
  const context = {
    self, caches: caches.api, console: { log() {}, warn() {} },
    location: self.location, URL, Response: class { constructor(body, init) { this.body = body; this.status = init?.status; } },
    fetch: async request => {
      const url = typeof request === 'string' ? request : request.url;
      fetched.push(url);
      if (net.offline) throw new TypeError('offline');
      return response(url);
    },
    Promise, Set, Map, Object, Array, RegExp, String,
  };
  vm.createContext(context);
  vm.runInContext(source, context, { filename: 'sw.js' });
  const until = async event => { await event.done; };
  return {
    caches, fetched, context, net,
    async message(data) {
      const event = { data, waitUntil(p) { this.done = p; } };
      listeners.message(event);
      await until(event);
    },
    async activate() {
      const event = { waitUntil(p) { this.done = p; } };
      listeners.activate(event);
      await until(event);
    },
    async get(urlPath) {
      const url = `${ORIGIN}${urlPath}`;
      const request = { url, method: 'GET', headers: { get: () => '' } };
      let responded = null;
      listeners.fetch({ request, respondWith(p) { responded = p; } });
      return responded ? await responded : null;
    },
  };
}

(async () => {
  const sw = loadWorker();
  const names = () => [...sw.caches.store.keys()].sort();
  const seasonalNames = () => names().filter(name => name.startsWith('booha-seasonal-'));

  // A request lands in its look's cache, never the general asset cache.
  await sw.get(`${BASE}/assets/img/seasonal/christmas/karasuki/room_02.webp`);
  await sw.get(`${BASE}/assets/img/seasonal/new-year/karasuki/room_01.webp`);
  await sw.get(`${BASE}/assets/img/seasonal/winter/hub/maze.webp`);
  assert.deepStrictEqual(seasonalNames(), ['booha-seasonal-christmas-v1', 'booha-seasonal-new-year-v1', 'booha-seasonal-winter-v1']);
  const assetCache = names().find(name => name.startsWith('booha-assets-'));
  assert.ok(!assetCache || ![...sw.caches.store.get(assetCache).keys()].some(url => url.includes('/seasonal/')),
    'seasonal files never go into the asset cache');

  // Cache-first: a second request is served from the look's cache.
  const before = sw.fetched.length;
  await sw.get(`${BASE}/assets/img/seasonal/christmas/karasuki/room_02.webp`);
  assert.strictEqual(sw.fetched.length, before, 'a cached seasonal file is not fetched again');

  // SEASONAL_KEEP keeps only today's looks.
  await sw.message({ type: 'SEASONAL_KEEP', looks: ['winter'] });
  assert.deepStrictEqual(seasonalNames(), ['booha-seasonal-winter-v1'], 'other looks are deleted');
  await sw.message({ type: 'SEASONAL_KEEP', looks: 'winter' });
  assert.deepStrictEqual(seasonalNames(), ['booha-seasonal-winter-v1'], 'a malformed message deletes nothing');
  await sw.message({ type: 'SEASONAL_KEEP', looks: [] });
  assert.deepStrictEqual(seasonalNames(), [], 'back to the default season: every look goes');

  // An app update keeps current seasonal caches, removes old versions, and
  // clears seasonal files the asset cache still holds from the old folders.
  const assetName = vm.runInContext('ASSET_CACHE', sw.context);
  const assets = await sw.caches.api.open(assetName);
  await assets.put(`${ORIGIN}${BASE}/assets/img/seasonal/lights/karasuki/room_03.webp`, { ok: true });
  await assets.put(`${ORIGIN}${BASE}/assets/img/karasuki/room_03.webp`, { ok: true });
  await sw.caches.api.open('booha-seasonal-christmas-v1');
  await sw.caches.api.open('booha-seasonal-winter-v0');
  await sw.activate();
  assert.deepStrictEqual(seasonalNames(), ['booha-seasonal-christmas-v1'], 'current kept, old version removed');
  const assetUrls = [...sw.caches.store.get(assetName).keys()];
  assert.ok(!assetUrls.some(url => url.includes('/seasonal/')), 'old-folder seasonal files leave the asset cache');
  assert.ok(assetUrls.some(url => url.endsWith('/assets/img/karasuki/room_03.webp')), 'default art stays');

  // CACHE_URLS sends seasonal files to their look's cache.
  await sw.message({ type: 'CACHE_URLS', payload: [
    `${BASE}/assets/img/seasonal/winter/karasuki/room_05.webp`,
    `${BASE}/assets/img/karasuki/room_05.webp`,
  ] });
  assert.ok([...sw.caches.store.get('booha-seasonal-winter-v1').keys()].some(url => url.endsWith('/winter/karasuki/room_05.webp')));
  assert.ok([...sw.caches.store.get(assetName).keys()].some(url => url.endsWith('/assets/img/karasuki/room_05.webp')));

  // Intro pictures: seasonal looks join their season's cache; default
  // pictures and audio cues stay in the asset cache, and activation clears
  // seasonal intro pictures cached there before this change.
  {
    const iw = loadWorker();
    await iw.get(`${BASE}/assets/intro/christmas/millersburg.webp`);
    await iw.get(`${BASE}/assets/intro/new-year/akiya.webp`);
    await iw.get(`${BASE}/assets/intro/default/hub.webp`);
    await iw.get(`${BASE}/assets/intro/audio/karasuki.m4a`);
    const store = iw.caches.store;
    const inCache = (name, end) => [...(store.get(name) || new Map()).keys()].some(url => url.endsWith(end));
    const introAssets = vm.runInContext('ASSET_CACHE', iw.context);
    assert.ok(inCache('booha-seasonal-christmas-v1', '/assets/intro/christmas/millersburg.webp'), 'a Christmas intro picture joins the Christmas cache');
    assert.ok(inCache('booha-seasonal-new-year-v1', '/assets/intro/new-year/akiya.webp'));
    assert.ok(inCache(introAssets, '/assets/intro/default/hub.webp'), 'default intro pictures stay in the asset cache');
    assert.ok(inCache(introAssets, '/assets/intro/audio/karasuki.m4a'), 'intro audio cues stay in the asset cache');
    await iw.message({ type: 'SEASONAL_KEEP', looks: ['winter'] });
    assert.ok(!store.has('booha-seasonal-christmas-v1'), 'the Christmas intro pictures go with their season');
    assert.ok(inCache(introAssets, '/assets/intro/default/hub.webp') && inCache(introAssets, '/assets/intro/audio/karasuki.m4a'),
      'trimming seasons never touches default pictures or audio');
    const ac = await iw.caches.api.open(introAssets);
    await ac.put(`${ORIGIN}${BASE}/assets/intro/winter/hub.webp`, { ok: true });
    await iw.activate();
    assert.ok(!inCache(introAssets, '/assets/intro/winter/hub.webp'), 'seasonal intro pictures leave the asset cache');
    assert.ok(inCache('booha-seasonal-winter-v1', '/assets/intro/winter/hub.webp'), '...into their season\'s cache');
    assert.ok(inCache(introAssets, '/assets/intro/default/hub.webp') && inCache(introAssets, '/assets/intro/audio/karasuki.m4a'));
  }

  // The update moves what a device already had: the same picture is still
  // served offline right after activation, from its season's cache.
  {
    const mw = loadWorker();
    const assetName = vm.runInContext('ASSET_CACHE', mw.context);
    const assets = await mw.caches.api.open(assetName);
    const had = { ok: true, marker: 'cached-before-the-update', clone() { return this; } };
    const room = { ok: true, marker: 'room-before', clone() { return this; } };
    const already = { ok: true, marker: 'already-in-look-cache', clone() { return this; } };
    await assets.put(`${ORIGIN}${BASE}/assets/intro/christmas/hub.webp`, had);
    await assets.put(`${ORIGIN}${BASE}/assets/img/seasonal/christmas/karasuki/room_02.webp`, room);
    await assets.put(`${ORIGIN}${BASE}/assets/img/seasonal/winter/hub/maze.webp`, { ok: true, marker: 'older', clone() { return this; } });
    await (await mw.caches.api.open('booha-seasonal-winter-v1')).put(`${ORIGIN}${BASE}/assets/img/seasonal/winter/hub/maze.webp`, already);
    await assets.put(`${ORIGIN}${BASE}/assets/img/seasonal/snow/hub/maze.webp`, { ok: true, clone() { return this; } });
    await mw.activate();
    mw.net.offline = true;
    const before = mw.fetched.length;
    assert.strictEqual((await mw.get(`${BASE}/assets/intro/christmas/hub.webp`)).marker, 'cached-before-the-update',
      'an intro picture the device had still works offline after the update');
    assert.strictEqual((await mw.get(`${BASE}/assets/img/seasonal/christmas/karasuki/room_02.webp`)).marker, 'room-before');
    assert.strictEqual((await mw.get(`${BASE}/assets/img/seasonal/winter/hub/maze.webp`)).marker, 'already-in-look-cache',
      'a copy already in the look cache is kept, not overwritten');
    assert.strictEqual(mw.fetched.length, before, 'served from cache, no network');
    const assetUrls = [...mw.caches.store.get(assetName).keys()];
    assert.ok(!assetUrls.some(url => url.includes('/seasonal/') || /\/assets\/intro\/(christmas|new-year|winter)\//.test(url)),
      'nothing seasonal is left in the asset cache');
    assert.ok(![...mw.caches.store.keys()].some(name => name.includes('snow')), 'retired folder names get no cache; they are only removed');
    // Normal trimming then removes looks not in use.
    await mw.message({ type: 'SEASONAL_KEEP', looks: ['winter'] });
    assert.strictEqual((await mw.get(`${BASE}/assets/intro/christmas/hub.webp`)).status, 503, 'after its season ends, offline it is gone');
  }

  // Every look the art uses has a cache version.
  const seasonal = loadClassicScript(path.join(ROOT, 'js/core/seasonal-backgrounds.js'));
  const versions = vm.runInContext('Object.keys(SEASONAL_ART_VERSIONS)', sw.context);
  assert.deepStrictEqual([...versions].sort(), [...seasonal.LOOK_NAMES].sort(), 'each look has a cache version in sw.js');

  console.log('Seasonal caches passed: one cache per look (rooms and seasonal intro pictures), cache-first, SEASONAL_KEEP trims, updates keep current looks, seasonal files moved out of the asset cache on update (still served offline), retired folders dropped, default intro pictures and audio untouched, CACHE_URLS routing.');
})().catch(err => { console.error(err); process.exit(1); });
