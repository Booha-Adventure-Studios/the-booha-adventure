#!/usr/bin/env node
'use strict';

// Liar Machine pass 2 (Dec 2026): carnival menu with the Machine's face,
// candy buttons, pop fonts, setup card, HOW TO, restyled records. The menu
// says CLASSMATE (never villain); no em dashes or emoji in menu copy.
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'liar_machine.html'), 'utf8');
const js = fs.readFileSync(path.join(root, 'js', 'liar-machine.js'), 'utf8');
const between = (a, b) => { const i = html.indexOf(a); assert(i >= 0, `missing ${a}`); return html.slice(i, html.indexOf(b, i)); };

assert(html.includes('family=Dela+Gothic+One') && html.includes('family=Mochiy+Pop+One') && html.includes('family=Baloo+2'), 'pop fonts');
assert(!/Black Han Sans|Share Tech Mono/.test(html), 'old terminal fonts gone');
assert(!/repeating-linear-gradient\(\s*0deg/.test(html), 'scanline overlay gone');
['handoff-', 'fail-title', 'calc-bar', 'result-cell', 'penalty-pop', 'item-track'].forEach(c =>
  assert(!html.includes(c), `dead style ${c} removed`));

const title = between('<div id="screen-title"', '<!-- HOW TO -->');
assert(title.includes('assets/happy_house/liar_machine.webp') && title.includes('class="lm-face"'), 'the Machine and its face are on the menu');
assert(title.includes('vs THE MACHINE') && title.includes('goToSetup(true)'), '1-player button');
assert(title.includes('vs CLASSMATE') && title.includes('goToSetup(false)'), '2-player button says CLASSMATE');
assert(!/VILLAIN|悪役/.test(title), 'the menu never says villain');
assert(title.includes("showScreen('howto')") && html.includes('id="screen-howto"'), 'HOW TO');
assert(title.includes('id="host-name"'), 'HOST pill');
assert(/\.candy:active[^{]*\{[^}]*translateY/.test(html), 'candy buttons sink when pressed');
assert(/prefers-reduced-motion/.test(html), 'reduced motion respected');

const menuCopy = between('<div id="screen-title"', '<!-- THE ONE HAND-OFF -->') + between('<!-- RECORDS MODAL -->', '<!-- TURN SPLASH -->');
assert(!menuCopy.includes('—'), 'no em dashes in menu copy');
assert(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(menuCopy), 'no emoji in menu copy');

['curr', 'mode', 'difficulty'].forEach(g => assert(/data-val="/.test(between(`id="${g}-group"`, '</div>')), `${g} buttons carry data-val`));
assert(/function renderHostPill\(\)/.test(js) && /best \$\{/.test(js), 'HOST pill shows the best wreck');
assert(/function runScoreText\(p\)/.test(js) && /hits`/.test(js), 'lost runs show hits, not a wreck time');

console.log('Liar menu test passed: carnival menu with the Machine, CLASSMATE, HOW TO, pop fonts, records.');
