#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { readFamily } = require('./lib/source-family.cjs');

const ROOT = path.resolve(__dirname, '..');
const profile = readFamily('profile.html');
const adventure = fs.readFileSync(path.join(ROOT, 'adventure-profile.html'), 'utf8');
const adventureLog = fs.readFileSync(path.join(ROOT, 'js/ui/adventure-log.js'), 'utf8');

assert.match(profile, /✓ RECORDED/, 'the daily profile result should describe a recorded check');
assert.match(profile, /NOT RECORDED/, 'the daily profile empty state should describe an unrecorded check');
assert.doesNotMatch(profile, /NOT COMPLETED/, 'the daily profile should not frame participation as a permanent completion');
assert.match(profile, /RECORDED/, 'the canonical profile should show the recorded total');
assert.match(profile, /CURRICULUM DETAILS/, 'the canonical profile should contain the detailed curriculum section');
['dc-week', 'alog-week', 'curr-cards', 'pg-medals', 'pg-trophies', 'juku-report-log', 'alog-calendar', 'alog-past']
  .forEach(id => assert.match(profile, new RegExp(`id=\\"${id}\\"`), `the canonical profile should mount ${id}`));
assert.match(profile, /js\/ui\/profile-progress\.js/, 'the canonical profile should load its detailed progress renderer');
assert.match(profile, /id="profile-highlights"/, 'the canonical profile should mount its progress highlights');
assert.match(profile, /class="skip-link" href="#profile-content"/, 'the canonical profile should provide a keyboard skip link');
assert.match(profile, /id="alog-week" role="region" aria-label="This week's curriculum progress" aria-live="polite"/, 'the weekly log should announce refreshed progress');
assert.match(profile, /id="alog-past" role="region" aria-label="Past weeks" aria-live="polite"/, 'past weeks should be an announced region');
assert.match(profile, /\.dc-today-action:focus-visible/, 'daily check actions should have a visible focus state');
assert.match(profile, /@media \(max-width:430px\)/, 'the profile should include a compact mobile layout');
assert.match(profile, /js\/karasuki-wanderer-data\.js/, 'the canonical profile should load wanderer collection data');
assert.match(profile, /id="pg-trophies" aria-label="Adventure tokens"/, 'permanent achievements should live in the labeled trophy case');
assert.doesNotMatch(profile, /BONUS GAMES/, 'the canonical profile should not duplicate the Bonus Games shelf');
assert.ok(profile.indexOf('id="alog-week"') < profile.indexOf('id="alog-calendar"'), 'the calendar should follow the current week section');
assert.ok(profile.indexOf('id="alog-calendar"') < profile.indexOf('id="curr-cards"'), 'curriculum details should follow the calendar');
assert.doesNotMatch(adventure, /class="totals-bar"/, 'the adventure profile should not duplicate the progress totals');
assert.doesNotMatch(adventure, /This Week's Record/, 'the adventure profile should not duplicate the detailed weekly record');
assert.doesNotMatch(adventure, /js\/ui\/adventure-log\.js/, 'the adventure profile should not load the canonical weekly log');
assert.match(adventure, /Save &amp; Memory/, 'the adventure profile should retain save and memory controls');
assert.match(adventure, /id="wanderer-grid"/, 'the adventure profile should mount the wanderer collection');
assert.match(adventure, /id="wanderer-count"/, 'the adventure profile should show the permanent wanderer count');
assert.match(adventure, /js\/ui\/adventure-collection\.js/, 'the adventure profile should load the collection renderer');
assert.match(adventure, /class="arcade-door" href="arcade-profile\.html"/, 'the adventure profile should have a door to the arcade');
assert.match(adventure, /js\/ui\/bonus-games\.js/, 'the adventure profile should load the script behind its OPEN / LOCKED sign');
assert.match(adventureLog, /RECORDED`/, 'the weekly log should call activity recorded');
assert.match(adventureLog, /FULLY LOGGED/, 'past weeks should describe full records, not a yearly completion path');
assert.match(adventureLog, /alog-curr-switcher/, 'the weekly curriculum selector should have a clear container');
assert.match(adventureLog, /Choose the curriculum for this week/, 'the weekly curriculum selector should be labeled for assistive technology');
assert.match(adventureLog, /alog-curr-tab-jp/, 'curriculum tabs should show Japanese helper text');
assert.match(profile, /family=Cinzel:wght@600;700/, 'the profile should load a clearer supporting display font');
assert.match(profile, /font-variant-numeric:tabular-nums/, 'profile scores should use stable number widths');
assert.match(profile, /@keyframes pgShine/, 'earned weekly medals should have a visual completion state');
assert.match(profile, /@keyframes progressSheen/, 'progress bars should have a restrained visual shine');

console.log('Profile language tests passed.');
