#!/usr/bin/env node
'use strict';

// Talk Time House: hidden while held, released now, seasonal picture, always
// open once shown, its rooms and lights, and Booha doing one thing at a time.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const loadClassicScript = require('./helpers/load-classic-script.cjs');   // works under any parent package.json

const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const exists = f => fs.existsSync(path.join(root, f));

// 1. The entrance.
function maze(released, search) {
  const store = new Map();
  const images = [];
  const node = tag => {
    const n = { tagName: tag, children: [], dataset: {}, style: {}, className: '', hidden: false, offsetWidth: 1,
      setAttribute() {}, addEventListener(t, f) { (n.on = n.on || {})[t] = f; },
      appendChild(c) { n.children.push(c); return c; },
      querySelector(sel) { for (const c of n.children) { if (` ${c.className} `.includes(` ${sel.slice(1)} `)) return c; const d = c.querySelector(sel); if (d) return d; } return null; },
      classList: { add(...a) { a.forEach(x => { if (!this.contains(x)) n.className += ` ${x}`; }); }, remove(...a) { n.className = n.className.split(/\s+/).filter(x => !a.includes(x)).join(' '); }, contains: x => n.className.split(/\s+/).includes(x) } };
    return n;
  };
  const body = node('body');
  const window = { sessionStorage: { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) } };
  const src = read('js/core/maze-world-entrances.js').replace(/const TALK_HOUSE_RELEASED = (true|false);/, `const TALK_HOUSE_RELEASED = ${released};`);
  if (search) window.location = { search };
  vm.runInNewContext(src, { URLSearchParams, window, document: { createElement: node, body }, Math, Date, Map, Number, console });
  const E = window.BoohaMazeEntrances;
  E.init({ makeImage: s => { const i = { src: s }; images.push(s); return i; }, ensureImage() {} });
  return { E, images, body, house: E.ENTRANCES.find(e => e.id === 'talkHouse') };
}
{
  const { E, images, house } = maze(false);
  assert.strictEqual(E.hitAt(house.ix, house.iy), null, 'held: a tap finds nothing');
  E.requestVisuals();
  assert.ok(!images.some(s => /talk-house/.test(s)), 'held: its picture is not even loaded');
  E.devTalkHouse();
  assert.strictEqual(E.hitAt(house.ix, house.iy).id, 'talkHouse', 'the dev switch shows it');
  assert.ok(images.some(s => /maze-talk-house/.test(s)));
  E.devTalkHouse(false);
  assert.strictEqual(E.hitAt(house.ix, house.iy), null);
}
{
  const { E, house } = maze(false, '?talk-house=test');
  assert.strictEqual(E.hitAt(house.ix, house.iy).id, 'talkHouse', 'an iPad can switch it on with the address');
  const other = maze(false, '?from=hub');
  assert.strictEqual(other.E.hitAt(house.ix, house.iy), null);
}
{
  const { E, body, house } = maze(true);
  assert.strictEqual(E.isOpen(house, true), true, 'always open: no Daily Check or games');
  const weeks = [...read('maze.html').matchAll(/kind: '(?:this|last|next)', ix: (\d+), iy: (\d+)/g)].map(m => [+m[1], +m[2]]);
  assert.strictEqual(weeks.length, 3);
  weeks.forEach(([x, y]) => assert.ok(Math.hypot(x - house.ix, y - house.iy) > house.hitR, `lantern ${x},${y} stays outside the house`));
  assert.strictEqual(E.hitAt(794, 303).id, 'millersburg', 'the courthouse keeps its own spot');
  let went = 0;
  E.showDoor(house, () => { went += 1; });
  const door = body.children[0];
  assert.ok(door.classList.contains('is-house') && door.classList.contains('is-open'));
  assert.strictEqual(door.querySelector('.mz-door-en').textContent, 'Do you want to practice talking?');
  assert.strictEqual(door.querySelector('.mz-door-lurker').hidden, true, 'no scarecrow');
  assert.strictEqual(door.querySelector('.mz-door-steps').hidden, true, 'nothing to finish first');
  door.querySelector('.mz-door-primary').on.click();
  assert.strictEqual(went, 1);
  E.showDoor(E.ENTRANCES.find(e => e.id === 'millersburg'), null);
  assert.ok(!door.classList.contains('is-house'), 'the courthouse popup keeps its own look');
  assert.strictEqual(door.querySelector('.mz-door-lurker').hidden, false);
}

// Released, and its picture follows the season's intro picture.
assert.match(read('js/core/maze-world-entrances.js'), /const TALK_HOUSE_RELEASED = true;/);
{
  const seasons = loadClassicScript(path.join(root, 'js/core/seasonal-backgrounds.js'));
  const src = (look, search) => {
    const window = { location: { search: search || '' }, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
      BoohaSeasonalBackgrounds: seasons, BoohaSkins: { seasonIdForDate: () => (look ? 's' : null), seasonPhase: () => ({ looks: { intro: look } }) } };
    vm.runInNewContext(read('js/core/maze-world-entrances.js'), { URLSearchParams, window, document: {}, console });
    return window.BoohaMazeEntrances.ENTRANCES.find(e => e.id === 'talkHouse').openSrc;
  };
  const art = [src(null), src('christmas'), src('new-year'), src('winter'), src(null, '?look=winter')].map(f => path.basename(f, '.webp'));
  assert.deepStrictEqual(art, ['house', 'house-christmas', 'house-christmas', 'house-winter', 'house-winter']);
  ['house', 'house-christmas', 'house-winter'].forEach(f => assert.ok(exists(`assets/img/talk-time/${f}.webp`)));
  const intro = loadClassicScript(path.join(root, 'js/core/intro-config.js'));
  ['default', 'christmas', 'winter'].forEach(l => assert.strictEqual(intro.pictureLook('talk-time-house', l), l));
}

// 2. Rooms: files exist, everything is inside the picture, exits lead back.
const R = loadClassicScript(path.join(root, 'js/talk-house-rooms.js'));
assert.ok(R.isRoom(R.START));
for (const [id, room] of Object.entries(R.ROOMS)) {
  assert.ok(exists(room.src), `${id}: ${room.src}`);
  const inside = p => p.x >= 0 && p.x <= R.W && p.y >= 0 && p.y <= R.H;
  [room.start, ...room.lamps, ...room.exits, ...room.props].forEach(p => assert.ok(inside(p), `${id}: ${JSON.stringify(p)}`));
  assert.ok(id === R.START || R.ROOMS[R.START].exits.some(e => e.to === id), `${id} opens off the hallway`);
  assert.ok((room.last || room.topics.length === 3) && room.props.some(p => p.id === 'gramophone'), `${id} has something to do`);
  assert.ok(room.lamps.some(l => l.tint), `${id}: at least one weird light`);
  room.exits.forEach(e => assert.ok(R.ROOMS[e.to].exits.some(back => back.to === id), `${id} -> ${e.to} has a way back`));
  room.props.forEach(p => assert.ok(exists(p.src)));
}

assert.deepStrictEqual(Object.keys(R.ROOMS).filter(id => R.ROOMS[id].last), ['attic'], 'one last room');
// A lamp for each of the three steps, and some left for the end.
Object.values(R.ROOMS).forEach(r => assert.ok(r.lamps.length > r.litOnArrival + 3));
assert.match(read('js/talk-house.js'), /if \(to\.last && !atticOpen\(\)\) return;/, 'no attic door until the other rooms are lit');

// 3. Night: lamps go out, dark stays dark, moonlight is blue.
const L = loadClassicScript(path.join(root, 'js/talk-house-lights.js'));
const night = (r, g, b) => Array.from(L.nightPixels(Uint8ClampedArray.from([r, g, b, 255])));
const flame = night(255, 220, 140), wood = night(60, 40, 28);
assert.ok(Math.max(...flame.slice(0, 3)) < 90, 'a flame is out');
assert.ok(flame[2] > flame[0], 'what is left is blue, not orange');
assert.ok(wood[0] < 30 && wood[0] > 5, 'wood is dark but still there');
assert.strictEqual(flame[3], 255, 'transparency is untouched');

// 4. The page.
const page = read('talk-time-house.html');
const main = read('js/talk-house.js');
const order = ['js/token.js', 'js/core/booha-skins.js', 'js/core/maze-world-entrances.js', 'js/talk-house-rooms.js', 'js/talk-house-lights.js', 'js/talk-house.js'];
order.reduce((from, f) => { const at = page.indexOf(`./${f}`); assert.ok(at > from, `${f} in order`); return at; }, -1);
assert.match(main, /if \(busy\(\) \|\| !room\) return false;/, 'taps do nothing while Booha is busy');
assert.match(main, /!entrances\.isShown\(house\)/, 'a direct link does not open a held house');
for (const m of main.matchAll(/\$\('([\w-]+)'\)/g)) assert.ok(page.includes(`id="${m[1]}"`), `#${m[1]} is on the page`);

assert.ok(['hallway', 'kitchen', 'living-room', 'study'].flatMap(id => R.ROOMS[id].topics).length === 12);

console.log('Talk Time House passed: released, hidden if held again, seasonal picture, always open, rooms, night lights, and one flight at a time.');
