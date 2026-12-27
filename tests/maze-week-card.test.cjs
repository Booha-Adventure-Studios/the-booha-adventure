#!/usr/bin/env node
'use strict';
/* The Maze's week card: one class (the Hub's), one PLAY button, practice kept apart. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');

class Node {
  constructor(tag) { this.tag = tag; this.kids = []; this.on = {}; this.attrs = {}; this.className = ''; this.words = ''; this.isConnected = true;
    const set = new Set(); this.classList = { add: c => set.add(c), remove: c => set.delete(c), contains: c => set.has(c), toggle: (c, on) => (on ? set.add(c) : set.delete(c)) }; }
  set textContent(v) { this.words = String(v); this.kids = []; }
  get textContent() { return this.words + this.kids.map(k => k.textContent).join(' '); }
  append(...k) { this.kids.push(...k); } appendChild(k) { this.kids.push(k); return k; } replaceChildren(...k) { this.kids = k; }
  setAttribute(k, v) { this.attrs[k] = String(v); } addEventListener(t, f) { this.on[t] = f; } focus() {}
  all() { return [this, ...this.kids.flatMap(k => k.all())]; }
  find(cls) { return this.all().filter(n => n.className.split(' ').includes(cls)); }
  querySelectorAll(tag) { return this.all().filter(n => n.tag === tag); }
  click() { this.on.click(); }
}
function page({ curr, cleared = {}, practiced = {} }) {
  const card = new Node('div'), scrim = new Node('div'), heard = {};
  const state = { curr };
  const w = {
    document: { getElementById: id => (id === 'cpPopup' ? card : scrim), createElement: t => new Node(t), body: new Node('body'), activeElement: null,
      addEventListener: (t, f) => { heard[t] = f; } },
    BoohaCurriculum: { get: () => state.curr, set: c => { state.curr = c; return true; } },
    BoohaWeekRules: { cleared: c => cleared[c] || 0 },
    BoohaPracticeWeek: { results: slug => practiced[slug] || {} }, Date,
  };
  w.window = w; vm.createContext(w); vm.runInContext(read('js/maze-week-card.js'), w);
  const went = [];
  const open = (kind, week) => w.BoohaMazeWeekCard.show({ kind, start: '2026-12-27', end: '2027-01-02', slug: c => `${c}_${week}`, onPlay: c => went.push(c) });
  return { w, card, state, went, open, heard, lit: () => card.find('mwc-pips')[0].kids.filter(i => i.className === 'on').length };
}

// The Hub's class is the one shown, with its own count.
{
  const p = page({ curr: 'br', cleared: { pb: 9, br: 4 } });
  p.open('this', 'dec_w4');
  assert.match(p.card.find('mwc-class-now')[0].textContent, /Boo-riculum/);
  assert.strictEqual(p.lit(), 4);
  assert.strictEqual(p.card.find('mwc-class-row').length, 0, 'the class list starts closed');
  // Changing it here saves it, so the Hub changes too.
  p.card.find('mwc-class-now')[0].click();
  assert.strictEqual(p.card.find('mwc-class-row').length, 3);
  p.card.find('mwc-class-row')[0].click();
  assert.strictEqual(p.state.curr, 'pb');
  assert.strictEqual(p.lit(), 9);
  p.card.find('mwc-play')[0].click();
  assert.deepStrictEqual(p.went, ['pb']);
  assert.strictEqual(p.w.BoohaMazeWeekCard.isOpen(), false);
}
// Practice weeks count only their own practice, never extras or this week.
{
  const p = page({ curr: 'pb', cleared: { pb: 9 }, practiced: { pb_dec_w3: { 'pb:vocab_tap': 80, 'pb:say_word': 10, 'pb-extra:echo': 90 } } });
  p.open('last', 'dec_w3');
  assert.ok(p.card.classList.contains('is-practice'));
  assert.strictEqual(p.lit(), 2);
  assert.match(p.card.find('mwc-play')[0].textContent, /PRACTICE/);
  p.open('next', 'jan_w1');
  assert.strictEqual(p.lit(), 0);
}
// No saved class yet: Pre-Boo. The card fills in when the save arrives.
{
  const p = page({ curr: null });
  p.open('this', 'dec_w4');
  assert.match(p.card.find('mwc-class-now')[0].textContent, /Pre-Boo/);
  p.state.curr = 'bc';
  p.heard['booha:ready']();
  assert.match(p.card.find('mwc-class-now')[0].textContent, /Boo-continuum/);
}
const maze = read('maze.html');
for (const file of ['js/core/week-rules.js', 'js/core/curriculum.js', 'js/core/practice-week.js', 'js/maze-week-card.js', 'theme/maze-week-card.css']) assert.ok(maze.includes(file), `maze.html loads ${file}`);
console.log('maze-week-card: ok');
