#!/usr/bin/env node
'use strict';

// Millersburg month pick (Dec 2026). Dec 1-5 2026 is still November week 4
// in the curriculum calendar, which has no Millersburg bank, so a dev-unlocked
// visit used to fetch content/millersburg/null/questions.json and show
// "The town could not load." Now a month with no bank shows "asleep", and the
// dev unlock can pick any month with ?month= and ?week=. Students never get
// the override.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const loadClassicScript = require('./helpers/load-classic-script.cjs');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const Q = loadClassicScript(path.join(root, 'js/millersburg-questions.js'));

// 1. The real calendar: Dec 4 2026 is November week 4 (no bank); Dec 6 is
//    December week 1.
{
  const sandbox = { window: {}, console };
  vm.runInNewContext(read('js/calendar.js'), sandbox);
  const cal = sandbox.window.CALENDAR;
  const before = cal.getCurrentCurriculumWeek(new Date('2026-12-04T12:00:00+09:00'));
  assert.strictEqual(before.monthSlug, 'november');
  assert.strictEqual(Q.resolveMonth({ monthSlug: before.monthSlug, weekNumber: before.weekNumber }).folder, null);
  const after = cal.getCurrentCurriculumWeek(new Date('2026-12-06T12:00:00+09:00'));
  assert.strictEqual(after.monthSlug, 'december');
  assert.deepStrictEqual(
    Q.resolveMonth({ monthSlug: after.monthSlug, weekNumber: after.weekNumber }),
    { folder: 'dec', week: 1, override: false });
}

// 2. Students: the calendar month only; ?month= is ignored without the dev unlock.
{
  assert.deepStrictEqual(Q.resolveMonth({ monthSlug: 'january', weekNumber: 3, search: '?month=feb&week=1' }),
    { folder: 'jan', week: 3, override: false });
  assert.deepStrictEqual(Q.resolveMonth({ monthSlug: 'november', weekNumber: 4, dev: false, search: '?month=dec' }),
    { folder: null, week: 4, override: false });
  // A fifth calendar week stays on Week 4.
  assert.strictEqual(Q.resolveMonth({ monthSlug: 'december', weekNumber: 5 }).week, 4);
}

// 3. Dev unlock: short or long month names, optional week, bad values fall back.
{
  const dev = (search, monthSlug = 'november', weekNumber = 4) =>
    Q.resolveMonth({ monthSlug, weekNumber, dev: true, search });
  assert.deepStrictEqual(dev('?month=dec'), { folder: 'dec', week: 1, override: true });
  assert.deepStrictEqual(dev('?from=maze&month=December'), { folder: 'dec', week: 1, override: true });
  assert.deepStrictEqual(dev('?month=jan&week=3'), { folder: 'jan', week: 3, override: true });
  assert.deepStrictEqual(dev('?month=feb&week=9'), { folder: 'feb', week: 1, override: true });
  // Same month as the calendar keeps the calendar week unless one is asked for.
  assert.deepStrictEqual(dev('?month=dec', 'december', 2), { folder: 'dec', week: 2, override: true });
  // A month with no bank is not an override.
  assert.deepStrictEqual(dev('?month=november'), { folder: null, week: 4, override: false });
  assert.deepStrictEqual(dev(''), { folder: null, week: 4, override: false });
  assert.deepStrictEqual(dev('?month=dec', 'january', 2), { folder: 'dec', week: 1, override: true });
}

// 4. Page wiring: the month is picked before loading, a missing bank shows
//    "asleep", and the dev flag comes from the courthouse gate.
{
  const src = read('js/millersburg.js');
  const init = src.slice(src.indexOf('function init()'));
  const pick = init.indexOf('pickMonth(gate)');
  assert(pick > 0, 'init picks the month');
  assert(pick < init.indexOf('loadBank()'), 'month picked before the bank loads');
  assert(/if \(!pickMonth\(gate\)\) \{ showClosed\(\{ monthReady: false \}\); return; \}/.test(init),
    'no bank this month shows the asleep message');
  assert(/dev: !!\(gate && gate\.dev\)/.test(src), 'override only with the dev unlock');
  const load = src.slice(src.indexOf('function loadBank()'), src.indexOf('/* ── Room'));
  assert(!/monthFolder|getCurrentCurriculumWeek/.test(load), 'loadBank uses the picked month');
  assert(/dev,\n/.test(read('js/core/maze-world-entrances.js')), 'gate reports the dev unlock');
}

console.log('Millersburg month pick test passed: Dec 1-5 2026 is November (asleep, not a load error), students get the calendar month, dev ?month= and ?week= pick any month with a bank.');
