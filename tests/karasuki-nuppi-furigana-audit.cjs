#!/usr/bin/env node
'use strict';

// Pass 20D: every Nuppi dialogue line renders Japanese reading support.
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'js', 'karasuki.js'), 'utf8');
const furigana = fs.readFileSync(path.join(root, 'js', 'utsu-furigana.js'), 'utf8');
const page = fs.readFileSync(path.join(root, 'karasuki.html'), 'utf8');

function sourceSection(startName, endName) {
  const start = source.indexOf(startName);
  const end = source.indexOf(endName, start + 1);
  assert(start >= 0 && end > start, `could not inspect ${startName} Nuppi contract`);
  return source.slice(start, end);
}

const dialogue = sourceSection('const NUPPI_LINES = [', '/* ── Nuppi state ── */');
const opener = sourceSection('function openNuppiPop()', '/* ── Seasonal Karasuki visitor ──');

assert((dialogue.match(/\ben:\s*"/g) || []).length >= 30, 'Nuppi should retain the full dialogue line set');
assert(dialogue.includes('const NUPPI_FURIGANA = {'), 'Nuppi needs an authored furigana reading map');
for (const term of ['名前', '影', '考え', '見つけた', '地図', '足音', '心配', '持ち主', '思い出', '秘密']) {
  assert(dialogue.includes(`'${term}':`), `Nuppi furigana map should include ${term}`);
}

assert(opener.includes('saidTo(line, NUPPI_FURIGANA)') && source.includes('jpHTML: furi(text.jp, readings)'), 'Nuppi Japanese output must pass through the shared furigana helper');
const stage = fs.readFileSync(path.join(root, 'js', 'karasuki-meet.js'), 'utf8'), visitors = fs.readFileSync(path.join(root, 'js', 'karasuki-visitors.js'), 'utf8');
assert(stage.includes("$('.mt-jpText').innerHTML = p.jpHTML"), 'Nuppi Japanese output must render ruby markup as HTML');
assert(source.includes('function weeklyAkiyaState') && source.includes('function claimNuppiFlashlightCharge'), 'Nuppi must own the weekly flashlight-charge handoff');
assert(visitors.includes('onClick: take, stay: true') && opener.includes('take: claimNuppiFlashlightCharge') && source.includes('nuppiChargeClaimed'), 'Nuppi must expose a once-per-week flashlight-charge reward');
assert(source.includes('NUPPI_FLASHLIGHT_REWARD = 3') && source.includes('MAX_FLASHLIGHT_CHARGES = 5'), 'Nuppi must provide a useful weekly bundle with a safe inventory cap');
assert(source.includes('nuppiChargeClaimable') && source.includes('rgba(130,204,255,0.24)'), 'Nuppi must show the restrained blue Akiya glow when a charge is claimable');
const nuppiDraw = sourceSection('function drawNuppi(now)', 'function clickCheckNuppi');
assert(nuppiDraw.includes("NUPPI_GLOW_R * (nuppiChargeClaimable ? 0.95 : 1.4)"), 'claimable Nuppi must keep the blue glow close to her sprite');
assert(nuppiDraw.includes("NUPPI_GLOW_R * (nuppiChargeClaimable ? 0.42 : 0.55)"), 'claimable Nuppi must keep the blue core compact');
assert(!nuppiDraw.includes('chargeHalo'), 'claimable Nuppi must not draw a separate oversized blue halo');
assert(!nuppiDraw.includes('ctx.strokeStyle = \'rgba(185,221,255,0.92)\''), 'claimable Nuppi must not draw a blue ring');
assert(visitors.includes('A flashlight charge makes it vanish, but only for a little while.'), 'Nuppi must say what a flashlight charge does in the Akiya');
assert(furigana.includes('function sentence(value, readings)'), 'shared furigana renderer must remain available');
assert(page.includes('<script src="js/utsu-furigana.js"></script>'), 'Karasuki must load the furigana renderer before dialogue');

console.log('Karasuki 20D Nuppi furigana audit passed: the full Nuppi dialogue set uses authored readings and renders them in the popup.');
