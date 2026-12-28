#!/usr/bin/env node
'use strict';
// js/muenba-show.js: the band's show ends, whatever its music does: good, late, silent, or standing still.
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const flush = async () => { for (let i = 0; i < 12; i++) await new Promise(r => setImmediate(r)); };

async function show(ids, music, lost) {
  let now = 0, frames = []; const said = [];
  const ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : /^create/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
  const el = tag => ({ tag, style: {}, classList: { add(x) { if (x === 'on') said.push(this.owner.firstChild.textContent); }, remove() {} }, append(...c) { this.kids = c; }, get firstChild() { return this.kids[0]; }, get lastChild() { return this.kids[this.kids.length - 1]; }, setAttribute() {}, getContext: () => ctx, width: 1, height: 1 });
  const make = tag => { const e = el(tag); e.classList.owner = e; return e; };
  const w = { document: { hidden: false, createElement: make, head: { appendChild() {} }, body: { appendChild() {} } }, performance: { now: () => now }, innerWidth: 1000, innerHeight: 700, console,
    requestAnimationFrame: f => { frames.push(f); }, setTimeout: (f, ms) => { const at = now + ms, look = () => (now >= at ? f() : frames.push(look)); frames.push(look); }, Image: function () { const i = { naturalWidth: 9, naturalHeight: 9 }; Object.defineProperty(i, 'src', { set(src) { if (!lost || src !== lost) setImmediate(() => i.onload()); } }); return i; } };
  w.window = w; vm.createContext(w); vm.runInContext(read('js/muenba-music.js'), w);
  const parts = w.MuenbaMusic.planFor(ids), bars = parts.reduce((n, x) => n + x.bars, 0), long = bars * 2400;
  w.MuenbaMusic = { ...w.MuenbaMusic, program: () => parts, danceAt: () => music(now, bars) };
  vm.runInContext(read('js/muenba-show.js'), w);
  let done = 0; w.MuenbaShow.play({ ghosts: ids.map(id => ({ id, name: id, kana: 'ア', img: id })), booha: [{ img: { naturalWidth: 9, naturalHeight: 9 }, contentScale: 1 }], bg: 'b', jerk: 'j' }).then(() => { done = now; });
  await flush();
  while (!done && now < 200000) { now += 16.7; const run = frames; frames = []; run.forEach(f => f(now)); await new Promise(r => setImmediate(r)); }
  assert.ok(done, 'the show ends'); return { took: done, long, said };
}

(async () => {
  const good = (t, bars) => (t < 500 ? null : ((t - 500) / 2400) % bars);
  for (const ids of [['twiddle'], ['twiddle', 'nibsy', 'tinklet', 'fuzzle', 'glimmer']]) {
    const a = await show(ids, good); assert.ok(Math.abs(a.took - a.long - 500) < 900, `with its music: ${a.took} of ${a.long}`);
    assert.deepStrictEqual(a.said.slice(0, ids.length), ids.map(id => `${id}!`), 'everyone is named in the solo'); assert.strictEqual(a.said.length, ids.length + 1);
    for (const stop of [0, 3.2, 7.9]) {      // the clock of the sound stands still (it happened in Safari)
      const b = await show(ids, (t, bars) => Math.min(stop, t / 2400)); assert.ok(b.took < a.long + 12000, `clock stands still at bar ${stop}: ${b.took}`); assert.strictEqual(b.said.length, ids.length + 1);
    }
    const c = await show(ids, () => null); assert.ok(c.took < c.long + 9000, 'no music at all');
    for (const lost of ['b', 'j', ids[0], 'assets/img/wanderers/nuppi-2.webp']) { const e = await show(ids, () => null, lost); assert.ok(e.took < e.long + 13000, `a picture that never comes: ${lost}`); }
    const jump = await show(ids, t => (Math.floor(t / 300) % 2 ? 1 : 0)); assert.ok(jump.took < jump.long + 13000, 'a clock gone mad');
  }
  console.log('muenba-show: ok');
})().catch(error => { console.error(error); process.exitCode = 1; });
