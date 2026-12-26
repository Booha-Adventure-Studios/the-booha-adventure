#!/usr/bin/env node
'use strict';
// Arcade menus, last pass: Feed, Destruction and Invaders. Their pages follow the
// same plan, and Invaders' screens (js/invaders-menu.js) are played through.
// Feed's and Destruction's own pauses are played in their pass tests.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = rel => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
const shared = read('js/arcade-menu.js');

const GAMES = [
  { page: 'booha_invaders.html', css: 'theme/invaders.css', scripts: ['js/invaders-menu.js', 'js/invaders-engine.js'], room: 'room_07', title: 'BOOHA INVADERS', id: 'booha_invaders',
    corner: ['startExitBtn', 'startSoundBtn', 'howToBtn'], pause: ['pauseScreen', 'resumeBtn', 'restartBtn', 'pauseSoundBtn', 'pauseHelpBtn', 'pauseExitBtn'] },
  { page: 'booha_destruction.html', css: 'theme/destruction.css', scripts: ['js/destruction-cards.js', 'js/destruction_1.js'], room: 'room_12', title: 'BOOHA DESTRUCTION', id: 'booha_destruction',
    corner: ['exitBtn', 'homeSoundBtn', 'homeHelpBtn'], pause: ['pauseCard', 'resumeBtn', 'restartBtn', 'pauseRoomsBtn', 'pauseSoundBtn', 'pauseHelpBtn', 'pauseExitBtn'] },
  { page: 'feed_booha.html', css: 'theme/feed_theme_1.css', scripts: ['js/feed-cards.js', 'js/feed_booha_1.js'], room: 'room_10', title: 'FEED BOOHA', id: 'feed_booha',
    corner: ['exitBtn', 'soundBtn', 'helpBtn'], pause: ['pauseCard', 'resumeBtn', 'restartBtn', 'menuBtn', 'pauseSoundBtn', 'pauseHelpBtn', 'pauseExitBtn'] }
];
const COLOR = { resumeBtn: 'arc-btn--pink', restartBtn: 'arc-btn--gold', pauseExitBtn: 'arc-btn--red' };
const buttonsIn = html => [...html.matchAll(/<button id="(\w+)" class="([^"]*)"/g)];

for (const game of GAMES) {
  const page = read(game.page), css = read(game.css), code = game.scripts.map(read).join('\n');
  const [pauseId, ...order] = game.pause;
  const section = page.slice(page.indexOf(`<section id="${pauseId}"`)), pause = section.slice(0, section.indexOf('</section>'));
  assert.deepEqual(buttonsIn(pause).map(b => b[1]), order, `${game.id}: Pause has the same buttons in the same order`);
  buttonsIn(pause).forEach(([, id, look]) => { if (COLOR[id]) assert.ok(look.includes(COLOR[id]), `${game.id} ${id}`); });
  const corner = page.slice(page.indexOf('class="arc-corner"'), page.indexOf('<h1'));
  assert.deepEqual(buttonsIn(corner).map(b => b[1]), game.corner, `${game.id}: Exit, sound and ? in the corners`);
  assert.match(pause, /ちょっと きゅうけい/);
  assert.ok(page.indexOf('theme/arcade-menu.css') < page.indexOf(game.css.split('/')[1]), 'its own look comes second');
  assert.ok(code.includes(`ArcadeMenu.exit("${game.room}")`) || code.includes(`exit('${game.room}')`), `${game.id} leaves to its own room`);
  assert.doesNotMatch(code, /href\s*=\s*["']karasuki\.html/, 'and never straight past the shared exit');
  assert.match(code, new RegExp(`unlocked\\(["']${game.id}["']\\)`), 'asks if it is still open this week');
  assert.match(code, /visibilit/, 'pauses when the player leaves');
  assert.doesNotMatch(css, /:has\(|color-mix\(|@font-face|\.(big|round|inv)-btn/, 'old iPads, and no second set of buttons');
  assert.doesNotMatch(page.slice(page.indexOf('<body')).replace(/<!--[\s\S]*?-->|aria-label="[^"]*"/g, '').replace(/<div id="rotateOverlay">[\s\S]*?<\/div>\s*<\/div>\s*<\/div>/, ''), /[一-龯]/, 'kana only');
  assert.match(shared, new RegExp(`${game.id}: \\[`), 'it has its own colors');
}
assert.doesNotMatch(read('booha_invaders.html').split('id="howCard"')[0], /booha-scream/, 'the start screen shows the normal Booha');

// ── Invaders' screens, with a stand-in for the engine ────────
const page = read('booha_invaders.html');
function open({ wave = 0, week = true, referrer = '' } = {}) {
  const ids = {}, keys = [], doc = [];
  const node = (id, hidden) => {
    const classes = new Set(), clicks = [], parts = {};
    return { id, hidden, className: '', children: [], text: '', style: { setProperty() {} }, attributes: {},
      classList: { toggle: (c, on) => { if (on) classes.add(c); else classes.delete(c); }, contains: c => classes.has(c) },
      setAttribute(k, v) { this.attributes[k] = v; }, append(...k) { this.children.push(...k); }, replaceChildren(...k) { this.text = ''; this.children = k; },
      set textContent(v) { this.text = String(v); this.children = []; }, get textContent() { return this.text + this.children.map(c => c.textContent).join(''); },
      addEventListener(type, fn) { clicks.push(fn); }, click() { clicks.forEach(fn => fn({})); }, focus() { box.document.activeElement = this; },
      querySelector(q) { return parts[q] ||= node(q); } };
  };
  for (const [all, id] of page.slice(page.indexOf('<body')).matchAll(/<\w+\b[^>]*?\sid="([\w-]+)"[^>]*>/g)) ids[id] = node(id, /\shidden(?=[\s>])/.test(all));
  const box = {
    document: { referrer, activeElement: null, getElementById: id => ids[id], createElement: () => node(), createTextNode: textContent => ({ textContent }), addEventListener: (t, fn) => doc.push(fn) },
    addEventListener: (t, fn) => keys.push(fn), location: { reloads: 0, reload() { this.reloads++; } }, went: [], runs: [],
    BoohaAdventure: { unlocks: { isBonusGameUnlocked: () => week } }
  };
  box.window = box;
  vm.createContext(box);
  vm.runInContext(shared, box);
  vm.runInContext(`let started=false, paused=false, muted=true, score=0, totalKills=0; const WS={wave:1};
    const menu={ready:true,pauseChanged(){},saveChanged(){}};
    function playSfx(){} function readMutePreference(){} function toggleMute(){muted=!muted;} function resetGame(){score=0;}
    function invadersCanPlayHere(){return true;} function invadersAccessOpen(){if(ArcadeMenu.unlocked("booha_invaders"))return true;location.reload();return false;}
    function canPause(){return started&&!paused;} function setPaused(on){if(paused===on)return;paused=on;menu.pauseChanged();}
    function exitInvaders(){went.push(ArcadeMenu.exit("room_07").url);}
    function startInvadersRun(go){setPaused(false);runs.push(go);started=true;document.getElementById("startOverlay").hidden=true;}`, box);
  vm.runInContext(read('js/invaders-menu.js'), box);
  const run = code => vm.runInContext(code, box);
  run(`menu.saveChanged({wave:${wave},best:24300,bestWave:8})`);
  const showing = () => ['howCard', 'askScreen', 'pauseScreen', 'startOverlay'].find(id => !ids[id].hidden) || null;
  return { ids, box, run, showing, click: id => ids[id].click(), key: (key, repeat) => keys.forEach(fn => fn({ key, repeat })) };
}

{ // A first visit: Play. With a saved run: Continue, and New Game asks before the bookmark goes.
  let g = open();
  assert.match(g.ids.startBtn.textContent, /^PLAY/); assert.ok(g.ids.newGameBtn.hidden);
  assert.match(g.ids.startStats.textContent, /24,300BEST.*8WAVE/);
  g.click('howToBtn'); assert.equal(g.showing(), 'howCard'); g.key('Escape'); assert.equal(g.showing(), 'startOverlay');
  g.click('startBtn'); assert.deepEqual([...g.box.runs], [false]);
  g = open({ wave: 6 });
  assert.match(g.ids.startBtn.textContent, /^CONTINUE.*6/);
  g.click('newGameBtn'); assert.equal(g.showing(), 'askScreen'); g.click('askNoBtn'); assert.equal(g.box.runs.length, 0);
  g.click('newGameBtn'); g.click('askYesBtn'); assert.deepEqual([...g.box.runs], [false]);
}
{ // Pause: every button, one question before anything is lost.
  const g = open({ wave: 3 });
  g.click('startBtn'); g.run('score=900; WS.wave=3; setPaused(true)');
  assert.equal(g.showing(), 'pauseScreen'); assert.match(g.ids.pauseStats.textContent, /900SCORE.*3WAVE/);
  assert.match(g.ids.pauseSoundBtn.textContent, /SOUND OFF/); g.click('pauseSoundBtn');
  assert.match(g.ids.pauseSoundBtn.textContent, /SOUND ON/); assert.ok(!g.ids.startSoundBtn.classList.contains('is-off'), 'both buttons agree');
  g.click('pauseHelpBtn'); g.click('howCloseBtn'); assert.equal(g.showing(), 'pauseScreen');
  g.click('restartBtn'); assert.equal(g.showing(), 'askScreen'); g.key('Escape'); assert.equal(g.showing(), 'pauseScreen', 'Escape is No');
  g.key('p', true); assert.ok(g.run('paused'), 'a held key counts once');
  g.key('p'); assert.ok(!g.run('paused')); assert.equal(g.showing(), null);
  g.key('Escape'); assert.ok(g.run('paused'));
  g.click('pauseExitBtn'); assert.match(g.ids.askScreen.querySelector('.arc-note').textContent, /Wave 3 is saved/);
  g.click('askYesBtn'); assert.deepEqual([...g.box.went], ['karasuki.html?room=room_07']);
}
{ // Nothing to lose: Restart just restarts. A new week: Resume loads the page again.
  let g = open();
  g.click('startBtn'); g.run('setPaused(true)'); g.click('restartBtn'); assert.deepEqual([...g.box.runs], [false, false]); assert.equal(g.showing(), null);
  g = open({ week: false, referrer: 'https://x/adventure-profile.html' });
  g.run('started=true; setPaused(true)'); g.click('resumeBtn'); assert.equal(g.box.location.reloads, 1); assert.ok(g.run('paused'));
  g.click('startExitBtn'); assert.equal(g.box.went[0], 'adventure-profile.html#arcade', 'back to where the player came from');
}
console.log('Arcade menus test passed: Feed, Destruction and Invaders');
