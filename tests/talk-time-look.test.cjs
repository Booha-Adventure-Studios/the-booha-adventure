#!/usr/bin/env node
'use strict';

// Talk Time Pass 2 look (Dec 2026): Andika (English) and Klee One (Japanese)
// instead of Georgia, Mincho and Cinzel; nothing in italics; every sentence
// and label on one line (fitText shrinks, wrapping only as a last resort;
// tips and notes are split one sentence per line); object pictures shown
// whole; wide landscape layouts for the drawer and the steps.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'js/talk-time.js'), 'utf8');
const ctx = { window: {}, URL, console, setTimeout, clearTimeout };
vm.createContext(ctx);
vm.runInContext(SRC, ctx, { filename: 'js/talk-time.js' });
const { sentences, FIT } = ctx.window.BoohaTalkTime._look;
const css = SRC.slice(SRC.indexOf('const css = `'), SRC.indexOf('`;', SRC.indexOf('const css = `')));

// Fonts
assert.match(SRC, /const FONT_URL = 'https:\/\/fonts\.googleapis\.com\/css2\?family=Andika:wght@400;700&family=Klee\+One:wght@400;600&display=swap';/);
assert.match(css, /--tt-ja:'Klee One',[^;]+;/);
assert.match(css, /--tt-en:'Andika',[^;]+;font-family:var\(--tt-en\);/);
assert.doesNotMatch(css, /Mincho|Georgia|Cinzel/, 'no old typefaces left');
assert.doesNotMatch(css, /italic/, 'nothing in italics');
assert.match(css, /\.tt-root em,\.tt-root i,\.tt-root small\{font-style:normal;\}/, 'em, i and small are upright too');
assert.doesNotMatch(css, /text-transform:uppercase/, 'no shouty caps line');

// One sentence per line
assert.deepStrictEqual([...sentences('Pick the line that fits you. If none fits exactly, use a close one.')],
  ['Pick the line that fits you.', 'If none fits exactly, use a close one.']);
assert.deepStrictEqual([...sentences('Nothing special this week? That\'s fine. What you ate is news too.')],
  ['Nothing special this week?', 'That\'s fine.', 'What you ate is news too.']);
assert.deepStrictEqual([...sentences('Add when or who.')], ['Add when or who.']);
assert.deepStrictEqual([...sentences('Say "How about you?" too.')], ['Say "How about you?" too.'], 'a ? inside quotes followed by a quote mark is not a break');
assert.deepStrictEqual([...sentences('After you talk, ask them too: "How about you?" If it isn\'t clear, say it again.')],
  ['After you talk, ask them too: "How about you?"', 'If it isn\'t clear, say it again.'], 'a closing quote stays with its sentence');
// (Pass 3 moved the tips into the ヒント popup: one sentence per line there.)
assert.match(SRC, /return splitAfter\(ja, '。'\)\.map\(\(l\) => `<span class="tt-pop-ja">/, 'popup Japanese: one sentence per line');
assert.match(SRC, /tips\.forEach\(\(t\) => \{ sentences\(t\.text \|\| ''\)\.forEach/, 'popup English: one sentence per line');
for (const sel of ['.tt-title', '.tt-cue-ja', '.tt-say > span', '.tt-slip > span', '.tt-line-text', '.tt-ja', '.tt-en', '.tt-pop-ja', '.tt-pop-en', '.tt-btn > small']) {
  assert.ok(FIT.split(',').includes(sel), `${sel} is fitted to one line`);
}
assert.match(css, /\{white-space:nowrap;max-width:100%;min-width:0;\}/, 'fitted lines never wrap on their own');
assert.match(SRC, /const min = base \* \(el\.matches\('\.tt-ja,\.tt-en'\) \? 0\.8 : el\.matches\('\.tt-pop-ja'\) \? 0\.72 : 0\.62\);/, 'labels shrink to 80%, popup lines 72%, other lines 62%');
assert.match(SRC, /if \(el\.scrollWidth > el\.clientWidth \+ 1\) \{ el\.style\.fontSize = ''; el\.classList\.add\('tt-wrap'\); \}/, 'wrap only when it still cannot fit');
assert.match(SRC, /root\.addEventListener\('resize', scheduleFit\)/, 'refits on rotate/resize');
assert.match(SRC, /document\.fonts\.ready\.then\(scheduleFit\)/, 'refits once the fonts arrive');
assert.match(SRC, /root\.removeEventListener\('resize', scheduleFit\)/);
for (const fn of ['renderDrawer', 'refreshStep', 'renderNews', 'renderLedger']) {
  const start = SRC.indexOf(`function ${fn}(`);
  const end = SRC.indexOf('\n  function ', start + 10);
  assert.ok(/scheduleFit\(\);/.test(SRC.slice(start, end)), `${fn} fits its lines`);
}

// Pictures whole
assert.match(css, /\.tt-pic img\{display:block;width:100%;height:100%;object-fit:contain;/);
assert.match(css, /\.tt-obj img\{[^}]*object-fit:contain;/);
assert.doesNotMatch(css, /\.tt-tag\{[^}]*margin:-/, 'the tag no longer covers the bottom of the picture');

// Layouts
assert.match(css, /@media \(orientation:landscape\) and \(min-width:900px\)\{\n\s+\.tt-body\.tt-v-drawer\{display:grid;/);
assert.match(SRC, /<div class="tt-top">\$\{objectHtml\(state\.group\)\}\$\{stepCue\(st\)\}<\/div>/, 'step: object and cue share a row on wide landscape');
assert.match(SRC, /setView\(body, 'drawer'\)/);
assert.match(css, /--tile:max\(84px,min\(calc\(\(100vw - 52px\) \/ 3\),170px,calc\(\(100svh - 460px\) \/ 3\)\)\);/, 'phone tiles use the whole width');

console.log('Talk Time look passed: Andika + Klee One, no italics, one line each (fit, wrap only as a last resort), tips one sentence per line, whole pictures, landscape layouts.');
