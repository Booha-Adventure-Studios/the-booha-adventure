#!/usr/bin/env node
// CommonJS on purpose: the Desktop parent project declares ESM globally.
// Juku weekly report (profile): approved and denied weeks only, archived
// guest records hidden, student text never parsed as markup, answer style
// ignores dictation timing, tiers match the results reveal.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

const context = {
  window: {}, console, Math, Object, String, Number, Array, Date,
  localStorage: { getItem: () => null },
  document: { getElementById: () => null, addEventListener() {}, createElementNS() {} }
};
context.window.window = context.window;
vm.createContext(context);
vm.runInContext(read('js/ui/juku-report-log.js'), context, { filename: 'js/ui/juku-report-log.js' });
vm.runInContext(read('js/juku-reveal.js'), context, { filename: 'js/juku-reveal.js' });
const L = context.window.JUKU_REPORT_LOG;
const R = context.window.JUKU_REVEAL;

// Tiers agree with the results reveal.
[0, 49, 50, 69, 70, 89, 90, 99, 100].forEach(n =>
  assert.strictEqual(L.tierFor(n).en.toUpperCase(), R.tierFor(n).en,
    `tier for ${n} matches the reveal`));

const sec = (total, ms, changes) => ({ missing: false, total,
  signals: { meanFirstMs: ms, firstMsCount: total, changes } });
const style = sections => L.answerStyle({ sections });
assert.strictEqual(style({}), null, 'no evidence, no answer style');
assert.strictEqual(style({ order: sec(8, 2500, 1), vocab: sec(15, 3000, 2) }).en, 'Quick and sure');
assert.strictEqual(style({ order: sec(8, 7000, 1), vocab: sec(15, 6500, 2) }).en, 'Careful and steady');
assert.strictEqual(style({ order: sec(8, 2500, 9), vocab: sec(15, 3000, 6) }).en, 'Rethought many answers');
assert.strictEqual(
  style({ dictation: sec(12, 30000, 40), order: sec(8, 2500, 1), vocab: sec(15, 3000, 2) }).en,
  'Quick and sure', 'dictation timing (set by the clips) never counts');

const src = read('js/ui/juku-report-log.js');
assert.ok(src.includes("!week.archived && week.finalReport") &&
  src.includes("['approved', 'denied'].includes(week.finalReport.status)"),
  'only teacher-finalized, non-archived weeks appear');
assert.ok(!/innerHTML/.test(src), 'student answers and names are never parsed as markup');
assert.ok(src.includes("q.setAttribute('translate', 'no')"), 'student English is not auto-translated');
['booha_ghost.webp', 'booha_ghost_dance_sway.webp', 'booha_ghost_dance_wave.webp',
 'booha_ghost_dance_arms_up.webp'].forEach(f => assert.ok(src.includes(f) &&
  fs.existsSync(path.join(ROOT, 'assets/img', f)), `${f} exists`));

const trophy = read('js/core/trophy-case.js');
assert.ok(trophy.includes("w.finalReport.reason === 'no-reading') return false"),
  'a week saved without a reading round does not earn Juku Scholar');
const css = read('theme/profile.css');
assert.ok(css.includes('.jrep-hero') && css.includes('.jrep-plot') && css.includes('.jrep-stars'),
  'report styles are present');
assert.strictEqual((css.match(/{/g) || []).length, (css.match(/}/g) || []).length, 'profile.css braces balance');
const profile = read('profile.html');
assert.ok(profile.includes('id="juku-report-log"') && profile.includes('js/ui/juku-report-log.js'));

console.log('Juku weekly report checks passed.');
