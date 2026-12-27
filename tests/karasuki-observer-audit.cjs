#!/usr/bin/env node
'use strict';

// Pass 20E: the important Karasuki Observer card exposes weekly activity
// clearly and renders every Observer line with furigana.
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'js', 'karasuki.js'), 'utf8');
const data = fs.readFileSync(path.join(root, 'js', 'karasuki-data.js'), 'utf8');
const page = fs.readFileSync(path.join(root, 'karasuki.html'), 'utf8');

function sourceSection(startName, endName) {
  const start = source.indexOf(startName);
  const end = source.indexOf(endName, start + 1);
  assert(start >= 0 && end > start, `could not inspect ${startName} Observer contract`);
  return source.slice(start, end);
}

const popup = fs.readFileSync(path.join(root, 'js', 'karasuki-visitors.js'), 'utf8');
const stage = fs.readFileSync(path.join(root, 'js', 'karasuki-meet.js'), 'utf8');
const opener = sourceSection('function openObserverPop()', 'function clickCheckObserver(');

assert(data.includes('OBSERVER_LINES: ['), 'Observer dialogue data must remain authored in the data file');
assert((data.match(/\ben:\s*"/g) || []).length >= 11, 'Observer should retain the complete weekly dialogue ladder');
for (const term of ['今週', '一回', '戻ってきた', '足音', '探している', '九回を超えた']) {
  assert(data.includes(`"${term}"`), `Observer furigana data should include ${term}`);
}

assert(popup.includes("name: 'The Observers'"), 'the Observers need a clear identity heading');
assert(popup.includes('games played this week') && popup.includes('9つのゲームの うち'), 'the games-played total is labelled in both languages');
assert(popup.includes('class="mt-lights"'), 'nine lights show the week');
assert(stage.includes("setAttribute('aria-modal', 'true')"), 'the stage must remain an accessible modal');
assert(opener.includes('getGamesThisWeek()'), 'Observer must read the saved weekly game count');
assert(opener.includes('VISITORS.observer({ games'), 'and pass it to the lights');
assert(opener.includes('saidTo(line, line.furigana || {})'), 'Observer Japanese dialogue must render authored furigana');
assert(page.includes('<script src="js/utsu-furigana.js"></script>'), 'Karasuki must load the shared furigana renderer');

console.log('Karasuki 20E Observer audit passed: up close without a box, nine lights for the week, accessible structure, and furigana dialogue are wired.');
