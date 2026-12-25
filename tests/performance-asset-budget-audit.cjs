#!/usr/bin/env node
'use strict';

const assert = require('assert');
const childProcess = require('child_process');
const fs = require('fs');
const path = require('path');
const loadClassicScript = require('./helpers/load-classic-script.cjs');

const root = path.join(__dirname, '..');
const imageRoot = path.join(root, 'assets', 'img');
const seasonalRoot = path.join(imageRoot, 'seasonal');
const familyRoomRoot = path.join(root, 'assets', 'family-room');
const convertedRoots = [
  path.join(imageRoot, 'wanderers'),
  path.join(imageRoot, 'drifters'),
  path.join(imageRoot, 'grimmerglen', 'dance'),
  path.join(imageRoot, 'grimmerglen', 'marietta'),
  path.join(imageRoot, 'muenba', 'ghosts'),
];

function files(dir) {
  const result = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) result.push(...files(file));
    else if (/\.webp$/i.test(entry.name)) result.push(file);
  }
  return result;
}

function inspect(file) {
  const bytes = fs.readFileSync(file);
  assert.strictEqual(bytes.subarray(0, 4).toString('ascii'), 'RIFF', `${file} must have a RIFF header`);
  assert.strictEqual(bytes.subarray(8, 12).toString('ascii'), 'WEBP', `${file} must have a WebP signature`);
  const chunks = [];
  for (let offset = 12; offset + 8 <= bytes.length;) {
    const type = bytes.subarray(offset, offset + 4).toString('ascii');
    const size = bytes.readUInt32LE(offset + 4);
    chunks.push(type);
    offset += 8 + size + (size % 2);
  }
  return { bytes: bytes.length, chunks, vp8l: chunks.includes('VP8L'), lossy: chunks.includes('VP8 '), alpha: chunks.includes('ALPH') || (chunks.includes('VP8X') && (bytes[20] & 0x10) !== 0) };
}

const all = files(imageRoot);
const records = all.map(file => ({ file, ...inspect(file) }));
const vp8l = records.filter(record => record.vp8l);
const lossy = records.filter(record => record.lossy);
const converted = convertedRoots.flatMap(dir => files(dir)).filter(file => !file.endsWith('kurobane_shizuma-profile.webp'));
for (const file of converted) {
  const record = records.find(candidate => candidate.file === file);
  assert(record.lossy && record.alpha, `${path.relative(root, file)} must retain transparent lossy WebP encoding`);
  assert(record.bytes <= 1.5 * 1024 * 1024, `${path.relative(root, file)} is unexpectedly oversized after conversion`);
}

// Pass 8: the remaining lossless files are intentional and explicit. This
// prevents the deployed image set from quietly accumulating new VP8L files.
const losslessAllowlist = new Set([
  'utsuroba_icon.webp',
  'tree-arch.webp',
  'uhibon/chat-uhi.webp',
  'uhibon/uhi-st.webp',
  'uhibon/uhi-t1.webp',
  'uhibon/uhi-t2.webp',
  'uhibon/uhi-w.webp',
  'grimmerglen/booha_grimmerglen.webp',
  'grimmerglen/booha_grimmerglen_version_0.webp',
  'memory_box.webp',
  'juku-tree.webp',
  'karasuki/observer-1.webp',
  'karasuki/observer-2.webp',
  'muenba/muenba_logo.webp',
  'grimmerglen/collectibles/book.webp',
  'grimmerglen/collectibles/backpack.webp',
  'grimmerglen/collectibles/teddy_bear.webp',
  'grimmerglen/collectibles/pillow.webp',
  'grimmerglen/collectibles/ticket.webp',
  'grimmerglen/collectibles/banner.webp',
  'grimmerglen/collectibles/ball.webp',
  'grimmerglen/collectibles/to_go_coffee_cup.webp',
]);
const actualLossless = new Set(vp8l.map(record => path.relative(imageRoot, record.file)));
assert.deepStrictEqual([...actualLossless].sort(), [...losslessAllowlist].sort(), 'remaining VP8L files must match the intentional lossless allowlist');

// The root conversion keeps the source canvas dimensions and transparency
// contract stable for every live consumer.
const convertedRootDimensions = new Map([
  ['background-1.webp', [1536, 1024, false]],
  ['blue-boo.webp', [1024, 1024, true]],
  ['boo-moon.webp', [1024, 1024, true]],
  ['extra-boo-aqua.webp', [1024, 1024, true]],
  ['extra-boo-candy.webp', [1024, 1024, true]],
  ['extra-boo-gold.webp', [1254, 1254, true]],
  ['extra-boo-lime.webp', [1024, 1024, true]],
  ['extra-boo-mint.webp', [1024, 1024, true]],
  ['extra-boo-orange.webp', [1024, 1024, true]],
  ['extra-boo-peach.webp', [1024, 1024, true]],
  ['extra-boo-rose.webp', [1024, 1024, true]],
  ['extra-boo-sky.webp', [1024, 1024, true]],
  ['extra-boo-violet.webp', [1024, 1024, true]],
  ['green-boo.webp', [1024, 1024, true]],
  ['homework-tree.webp', [1536, 1024, true]],
  ['karasuki1-tree.webp', [1024, 1536, true]],
  ['karasuki2-tree.webp', [1024, 1536, true]],
  ['maze.webp', [1536, 1024, false]],
  ['pink-boo.webp', [1024, 1024, true]],
  ['purple-boo.webp', [1024, 1024, true]],
]);
for (const [relative, [width, height, hasAlpha]] of convertedRootDimensions) {
  const file = path.join(imageRoot, relative);
  const record = records.find(candidate => candidate.file === file);
  assert(record && record.lossy, `${relative} must use lossy VP8 encoding after root conversion`);
  assert.strictEqual(record.alpha, hasAlpha, `${relative} must preserve its transparency contract`);
  const dimensions = childProcess.execFileSync('ffprobe', [
    '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height',
    '-of', 'csv=p=0:s=x', file,
  ], { encoding: 'utf8' }).trim().split('x').map(Number);
  assert.deepStrictEqual(dimensions, [width, height], `${relative} must preserve its exact canvas dimensions`);
}

const losslessDimensions = new Map([
  ['utsuroba_icon.webp', [384, 576]],
  ['tree-arch.webp', [1536, 1024]],
  ['uhibon/chat-uhi.webp', [384, 384]],
  ['uhibon/uhi-st.webp', [384, 384]],
  ['uhibon/uhi-t1.webp', [384, 384]],
  ['uhibon/uhi-t2.webp', [384, 384]],
  ['uhibon/uhi-w.webp', [384, 384]],
]);
for (const [relative, [width, height]] of losslessDimensions) {
  const file = path.join(imageRoot, relative);
  const dimensions = childProcess.execFileSync('ffprobe', [
    '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height',
    '-of', 'csv=p=0:s=x', file,
  ], { encoding: 'utf8' }).trim().split('x').map(Number);
  assert.deepStrictEqual(dimensions, [width, height], `${relative} must keep its production display-resolution canvas`);
}

// Pass 9: use both local ceilings and a global ceiling. The file limits cover
// every deployed image directory, including future files outside convertedRoots.
const directoryBudgets = new Map([
  ['root', 8 * 1024 * 1024],
  ['seasonal', 20 * 1024 * 1024],
  ['drifters', 2.75 * 1024 * 1024],
  ['grimmerglen', 12.9 * 1024 * 1024],
  ['karasuki', 3.5 * 1024 * 1024],
  ['millersburg', 4 * 1024 * 1024],
  ['muenba', 9.2 * 1024 * 1024],
  ['utsuroba', 5.75 * 1024 * 1024],
  ['wanderers', 11.5 * 1024 * 1024],
  ['profile', 1.6 * 1024 * 1024],
  ['blitz', 1.4 * 1024 * 1024],
  ['menu', 0.5 * 1024 * 1024],
  ['cards', 1 * 1024 * 1024],
  ['talk-time', 3 * 1024 * 1024],
]);
for (const [directory, budget] of directoryBudgets) {
  const bytes = records
    .filter(record => {
      const relative = path.relative(imageRoot, record.file);
      return (relative.includes('/') ? relative.split('/')[0] : 'root') === directory;
    })
    .reduce((sum, record) => sum + record.bytes, 0);
  assert(bytes <= budget, `${directory} image payload exceeds ${budget} bytes (got ${bytes})`);
}

// Seasonal art: assets/img/seasonal/<look>/<world>/<file>.webp. The file list
// comes from js/core/seasonal-backgrounds.js (FILES, FILL), the same table the
// app uses, so the folders must match it exactly. Each world has a per-file
// ceiling; worlds with an in-play limit bound their defaults plus the largest
// set one look shows (its own files plus the ones it fills from another look).
const KiB = 1024;
const MiB = 1024 * 1024;
const seasonalTable = loadClassicScript(path.join(__dirname, '..', 'js', 'core', 'seasonal-backgrounds.js'));
const seasonalWorlds = new Map([
  ['karasuki', { defaults: path.join(imageRoot, 'karasuki'), defaultPrefix: 'karasuki/', fileCeiling: 300 * KiB, inPlay: 6.25 * MiB }],
  ['hub', { defaults: imageRoot, fileCeiling: 360 * KiB }],
  // Millersburg's rooms are more detailed than Karasuki's; at the same q75
  // they run 388-479 KiB.
  ['millersburg', { defaults: path.join(imageRoot, 'millersburg'), defaultPrefix: 'millersburg/', fileCeiling: 500 * KiB, inPlay: 12 * MiB }],
  // Fight arenas (1152x768); defaults run 110-124 KiB, seasonal 94-189 KiB.
  ['millersburg-encounters', { defaults: path.join(imageRoot, 'millersburg-encounters'), fileCeiling: 240 * KiB }],
]);
assert.deepStrictEqual([...seasonalWorlds.keys()].sort(), [...seasonalTable.WORLDS].sort(),
  'every world with seasonal art needs a budget line here (defaults, per-file ceiling)');
function webpDimensions(file) {
  return childProcess.execFileSync('ffprobe', [
    '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height',
    '-of', 'csv=p=0:s=x', file,
  ], { encoding: 'utf8' }).trim().split('x').map(Number);
}
assert(fs.existsSync(seasonalRoot), 'assets/img/seasonal must exist');
const tableLooks = seasonalTable.LOOK_NAMES.filter(look => seasonalTable.WORLDS.some(world => seasonalTable.hasLook(world, look)));
const lookEntries = fs.readdirSync(seasonalRoot, { withFileTypes: true }).filter(entry => !entry.name.startsWith('.'));
assert(lookEntries.every(entry => entry.isDirectory()), 'assets/img/seasonal must contain only look folders');
assert.deepStrictEqual(lookEntries.map(entry => entry.name).sort(), [...tableLooks].sort(),
  `assets/img/seasonal must hold exactly the looks in the table (${tableLooks.join(', ')})`);
const seasonalFileBytes = new Map();   // "look/world/file" -> bytes
for (const look of tableLooks) {
  const lookRoot = path.join(seasonalRoot, look);
  const expectedWorlds = seasonalTable.WORLDS.filter(world => seasonalTable.hasLook(world, look)).sort();
  const worldEntries = fs.readdirSync(lookRoot, { withFileTypes: true }).filter(entry => !entry.name.startsWith('.'));
  assert(worldEntries.every(entry => entry.isDirectory()), `seasonal/${look} must contain only world folders`);
  assert.deepStrictEqual(worldEntries.map(entry => entry.name).sort(), expectedWorlds,
    `seasonal/${look} must contain exactly its world folders (${expectedWorlds.join(', ')})`);
  for (const worldName of expectedWorlds) {
    const world = seasonalWorlds.get(worldName);
    const expectedNames = seasonalTable.FILES[worldName][look].map(name => `${name}.webp`);
    const worldRoot = path.join(lookRoot, worldName);
    const entries = fs.readdirSync(worldRoot, { withFileTypes: true }).filter(entry => !entry.name.startsWith('.'));
    assert(entries.every(entry => entry.isFile()), `seasonal/${look}/${worldName} must contain only image files`);
    assert.deepStrictEqual(entries.map(entry => entry.name).sort(), [...expectedNames].sort(),
      `seasonal/${look}/${worldName} must contain exactly the files the table lists`);
    for (const name of expectedNames) {
      const file = path.join(worldRoot, name);
      const relative = path.relative(imageRoot, file);
      const defaultFile = path.join(world.defaults, name);
      const record = records.find(candidate => candidate.file === file);
      assert(fs.existsSync(defaultFile), `${relative} must match an existing default by name`);
      assert(record && record.lossy, `${relative} must be lossy WebP`);
      assert(record.bytes <= world.fileCeiling, `${relative} exceeds the ${world.fileCeiling / KiB} KiB seasonal ${worldName} limit`);
      assert.deepStrictEqual(webpDimensions(file), webpDimensions(defaultFile),
        `${relative} must match its default's dimensions`);
      seasonalFileBytes.set(`${look}/${worldName}/${name.replace(/\.webp$/, '')}`, record.bytes);
    }
  }
}

// In play: a world's defaults plus the largest set one look shows.
for (const [worldName, world] of seasonalWorlds) {
  if (!world.inPlay) continue;
  const defaultBytes = records
    .filter(record => path.relative(imageRoot, record.file).startsWith(world.defaultPrefix))
    .reduce((sum, record) => sum + record.bytes, 0);
  let largest = 0;
  for (const look of seasonalTable.LOOK_NAMES) {
    if (!seasonalTable.hasLook(worldName, look)) continue;
    const fill = seasonalTable.FILL[worldName]?.[look];
    const files = new Set([...seasonalTable.FILES[worldName][look], ...(fill ? seasonalTable.FILES[worldName][fill] : [])]);
    let bytes = 0;
    for (const file of files) {
      const folder = seasonalTable.folderFor(worldName, file, look);
      bytes += seasonalFileBytes.get(`${folder}/${worldName}/${file}`) || 0;
    }
    largest = Math.max(largest, bytes);
  }
  assert(defaultBytes + largest <= world.inPlay,
    `${worldName} defaults plus its largest seasonal set exceed ${world.inPlay / MiB} MiB (got ${defaultBytes + largest} bytes)`);
}

records.forEach(record => {
  const relative = path.relative(imageRoot, record.file);
  if (losslessAllowlist.has(relative)) {
    assert(record.bytes <= 2 * 1024 * 1024, `${relative} exceeds the explicit lossless-file ceiling`);
  } else if (relative.startsWith('seasonal/')) {
    // Each world's own ceiling (seasonal/<look>/<world>/<file>); 300 KiB otherwise.
    const ceiling = seasonalWorlds.get(relative.split('/')[2])?.fileCeiling ?? 300 * KiB;
    assert(record.bytes <= ceiling, `${relative} exceeds the ${ceiling / KiB} KiB seasonal limit`);
  } else {
    assert(record.bytes <= 700 * 1024, `${relative} exceeds the deployed per-file image ceiling`);
  }
});

// Trophy Case pass (2026-10-22): count every raster under assets/img, not
// only WebP. The PNG source originals were deleted (their WebP twins ship),
// so the only non-WebP raster left is the small referenced Juku logo. Any new
// PNG/JPG/GIF must be converted or allowlisted here with its own ceiling.
const sourceOriginals = new Set();
const countedRasters = new Map([['juku-logo.png', 100 * 1024]]);
function rasters(dir) {
  const result = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) result.push(...rasters(file));
    else if (/\.(png|jpe?g|gif)$/i.test(entry.name)) result.push(file);
  }
  return result;
}
function runtimeSources(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['.git', 'node_modules', 'tests', 'assets', 'docs', 'tmp'].includes(entry.name)) continue;
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) runtimeSources(file, out);
    else if (/\.(js|html|css|json|webmanifest)$/i.test(entry.name)) out.push(file);
  }
  return out;
}
const runtimeText = runtimeSources(root).map(file => fs.readFileSync(file, 'utf8')).join('\n');
let rasterBytes = 0;
for (const file of rasters(imageRoot)) {
  const relative = path.relative(imageRoot, file);
  const bytes = fs.statSync(file).size;
  if (sourceOriginals.has(relative)) {
    assert(!runtimeText.includes(path.basename(relative)),
      `${relative} is a source original and must stay unreferenced (use its WebP twin)`);
    continue;
  }
  assert(countedRasters.has(relative), `${relative} is a non-WebP image; convert it to WebP or allowlist it with a ceiling`);
  assert(bytes <= countedRasters.get(relative), `${relative} exceeds its raster ceiling`);
  rasterBytes += bytes;
}

// Permanent trophy and weekly medal art is drawn at 72px (≈216px on a 3x
// phone): keep every medal small so the profile shelf decodes instantly.
records
  .filter(record => /^profile\/medal-[^/]+\.webp$/.test(path.relative(imageRoot, record.file)))
  .forEach(record => {
    const relative = path.relative(imageRoot, record.file);
    assert(record.bytes <= 48 * 1024, `${relative} exceeds the 48 KiB medal ceiling`);
    const [w, h] = childProcess.execFileSync('ffprobe', [
      '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height',
      '-of', 'csv=p=0:s=x', record.file,
    ], { encoding: 'utf8' }).trim().split('x').map(Number);
    assert(w <= 256 && h <= 256, `${relative} must be at most 256px (got ${w}x${h})`);
  });

// Smoothness comes from per-file, per-directory, in-play and decode ceilings
// plus lazy loading. This 84 MiB total includes every deployed seasonal look
// and bounds a full visit across worlds, not one student's initial download.
// (Raised from 64 to 76 MiB for Millersburg's Christmas and winter rooms, and
// to 79 MiB for the Talk Time House, then 80 MiB for the Drifters' speaking
// and reacting poses, 82 MiB for Akiya art, and 84 MiB for the Feed Booha rooms, Dec 2026.)
const totalBytes = records.reduce((sum, record) => sum + record.bytes, 0) + rasterBytes;
assert(totalBytes <= 84 * 1024 * 1024, `deployed image payload exceeds the 84 MiB performance budget (got ${totalBytes})`);

// Family Room lives outside assets/img, but its images are deployed just the
// same. Keep the six small authored Genkan overlays lossless for crisp alpha
// edges; room bases and Pataskala poses must use the normal 700 KiB ceiling.
const familyRoomFiles = files(familyRoomRoot);
const familyRoomRecords = familyRoomFiles.map(file => ({ file, ...inspect(file) }));
const familyLosslessAllowlist = new Set([
  'family-room/overlays/genkan_coat_turn.webp',
  'family-room/overlays/genkan_door_shadow.webp',
  'family-room/overlays/genkan_shoes_extra.webp',
  'family-room/overlays/genkan_threshold_talisman.webp',
  'family-room/overlays/genkan_umbrella_floor.webp',
  'family-room/overlays/genkan_wet_footprints.webp',
]);
const actualFamilyLossless = new Set(familyRoomRecords
  .filter(record => record.vp8l)
  .map(record => path.relative(path.join(root, 'assets'), record.file)));
assert.deepStrictEqual(
  [...actualFamilyLossless].sort(),
  [...familyLosslessAllowlist].sort(),
  'Family Room lossless WebPs must match the explicit overlay allowlist'
);
familyRoomRecords.forEach(record => {
  const relative = path.relative(path.join(root, 'assets'), record.file);
  assert(record.bytes <= 700 * 1024, `${relative} exceeds the 700 KiB Family Room image budget`);
});
const familyRoomBytes = familyRoomRecords.reduce((sum, record) => sum + record.bytes, 0);
assert(familyRoomBytes <= 3 * 1024 * 1024,
  `Family Room image payload exceeds the 3 MiB directory budget (got ${familyRoomBytes} bytes)`);

// Intro art lives outside assets/img (like Family Room) with its own budget.
// One 1536x1024 lossy WebP per world per look, built by tools/intro-art.py.
// default must cover every world; a seasonal look may leave a world out, and
// the intro player then shows that world's default picture.
const introRoot = path.join(root, 'assets', 'intro');
const INTRO_LOOKS = ['default', 'christmas', 'new-year', 'winter'];
const INTRO_WORLDS = ['akiya', 'grimmerglen', 'happy-house', 'happy-house-inside', 'hub', 'karasuki',
  'maze', 'millersburg', 'muenba', 'talk-time-house', 'utsuroba'];
const INTRO_AUDIO = ['happy-house.m4a', 'hub.m4a', 'karasuki.m4a', 'maze.m4a', 'muenba.m4a', 'utsuroba.m4a'];
assert.deepStrictEqual(fs.readdirSync(introRoot).filter(n => !n.startsWith('.')).sort(), [...INTRO_LOOKS, 'audio'].sort(),
  'assets/intro must hold only the named look folders and audio (a new look needs its budget line first)');
let introBytes = 0;
for (const look of INTRO_LOOKS) {
  const names = fs.readdirSync(path.join(introRoot, look)).filter(n => !n.startsWith('.')).sort();
  const worlds = names.map(n => n.replace(/\.webp$/, '')).sort();
  assert(names.every(n => n.endsWith('.webp')), `assets/intro/${look} must contain only .webp files`);
  assert(worlds.every(w => INTRO_WORLDS.includes(w)), `assets/intro/${look} has an unknown world (${worlds.join(', ')})`);
  if (look === 'default') assert.deepStrictEqual(worlds, INTRO_WORLDS, 'assets/intro/default must cover every intro world');
  for (const name of names) {
    const file = path.join(introRoot, look, name);
    const record = inspect(file);
    const relative = `assets/intro/${look}/${name}`;
    assert(record.lossy && !record.vp8l, `${relative} must be lossy WebP`);
    assert(record.bytes <= 480 * 1024, `${relative} exceeds the 480 KiB intro picture ceiling`);
    const [w, h] = childProcess.execFileSync('ffprobe', [
      '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height',
      '-of', 'csv=p=0:s=x', file,
    ], { encoding: 'utf8' }).trim().split('x').map(Number);
    assert(w === 1536 && h === 1024, `${relative} must be 1536x1024 (got ${w}x${h})`);
    introBytes += record.bytes;
  }
}
// Four looks (new-year holds three worlds so far) use about 7.6 MiB; the
// ceiling leaves room for New Year art for the other worlds.
assert(introBytes <= 10.5 * 1024 * 1024, `intro art exceeds the 10.5 MiB budget (got ${introBytes} bytes)`);
const introAudio = fs.readdirSync(path.join(introRoot, 'audio')).filter(n => !n.startsWith('.')).sort();
assert.deepStrictEqual(introAudio, INTRO_AUDIO, 'assets/intro/audio must hold exactly the named intro cues');
let introAudioBytes = 0;
for (const name of introAudio) {
  const bytes = fs.statSync(path.join(introRoot, 'audio', name)).size;
  assert(bytes <= 160 * 1024, `assets/intro/audio/${name} exceeds the 160 KiB intro cue ceiling`);
  introAudioBytes += bytes;
}
assert(introAudioBytes <= 768 * 1024, `intro audio exceeds the 768 KiB budget (got ${introAudioBytes} bytes)`);
// The intro title font (two Latin weights of Cinzel) and the Booha Invaders pair
// (Lilita One, and Mochiy Pop One cut down to kana and the game's kanji), with licences.
const fontNames = fs.readdirSync(path.join(root, 'assets', 'fonts')).filter(n => !n.startsWith('.')).sort();
assert.deepStrictEqual(fontNames, ['cinzel-600.woff2', 'cinzel-900.woff2', 'cinzel-OFL.txt', 'lilita-one-400.woff2', 'lilita-one-OFL.txt', 'mochiy-pop-one-OFL.txt', 'mochiy-pop-one-kana.woff2'], 'assets/fonts holds only the intro title and Booha Invaders fonts');
fontNames.filter(n => n.endsWith('.woff2')).forEach(n => {
  const kib = n === 'mochiy-pop-one-kana.woff2' ? 40 : 24;   // Japanese needs more letters
  assert(fs.statSync(path.join(root, 'assets', 'fonts', n)).size <= kib * 1024, `assets/fonts/${n} exceeds ${kib} KiB`);
});

// Blocks uses six small photographic rooms outside the shared assets/img tree.
const blockRoomRoot = path.join(root, 'assets', 'blocks', 'rooms');
const blockRooms = files(blockRoomRoot);
assert.deepStrictEqual(blockRooms.map(file => path.basename(file)).sort(),
  ['booha-brain.webp', 'factory.webp', 'ghost-kitchen.webp', 'golden-toilet.webp', 'mushroom.webp', 'upside-down.webp']);
let blockRoomBytes = 0;
for (const file of blockRooms) {
  const record = inspect(file);
  assert(record.lossy && !record.vp8l && !record.alpha, `${file} must be opaque lossy WebP`);
  assert(!record.chunks.includes('EXIF') && !record.chunks.includes('XMP '), `${file} must not carry image metadata`);
  assert(record.bytes <= 160 * 1024, `${file} exceeds the 160 KiB Blocks room budget`);
  const dimensions = childProcess.execFileSync('ffprobe', [
    '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height',
    '-of', 'csv=p=0:s=x', file,
  ], { encoding: 'utf8' }).trim();
  assert.strictEqual(dimensions, '768x1152', `${file} must be 768×1152`);
  blockRoomBytes += record.bytes;
}
assert(blockRoomBytes <= 1024 * 1024, 'Blocks room photographs exceed the 1 MiB budget');

const happyHouse = fs.readFileSync(path.join(root, 'happy_house.html'), 'utf8');
for (const cabinet of ['liar_machine', 'mister_happys_snap_test', 'tug-o-war_machine']) {
  const relative = `assets/happy_house/${cabinet}.webp`;
  assert(happyHouse.includes(`'${relative}'`), `${relative} must be used in Mister Happy's game room`);
  const record = inspect(path.join(root, relative));
  assert(record.lossy && record.alpha, `${relative} must use transparent lossy WebP`);
  assert(record.bytes <= 112 * 1024, `${relative} exceeds the 112 KiB arcade cabinet budget`);
}
console.log(`Asset budget audit passed: VP8L ${vp8l.length} files/${vp8l.reduce((s,r)=>s+r.bytes,0)} bytes; lossy ${lossy.length} files/${lossy.reduce((s,r)=>s+r.bytes,0)} bytes; assets/img, Family Room and intro ceilings pass; deployed image payload ${totalBytes} bytes; Family Room ${familyRoomBytes} bytes; intro art ${introBytes} bytes, intro audio ${introAudioBytes} bytes.`);
