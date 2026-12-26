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
  const ids = {}, listeners = {}, screenButtons = {};
  for (const [all, id] of markup.matchAll(/<\w+\b[^>]*?\sid="([\w-]+)"[^>]*>/g)) {
    assert.ok(!ids[id], 'two elements are called ' + id);
    ids[id] = element(/\shidden(?=[\s>])/.test(all));
    ids[id].id = id;
  }
  let now = 0, timers = [], frames = [];
  const later = (fn, ms, every) => { const t = { at: now + ms, fn, every }; timers.push(t); return t; };
  const drop = t => { timers = timers.filter(x => x !== t); };
  const document = {
    hidden: false, referrer, documentElement: element(), body: element(), activeElement: null,
    getElementById: id => ids[id] || null, querySelectorAll: () => [],
    createElement: () => element(), createTextNode: text => ({ textContent: text }),
    addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
    dispatchEvent(e) { (listeners[e.type] || []).forEach(fn => fn(e)); }
  };
  // Associate menu buttons with their actual screen and track keyboard focus.
  for (const [section, , id] of markup.matchAll(/(<section id="([^"]+Screen)"[\s\S]*?<\/section>)/g)) {
    screenButtons[id] = [...section.matchAll(/<button[^>]*id="([^"]+)"/g)].map(m => ids[m[1]]);
  }
  for (const [id, node] of Object.entries(ids)) {
    node.focus = () => { document.activeElement = node; };
    node.contains = child => (screenButtons[id] || []).includes(child);
    node.querySelectorAll = () => (screenButtons[id] || []).filter(button => !button.disabled);
  }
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
    click(id) { assert.ok(ids[id], id); if (!ids[id].disabled) { ids[id].focus(); ids[id].fire('click'); } },
    key(key, target = {}, options = {}) {
      let prevented = false;
      listeners.keydown.forEach(fn => fn({ key, target, preventDefault() { prevented = true; }, ...options }));
      return prevented;
    },
    frame(ms) { const fn = frames.shift(); assert.ok(fn, 'a frame is scheduled'); now += ms; fn(now); },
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

  // Own records come from the save. Nothing asks for a name or keeps one on the
  // device, and what older versions kept is removed.
  g.click('overRecordsBtn');
  assert.match(g.ids.recordsStats.textContent, /800BEST/);
  assert.match(g.ids.recentList.textContent, /No runs yet/);
  assert.deepEqual(Object.keys(open({ storage: { booha_blocks_lb_v2: '[]', booha_blocks_name: 'x', other: '1' } }).storage), ['other']);
  assert.doesNotMatch(markup, /<input|SCOREBOARD/);
  g.click('recordsBackBtn');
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

  // The same weekly occurrence must still be open when the countdown ends,
  // when resuming, during a live run, and before a score is submitted.
  g = open(); g.click('startBtn');
  g.box.BoohaAdventure.unlocks.isBonusGameUnlocked = () => false;
  await g.wait(2600);
  assert.equal(g.run('gameStarted'), false);
  assert.equal(g.box.location.reloads, 1);

  g = open(); await g.start(); g.click('pauseBtn');
  g.box.BoohaAdventure.unlocks.isBonusGameUnlocked = () => false;
  g.click('resumeBtn');
  assert.equal(g.run('gameStarted'), false);
  assert.equal(g.box.location.reloads, 1);

  g = open();
  let week = 'week-a';
  g.box.CALENDAR = { getCurrentCurriculumWeek: () => ({}), getCurriculumWeekOccurrenceKey: () => week };
  g.box.BoohaAdventure.save = { load: () => ({ meta: { lastWeeklyKey: week } }) };
  await g.start();
  week = 'week-b'; // even if the student has already unlocked the new week
  g.frame(1000);
  assert.equal(g.run('gameStarted'), false);
  assert.equal(g.box.location.reloads, 1);

  g = open(); await g.start();
  let submissions = 0;
  g.document.addEventListener('booha:gameEnd', () => submissions++);
  g.box.BoohaAdventure.unlocks.isBonusGameUnlocked = () => false;
  g.run('score=700;linesTotal=7;triggerGameOver()');
  assert.equal(submissions, 0);
  assert.equal(g.box.location.reloads, 1);

  // Pointer capture belongs to the finger which began the hold. Another
  // finger on the same control cannot end that hold or steal its capture.
  g = open(); await g.start(); g.run('piece.col=5;piece.row=5');
  const left = g.ids.moveLeftBtn, captures = [];
  left.setPointerCapture = id => captures.push(id);
  const finger = pointerId => ({ button: 0, pointerId, preventDefault: noop, stopPropagation: noop });
  left.fire('pointerdown', finger(1));
  left.fire('pointerdown', finger(2));
  left.fire('pointerup', finger(2));
  left.fire('pointercancel', finger(2));
  left.fire('lostpointercapture', finger(2));
  await g.wait(200);
  assert.ok(g.run('piece.col') < 4, 'the first finger continues repeating');
  assert.deepEqual(captures, [1]);
  left.fire('pointerup', finger(1));
  const stoppedAt = g.run('piece.col');
  await g.wait(200);
  assert.equal(g.run('piece.col'), stoppedAt, 'the owning finger stops the hold');

  // Menus disable and hide the game controls from assistive technology.
  // Closing a cover restores its originating button, and Tab wraps inside it.
  g = open();
  assert.equal(g.document.activeElement, g.ids.startBtn);
  assert.equal(g.ids.blockGameShell.inert, true);
  assert.equal(g.ids.pauseBtn.disabled, true);
  g.click('homeRecordsBtn');
  assert.equal(g.document.activeElement, g.ids.recordsBackBtn);
  g.key('Escape');
  assert.equal(g.document.activeElement, g.ids.homeRecordsBtn);
  await g.start();
  assert.equal(g.ids.blockGameShell.inert, false);
  assert.equal(g.ids.pauseBtn.disabled, false);
  assert.equal(g.document.activeElement, g.ids.game);
  g.click('pauseBtn'); g.click('pauseHelpBtn');
  assert.equal(g.ids.blockGameShell.inert, true);
  assert.equal(g.ids.hardDropBtn.disabled, true);
  assert.equal(g.document.activeElement, g.ids.helpCloseBtn);
  g.key('Escape');
  assert.equal(g.document.activeElement, g.ids.pauseHelpBtn);
  g.ids.pauseExitBtn.focus();
  assert.ok(g.key('Tab'));
  assert.equal(g.document.activeElement, g.ids.resumeBtn);
  assert.ok(g.key('Tab', {}, { shiftKey: true }));
  assert.equal(g.document.activeElement, g.ids.pauseExitBtn);
  g.click('resumeBtn');
  assert.equal(g.document.activeElement, g.ids.game);

  assert.match(markup, /HARD DROP \/ Space: land now/);
  assert.match(markup, /2x \/ 3x: double \/ triple points \(45 sec\)/);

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
  console.log('Arcade menus, Booha Blocks: start, countdown, Pause, game over, questions, records, sound and exits passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
