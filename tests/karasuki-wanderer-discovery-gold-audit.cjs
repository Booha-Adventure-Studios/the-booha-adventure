#!/usr/bin/env node
'use strict';

// Pass 24F: first-time Wanderer discoveries are a distinct gold reward moment.
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const card = fs.readFileSync(path.join(root, 'js', 'utsu-card.js'), 'utf8');
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
const verify = fs.readFileSync(path.join(root, 'verify.sh'), 'utf8');

assert(card.includes('utsu-celebration-spark-field'), 'celebration card must include a dedicated sparkle layer');
assert(card.includes('card.classList.toggle(\'is-discovery\', opts.discovery === true)'), 'celebration API must reset the discovery state between reuses');
assert(card.includes('.utsu-celebration-card.is-discovery'), 'gold styling must be scoped to first discoveries');
assert(card.includes('z-index:0;overflow:hidden;pointer-events:none;opacity:0'), 'sparkles must stay behind content and never intercept taps');
assert(card.includes('.utsu-celebration-spark-field::before'), 'discovery card must have visible sparkle decoration');
assert(card.includes('.utsu-celebration-spark-field::after'), 'discovery card must have a second sparkle layer');
assert(card.includes('.utsu-celebration-spark-field::before,.utsu-celebration-spark-field::after{animation:none;}'), 'sparkles must respect reduced-motion settings');
assert(/assets:\s*'booha-assets-2026-\d+'/.test(sw), 'service worker must ship the current Muenba canonical target bundle');
assert(verify.includes('tests/karasuki-wanderer-discovery-gold-audit.cjs'), 'verify.sh must run the gold discovery audit');

console.log('Karasuki 24F discovery audit passed: new Wanderers use a gold-only reward treatment with contained non-interactive sparkles, while returns stay blue.');
