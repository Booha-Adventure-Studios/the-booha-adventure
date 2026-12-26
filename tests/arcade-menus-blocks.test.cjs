#!/usr/bin/env node
'use strict';
// Booha Blocks' screens, played through the real page markup and all its scripts.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ROOT = path.resolve(__dirname, '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const page = read('booha_blocks.html');
const markup = page.slice(page.indexOf('<body>'));
const scripts = [...page.matchAll(/src="\.\/(js\/(?:blocks-[^"]+|arcade-menu)\.js)"/g)].map(m => m[1]);
const noop = () => {};

const ctx = new Proxy({}, { get: (t, k) => t[k] ?? ({ measureText: s => ({ width: String(s).length * 20 }), createLinearGradient: () => ({ addColorStop: noop }) }[k] || noop) });
function element(hidden = false) {
  const classes = new Set(), handlers = {};
  return {
    hidden, attributes: {}, children: [], text: '', dataset: {}, style: { setProperty: noop }, value: '', disabled: false, width: 300, height: 600,
    classList: { add: c => classes.add(c), remove: c => classes.delete(c), contains: c => classes.has(c), toggle: (c, on) => { if (on) classes.add(c); else classes.delete(c); } },
    getContext: () => ctx,
    setAttribute(k, v) { this.attributes[k] = v; },
    addEventListener(type, fn) { (handlers[type] ||= []).push(fn); },
    fire(type, event = {}) { (handlers[type] || []).forEach(fn => fn(event)); },
    append(...kids) { this.children.push(...kids); },
    replaceChildren(...kids) { this.text = ''; this.children = kids; },
    focus: noop,
    set textContent(v) { this.text = String(v); this.children = []; },
    get textContent() { return this.text + this.children.map(k => k.textContent).join(''); }
  };
}

function open({ storage = {}, entry = {}, referrer = '' } = {}) {
  const ids = {}, listeners = {};
  for (const [all, id] of markup.matchAll(/<\w+\b[^>]*?\sid="([\w-]+)"[^>]*>/g)) {
    assert.ok(!ids[id], 'two elements are called ' + id);
    ids[id] = element(/\shidden(?=[\s>])/.test(all));
  }
  let now = 0, timers = [], frames = [];
  const later = (fn, ms, every) => { const t = { at: now + ms, fn, every }; timers.push(t); return t; };
  const drop = t => { timers = timers.filter(x => x !== t); };
  const document = {
    hidden: false, referrer, documentElement: element(), body: element(),
    getElementById: id => ids[id] || null, querySelectorAll: () => [],
    createElement: () => element(), createTextNode: text => ({ textContent: text }),
    addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
    dispatchEvent(e) { (listeners[e.type] || []).forEach(fn => fn(e)); }
  };
  const box = {
    document, console, location: { href: 'here', reloads: 0, reload() { this.reloads++; } }, performance: { now: () => now }, matchMedia: () => ({ matches: true }),
    localStorage: { getItem: k => k in storage ? storage[k] : null, setItem(k, v) { storage[k] = v; }, removeItem(k) { delete storage[k]; } },
    CustomEvent: class { constructor(type, o) { this.type = type; this.detail = o.detail; } },
    requestAnimationFrame: fn => frames.push(fn), cancelAnimationFrame: noop,
    setTimeout: (fn, ms) => later(fn, ms), setInterval: (fn, ms) => later(fn, ms, ms), clearTimeout: drop, clearInterval: drop,
    addEventListener: noop, BoohaAdventure: { unlocks: { isBonusGameUnlocked: () => true }, scores: { getEntry: () => entry, getHighScore: () => entry.highScore || 0 } }
  };
  box.window = box;
  vm.createContext(box);
  scripts.forEach(file => vm.runInContext(read(file), box, { filename: file }));
  const run = code => vm.runInContext(code, box);
  assert.equal(run('blockScreen'), null, 'nothing shows before the save is ready');
  document.dispatchEvent({ type: 'booha:ready' });
  const g = {
    ids, storage, run, document, box,
    click(id) { assert.ok(ids[id], id); if (!ids[id].disabled) ids[id].fire('click'); },
    key(key, target = {}) { listeners.keydown.forEach(fn => fn({ key, target, preventDefault: noop })); },
    async wait(ms) {
      const end = now + ms;
      for (;;) {
        const next = timers.filter(t => t.at <= end).sort((a, b) => a.at - b.at)[0];
        if (!next) break;
        now = next.at;
        if (next.every) next.at += next.every; else drop(next);
        next.fn();
        await null; await null; await null;
      }
      now = end;
      await new Promise(setImmediate);
    },
    async start(id = 'startBtn') { this.click(id); await this.wait(2600); },
    die(points) { run(`score=${points};linesTotal=9;triggerGameOver();finalizeGameOver()`); },
    title: id => ids[id].attributes['aria-label'],
    showing: () => Object.keys(ids).filter(id => /Screen$/.test(id) && !ids[id].hidden).join()
  };
  return g;
}

(async () => {
  // Start: a new player sees no zeros. The countdown runs over an empty board.
  let g = open();
  assert.equal(g.showing(), 'homeScreen');
  assert.equal(g.title('homeTitle'), 'BOOHA BLOCKS');
  assert.ok(g.ids.homeStats.hidden);
  g.key('p');
  assert.equal(g.showing(), 'homeScreen', 'P does nothing on the start screen');
  g.click('homeHelpBtn'); assert.equal(g.showing(), 'helpScreen');
  g.click('helpCloseBtn'); assert.equal(g.showing(), 'homeScreen');
  g.click('startBtn');
  assert.equal(g.showing(), 'countScreen');
  assert.equal(g.title('countNumber'), '3');
  g.click('startBtn');                                   // a second tap changes nothing
  await g.wait(700); assert.equal(g.title('countNumber'), '2');
  assert.equal(g.run('gameStarted'), false);
  await g.wait(2000);
  assert.equal(g.showing(), '');
  assert.equal(g.run('gameStarted&&!isPaused'), true);

  // Pause, How to Play from Pause, and back.
  g.run('score=500;linesTotal=7');
  g.click('pauseBtn');
  assert.equal(g.showing(), 'pauseScreen');
  assert.equal(g.run('isPaused'), true);
  assert.match(g.ids.pauseStats.textContent, /500SCORE.*7LINES/);
  g.click('pauseHelpBtn'); g.key('Escape');
  assert.equal(g.showing(), 'pauseScreen', 'Escape closes How to Play, not the pause');
  assert.equal(g.run('isPaused'), true);

  // A score is never thrown away without asking.
  g.click('restartBtn'); assert.equal(g.showing(), 'askScreen');
  g.click('askNoBtn'); assert.equal(g.showing(), 'pauseScreen');
  assert.equal(g.run('score'), 500);
  g.click('pauseExitBtn'); assert.equal(g.showing(), 'askScreen');
  assert.equal(g.box.location.href, 'here');
  g.click('askNoBtn'); g.click('resumeBtn');
  assert.equal(g.run('isPaused'), false);
  g.key('P'); assert.equal(g.run('isPaused'), true); g.key('P'); assert.equal(g.run('isPaused'), false);
  g.document.hidden = true; g.document.dispatchEvent({ type: 'visibilitychange' }); g.document.hidden = false;
  assert.equal(g.showing(), 'pauseScreen', 'leaving the app pauses');
  g.click('restartBtn'); g.click('askYesBtn');
  assert.equal(g.showing(), 'countScreen');
  await g.wait(2600);
  assert.equal(g.run('score'), 0);
  assert.equal(g.run('gameStarted&&!isPaused'), true);
  g.click('pauseBtn'); g.click('pauseExitBtn');          // nothing to lose: no question
  assert.equal(g.box.location.href, 'karasuki.html?room=room_02');

  // Game over sleeps for a moment, then goes straight into the next run.
  g = open({ entry: { highScore: 800, bestLines: 6, attempts: 4 }, referrer: 'https://x.test/a/adventure-profile.html' });
  assert.match(g.ids.homeStats.textContent, /800BEST.*6LINES/);
  await g.start();
  g.die(600);
  assert.equal(g.showing(), 'overScreen');
  assert.equal(g.title('overTitle'), 'BOO... HOO');
  assert.match(g.ids.overStats.textContent, /600SCORE.*800BEST/);
  g.click('againBtn'); g.click('overExitBtn');
  assert.equal(g.showing(), 'overScreen', 'a finger still dropping blocks skips nothing');
  assert.equal(g.box.location.href, 'here');
  g.key('p'); assert.equal(g.showing(), 'overScreen');
  await g.wait(1000);
  await g.start('againBtn');
  assert.equal(g.showing(), '');
  assert.equal(g.run('gameStarted&&!isGameOver&&score===0'), true);
  g.die(1200);
  assert.equal(g.title('overTitle'), 'NEW BEST!');
  await g.wait(1000);

  // A name is optional, typed fresh, saved once a run, and stays on the device.
  g.click('overNameBtn');
  assert.equal(g.showing(), 'nameScreen');
  assert.equal(g.ids.nameInput.value, '');
  g.key('p', { tagName: 'INPUT' });
  assert.equal(g.showing(), 'nameScreen', 'typing a p closes nothing');
  g.ids.nameInput.value = '<b>Sakura</b>';
  g.click('nameOkBtn');
  assert.equal(g.showing(), 'boardScreen');
  assert.match(g.ids.boardList.textContent, /1,200<b>Sakura<\/b>/, 'names are text, never markup');
  g.click('boardBackBtn'); assert.equal(g.showing(), 'overScreen');
  g.click('overNameBtn'); assert.equal(g.showing(), 'overScreen');
  assert.equal(g.run('getBoard().length'), 1);

  // Own records come from the save, never from the device scoreboard.
  g.click('overRecordsBtn');
  assert.match(g.ids.recordsStats.textContent, /800BEST/);
  assert.match(g.ids.recentList.textContent, /No runs yet/);
  g.click('boardBtn'); g.click('boardResetBtn');
  assert.equal(g.showing(), 'askScreen');
  g.click('askNoBtn'); assert.equal(g.run('getBoard().length'), 1);
  g.click('boardResetBtn'); g.click('askYesBtn');
  assert.equal(g.showing(), 'boardScreen');
  assert.equal(g.run('getBoard().length'), 0);
  assert.match(g.ids.boardList.textContent, /No names yet/);
  g.click('boardBackBtn'); g.click('recordsBackBtn');
  assert.equal(g.showing(), 'overScreen');
  g.click('overExitBtn');
  assert.equal(g.box.location.href, 'adventure-profile.html#arcade', 'back to where the player came from');

  g = open({ entry: { highScore: 200, attempts: 1, recentRuns: [{ score: 200, lines: 2, level: 1, time: 65000 }] } });
  g.click('homeRecordsBtn');
  assert.match(g.ids.recentList.textContent, /2002 LINESLV 1 ・ 1:05/);
  g.click('recordsBackBtn');

  // A page left open past the weekly reset can't start another run.
  g = open();
  g.box.CALENDAR = { getCurrentCurriculumWeek: () => ({}), getCurriculumWeekOccurrenceKey: () => 'new-week' };
  g.box.BoohaAdventure.save = { load: () => ({ meta: { lastWeeklyKey: 'old-week' } }) };
  g.click('startBtn');
  assert.equal(g.showing(), 'homeScreen');
  assert.equal(g.box.location.reloads, 1);
  g.box.BoohaAdventure.save.load = () => ({ meta: { lastWeeklyKey: 'new-week' } });
  await g.start();
  assert.equal(g.run('gameStarted'), true);
  const col = g.run('piece.col');
  g.ids.moveLeftBtn.fire('pointerdown', { button: 2, preventDefault: noop, stopPropagation: noop });
  assert.equal(g.run('piece.col'), col, 'a right click moves nothing');
  g.ids.moveLeftBtn.fire('pointerdown', { button: 0, preventDefault: noop, stopPropagation: noop });
  assert.equal(g.run('piece.col'), col - 1);

  // One sound button for music and effects, remembered next time.
  g.click('homeSoundBtn');
  assert.equal(g.run('blockAudioLevels.music+blockAudioLevels.effects'), 0);
  g = open({ storage: g.storage });
  assert.equal(g.run('blockAudioLevels.music+blockAudioLevels.effects'), 0);
  assert.ok(g.ids.homeSoundBtn.classList.contains('is-off'));
  assert.match(g.ids.pauseSoundBtn.textContent, /^SOUND OFF/);
  g.click('homeSoundBtn');
  assert.equal(g.run('blockAudioLevels.music+blockAudioLevels.effects'), 2);

  // The shared Japanese font holds kana and only a few kanji.
  const strip = s => s.replace(/<!--[\s\S]*?-->/g, '');
  assert.doesNotMatch(strip(markup) + read('js/blocks-menu.js'), /[\u4e00-\u9fff]/, 'kana only in the menus');
  assert.doesNotMatch(page + read('theme/blocks.css'), /googleapis|Cinzel|Space Mono/);
  for (const file of ['theme/arcade-menu.css', 'js/arcade-menu.js', 'js/blocks-menu.js']) assert.ok(read('sw.js').includes(`\${BASE}/${file}`), file + ' is kept for offline play');
  // iPads too old for these would lose the layout.
  assert.doesNotMatch(read('theme/arcade-menu.css') + read('theme/blocks.css'), /:has\(|color-mix\(/);
  console.log('Arcade menus, Booha Blocks: start, countdown, Pause, game over, questions, names, records, sound and exits passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
