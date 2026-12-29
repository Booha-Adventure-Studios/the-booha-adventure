#!/usr/bin/env node
// The arcade's profile: Booha's prize counter. Seven permanent medals read
// from what the games really save, records that show while the arcade is
// locked, the menu link everywhere, and sound that waits for a tap.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function boot(save, open) {
  const win = { console, document: { getElementById: () => null, addEventListener() {}, createElement: tag => ({ tag, style: { setProperty() {} }, setAttribute(k, v) { this[k] = v; } }) } };
  win.window = win;
  win.BoohaAdventure = {
    registerSystem() {},
    save: { load: () => save },
    scores: { getEntry: id => (save.scores || {})[id] || { attempts: 0, highScore: 0 } },
    unlocks: { isBonusGameUnlocked: () => !!open }
  };
  vm.createContext(win);
  vm.runInContext(read('js/core/game-registry.js') + '\nBoohaAdventure.registry = BoohaGameRegistry;', win);
  vm.runInContext(read('js/core/trophy-case.js'), win);
  vm.runInContext(read('js/ui/bonus-games.js'), win);
  return win;
}
const medal = (win, id) => win.BoohaTrophies.evaluate('br').items.find(m => m.id === `arcade:${id}`);

const played = {
  scores: {
    'bonus:booha_invaders': { attempts: 4, highScore: 18450 },
    'bonus:booha_blocks': { attempts: 9, highScore: 8200, totalLines: 212 },
    'bonus:feed_booha': { attempts: 8, highScore: 21000 },
    'bonus:booha_destruction': { attempts: 5, highScore: 46000 },
    'bonus:booha_dash': { attempts: 2, highScore: 4100 }
  },
  pageState: { booha_invaders: { bestWave: 11 }, booha_destruction: { version: 3 } },
  stats: { feed_booha: { completedLevels: [1, 2, 3, 4, 5, 6, 6, 7] } },
  akiya: { charms: { bell: { n: 2 }, comb: { n: 1 }, geta: { n: 0 } } }
};

/* ── medals come from the games' own records ── */
{
  const win = boot(played, false);
  const tiers = ['explorer', 'invaders', 'blocks', 'feed', 'destruction', 'dash', 'akiya'].map(id => medal(win, id).tier);
  assert.deepStrictEqual(tiers, [1, 2, 2, 1, 2, 0, 1]);
  assert.strictEqual(medal(win, 'feed').n, 7, 'a level cleared twice counts once');
  assert.strictEqual(medal(win, 'akiya').n, 2, 'a second copy of a charm is not a new charm');
  assert.strictEqual(medal(boot({}, true), 'explorer').on, false, 'a new student starts with none');
  const old = boot({ scores: played.scores, pageState: { booha_destruction: { version: 2 } } }, true);
  assert.strictEqual(medal(old, 'destruction').on, false, 'an old Destruction score, wiped on the next visit, earns nothing it would lose');
}

/* ── the numbers the medals and cabinets are built on still exist in the games ── */
assert(/const INVADERS_PAGE_ID = "booha_invaders";/.test(read('js/invaders-engine.js')) && /record\.bestWave = Math\.max\(record\.bestWave/.test(read('js/invaders-engine.js')));
assert(/const FINAL_WAVE = 20;/.test(read('js/invaders-data.js')), 'the last tier is the final boss wave');
assert(/entry\.totalLines = \(entry\.totalLines \|\| 0\) \+/.test(read('js/core/score-system.js')) && /lines:linesTotal/.test(read('js/blocks-engine.js')));
assert(/progress: \{ stats: \{ feed_booha: next \} \}/.test(read('js/feed_booha_1.js')) && /completedLevels\.push/.test(read('js/feed_booha_1.js')));
assert(/VERSION = 3;/.test(read('js/destruction-save.js')) && /STAR_POINTS = 1000;/.test(read('js/destruction-save.js')));
{
  const win = { console }; win.window = win; vm.createContext(win);
  vm.runInContext(read('js/feed-rooms.js'), win);
  assert.strictEqual(win.FEED_BOOHA_LEVELS.length, 30, 'the last Candy Chef tier is every level');
  vm.runInContext(read('js/akiya-charms.js'), win);
  assert.strictEqual((read('js/akiya-charms.js').match(/^ {4}\{ id: '/gm) || []).length, 12, 'the last Charm Collector tier is every charm');
}

/* ── a locked cabinet still shows its records, and only an open one is a link ── */
function shelf(open) {
  const win = boot(played, open);
  const cabs = [];
  win.BoohaBonusGames.render({ appendChild: cab => cabs.push(cab) });
  return cabs;
}
{
  const blocks = shelf(false).find(c => /BLOCKS/.test(c.innerHTML));
  assert.strictEqual(blocks.tag, 'div');
  assert(/HI 8,200/.test(blocks.innerHTML) && /212 LINES/.test(blocks.innerHTML), 'records stay lit while the arcade is locked');
  assert(/locked this week/.test(blocks['aria-label']));
  const open = shelf(true);
  assert.strictEqual(open.length, 6);
  open.forEach(cab => assert(cab.tag === 'a' && fs.existsSync(path.join(ROOT, cab.href)), `${cab.href} opens`));
}

/* ── the page ── */
const page = read('arcade-profile.html');
const js = read('js/ui/arcade-counter.js');
const sfx = read('js/ui/arcade-counter-sfx.js');
Array.from(js.matchAll(/\$\('([a-z-]+)'\)/g), m => m[1]).forEach(id => assert(page.includes(`id="${id}"`), `the page has #${id}`));
['arcade-status', 'arcade-progress', 'bonus-games-requirement', 'games-grid'].forEach(id => assert(page.includes(`id="${id}"`)));
boot({}, true).BoohaTrophies.DEFS.filter(d => d.group === 'arcade').forEach(d => {
  assert(js.includes(`'${d.id}': {`), `the claw can hand out ${d.id}`);
  assert(fs.existsSync(path.join(ROOT, 'assets/img/profile', d.img)), `${d.img} exists`);
});
['profile', 'adventure-profile', 'utsuroba-profile', 'muenba-profile', 'grimmerglen-profile', 'millersburg-profile', 'arcade-profile']
  .forEach(p => assert(read(`${p}.html`).includes('href="arcade-profile.html"'), `${p} links to the arcade`));

/* ── sound: after a tap only, with a switch ── */
assert(!/new (window\.)?(webkit)?AudioContext/.test(sfx), 'one shared audio context');
assert(/volume\.context\(\)/.test(sfx) && /document\.hidden/.test(sfx), 'silent before a tap and in the background');
assert(!page.includes('sound-toggle'), 'the show just plays');
assert(/prefers-reduced-motion/.test(js) && /prefers-reduced-motion/.test(read('theme/arcade-profile.css')), 'reduced motion is respected');
assert(!/\(\?<[=!]/.test(js + sfx), 'no regex lookbehind (older iPads)');
['arcade-profile.html', 'theme/arcade-profile.css', 'js/ui/arcade-counter.js', 'js/ui/arcade-counter-sfx.js']
  .forEach(f => assert(read('sw.js').includes('`${BASE}/' + f + '`'), `${f} works offline`));

// Safari drops the whole hand if it slides as its own layer (transform).
assert(/const at = \(tx, ty\) => \(\{ left:/.test(js), 'the claw moves with left/top, so Safari keeps drawing it');

console.log('Arcade profile: real records, permanent medals, lit scores while locked, links, and polite sound.');
