#!/usr/bin/env node
'use strict';

// Meeting a Wanderer (js/karasuki-meet.js): the first time ever a meeting with
// his story a page at a time, after that he talks where he stands, and a second
// tap opens the story. js/karasuki.js decides which.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const plain = value => JSON.parse(JSON.stringify(value));
const world = read('js/karasuki.js'), meetSource = read('js/karasuki-meet.js');

const box = { window: {} };
vm.createContext(box);
['js/karasuki-wanderer-text.js', 'js/karasuki-wanderer-data.js', 'js/karasuki-meet.js'].forEach(f => vm.runInContext(read(f), box));
const { KarasukiMeet: Meet, KARASUKI_WANDERER_TEXT: TEXT, KARASUKI_WANDERER_DATA: LINES } = box.window;

// ── Pages: English and Japanese side by side, and nothing is lost ────────
assert.deepStrictEqual(plain(Meet.pages('a\n\nb\n\nc', 'x\n\ny')), [{ en: 'a', jp: 'x' }, { en: 'b\nc', jp: 'y' }]);
assert.deepStrictEqual(plain(Meet.pages('a\n\nb', '')), [{ en: 'a', jp: '' }, { en: 'b', jp: '' }]);
for (const d of TEXT.defs) {
  const pages = Meet.pages(d.desc, d.descJP), bare = text => text.replace(/\s/g, '');
  assert.ok(pages.length >= 2, `${d.name}: a story in pages`);
  pages.forEach((p, i) => assert.ok(p.en && p.jp, `${d.name}: page ${i + 1} has both languages`));
  assert.strictEqual(bare(pages.map(p => p.en).join('')), bare(d.desc), `${d.name}: every English word`);
  assert.strictEqual(bare(pages.map(p => p.jp).join('')), bare(d.descJP), `${d.name}: every Japanese word`);
  assert.ok(LINES[d.name] && LINES[d.name].en && LINES[d.name].jp, `${d.name} has something to say`);
}

// ── Who gets what ────────────────────────────────────────────────────────
const cut = (from, to) => world.slice(world.indexOf(from), world.indexOf(to, world.indexOf(from)));
function visitOf(popupKind, extra = {}) {
  const log = [];
  let talking = extra.talking || null;
  const c = {
    MEET: { speaking: () => talking, hush() { talking = null; log.push('hush'); }, speak: o => log.push(`speak${o.hello ? ' hello' : ''}: ${o.en}`) },
    recordWandererVisit: () => { log.push('visit'); return popupKind ? { popupKind } : null; },
    openWandererStory: (w, fresh) => log.push(fresh ? 'meeting' : 'story'), devMet: extra.devMet || new Set(),
    wandererComment: () => ({ en: 'Hi.', jp: 'やあ' }), UtsuFurigana: { sentence: t => t }, state: {}, activeWanderers: [], window: { __devAllWanderers: !!extra.dev },
  };
  vm.createContext(c);
  c.performance = { now: () => now };
  let now = 5000;
  vm.runInContext(cut('  const STORY_WAIT_MS =', '  function openWandererStory('), c);
  const him = Object.assign({ name: 'Robert' }, extra.w);
  (extra.taps || [0]).forEach(later => { now += later; if (c.openWandererPop(him) === false) log.push('walk'); else if (log[log.length - 1].startsWith('speak')) talking = 'Robert'; });
  return log;
}
assert.deepStrictEqual(visitOf('discovery'), ['visit', 'meeting']);
assert.deepStrictEqual(visitOf('return'), ['visit', 'speak hello: Hi.']);
assert.deepStrictEqual(visitOf('story'), ['visit', 'speak: Hi.']);
assert.deepStrictEqual(visitOf('story', { talking: 'Robert' }), ['hush', 'story'], 'a second tap: his story, and not one more visit');
assert.deepStrictEqual(visitOf('story', { taps: [0, 300, 300, 500] }), ['visit', 'speak: Hi.', 'walk', 'walk', 'walk'], 'tapping again at once is for the ground: no story by accident');
assert.deepStrictEqual(visitOf('story', { taps: [0, 300, 900] }), ['visit', 'speak: Hi.', 'walk', 'hush', 'story'], 'a calm second tap opens it');
assert.deepStrictEqual(visitOf('story', { w: { cardMode: 'teaser', cardHost: {} } }), ['visit', 'story'], 'what a card host has to say is not hidden behind a tap');
const devMet = new Set();
assert.deepStrictEqual(visitOf(null, { dev: true, devMet }), ['visit', 'meeting']);
assert.deepStrictEqual(visitOf(null, { dev: true, devMet }), ['visit', 'speak: Hi.'], 'the dev switch shows both');

// ── The world behind it ──────────────────────────────────────────────────
assert.match(world, /if \(w\.cardMode === 'card' \|\| w\.away\) return;/, 'he is not in two places');
assert.match(world, /if \(MEET\) MEET\.hush\(\);\s*refreshWanderersForRoom\(true\);/, 'no bubble follows into the next room');
assert.match(world, /function isWandererPopOpen\(\) \{ return !!\(MEET && MEET\.isOpen\(\)\); \}/);
assert.doesNotMatch(world, /showCelebrationPop|wanderer-pop-overlay/, 'the two stacked popups are gone');
assert.match(meetSource, /aria-modal', 'true'/); assert.match(meetSource, /prefers-reduced-motion:reduce/);
const sounds = read('js/karasuki-music.js');
[...meetSource.matchAll(/sound\(.*?'(\w+)'.*?\)/g)].forEach(m => assert.match(sounds, new RegExp(`\\b${m[1]}: `), `${m[1]} is a sound`));
for (let i = 1; i <= 6; i++) assert.match(sounds, new RegExp(`meet${i}: meet\\(`));
const page = read('karasuki.html'), at = f => page.indexOf(`<script src="js/${f}"></script>`);
assert.ok(at('karasuki-music.js') > 0 && at('karasuki-music.js') < at('karasuki-meet.js') && at('karasuki-meet.js') < at('karasuki.js'), 'script order');

console.log('Karasuki meet passed: 36 stories in matching pages, the right greeting each time, and one of him.');
