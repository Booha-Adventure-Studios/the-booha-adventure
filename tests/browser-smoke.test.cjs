#!/usr/bin/env node
'use strict';

// A real browser smoke test for the most important student surfaces, plus
// one real game page (where "Booha is angry" is checked end to end).
// This intentionally uses Chrome's built-in DevTools Protocol instead of a
// third-party dependency: the repo is a static app and should not need a
// browser framework just to catch a boot-time exception or blank page.
const assert = require('assert');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const { spawn, execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SERVER = path.join(__dirname, 'serve-preview.cjs');
const CHROME_CANDIDATES = [
  process.env.CHROME_BIN,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean);

const ROUTES = [
  { name: 'Hub', path: '/index.html', selector: '#hubScene' },
  { name: 'Maze', path: '/maze.html', selector: '#mazeScene' },
  { name: 'Karasuki', path: '/karasuki.html?from=maze', selector: '#karasuki-app' },
  { name: 'Adventure Log', path: '/profile.html', selector: '#profile-content' },
  { name: 'Game (Say the Word)', path: '/game.html?week=pb_nov_w3&game=say-word', selector: '#game-mount > *', check: gameAngryCheck },
];

/* On a real game page: honest play leaves Booha calm; mashing makes him angry.
   Then every Web Audio effect is silent, effect clips are muted, the badge
   explains it, the English voice still plays new questions, and the record
   is kept under the signed-in student's id. */
async function gameAngryCheck(client) {
  const PEAK = `(async () => {
    const oc = new OfflineAudioContext(1, 4410, 44100);
    const o = oc.createOscillator(); o.frequency.value = 440; o.connect(oc.destination); o.start();
    const d = (await oc.startRendering()).getChannelData(0);
    let m = 0; for (let i = 0; i < d.length; i++) m = Math.max(m, Math.abs(d[i]));
    return m;
  })()`;
  const before = await evaluate(client, `(async () => ({
    loaded: !!window.BoohaAngry,
    angry: window.BoohaAngry ? BoohaAngry.isAngry() : null,
    peak: await ${PEAK},
  }))()`);
  assert.strictEqual(before.loaded, true, 'Game: game-angry.js is loaded');
  assert.strictEqual(before.angry, false, 'Game: Booha starts calm');
  assert.ok(before.peak > 0.5, 'Game: effects are audible before any silliness');

  const after = await evaluate(client, `(async () => {
    const button = [...document.querySelectorAll('#game-mount button')].find(b => b.offsetParent);
    if (!button) return { noButton: true };
    for (let i = 0; i < 16; i++) button.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    const fx = new Audio(GAME_CONFIG.sfxBase + 'ding.mp3');
    fx.play().catch(() => {});
    const badge = document.querySelector('.booha-angry');
    const uid = localStorage.getItem('booha_userid') || '';
    const keys = Object.keys(localStorage).filter(k => k.startsWith('booha-angry-'));
    return {
      angry: BoohaAngry.isAngry(),
      reason: BoohaAngry.reason(),
      badge: badge ? badge.textContent : '',
      peak: await ${PEAK},
      effectMuted: fx.muted,
      newQuestion: BoohaAngry.voiceOk(GAME_CONFIG.audioBase + 'smoke-question.mp3'),
      uid,
      keys,
    };
  })()`);
  assert.ok(!after.noButton, 'Game: a game button was on screen');
  assert.strictEqual(after.angry, true, 'Game: mashing makes Booha angry');
  assert.strictEqual(after.reason, 'mashing');
  assert.ok(after.badge.includes('Booha is angry! No sound.') && after.badge.includes('ブーハーが おこってるよ！おとは なし。'), 'Game: the badge explains it');
  assert.strictEqual(after.peak, 0, 'Game: Web Audio effects are silent');
  assert.strictEqual(after.effectMuted, true, 'Game: effect clips are muted');
  assert.strictEqual(after.newQuestion, true, 'Game: the English voice still plays a new question');
  assert.ok(after.uid, 'Game: a student is signed in');
  assert.ok(after.keys.length > 0 && after.keys.every(k => k.endsWith(':' + after.uid)), 'Game: the record is kept per student');
  console.log('Browser smoke passed: Game - calm for honest play, angry on mashing (effects silent, voice on, per-student record)');
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function findChrome() {
  for (const candidate of CHROME_CANDIDATES) {
    if (fs.existsSync(candidate)) return candidate;
  }
  for (const command of ['google-chrome', 'chromium', 'chromium-browser']) {
    try {
      return execFileSync('which', [command], { encoding: 'utf8' }).trim();
    } catch (_) {}
  }
  throw new Error('Chrome/Chromium not found; set CHROME_BIN to run the browser smoke test');
}

async function freePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return port;
}

function waitForLine(child, pattern, label, timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    let output = '';
    let timer;
    const finish = (error, value) => {
      clearTimeout(timer);
      child.stdout?.removeListener('data', onData);
      child.stderr?.removeListener('data', onData);
      child.removeListener('exit', onExit);
      if (error) reject(error);
      else resolve(value);
    };
    const onData = chunk => {
      output += String(chunk);
      const match = output.match(pattern);
      if (match) finish(null, match[1] || true);
    };
    const onExit = code => finish(new Error(`${label} exited with code ${code}\n${output}`));
    child.stdout?.on('data', onData);
    child.stderr?.on('data', onData);
    child.once('exit', onExit);
    timer = setTimeout(() => finish(new Error(`Timed out waiting for ${label}\n${output}`)), timeoutMs);
  });
}

// Chrome writes the actual bound port here when --remote-debugging-port=0.
// This avoids racing its stderr startup announcement or reserving a port
// that another process could claim before Chrome binds it.
async function waitForDebugPort(chrome, profileDir, timeoutMs = 45000) {
  const portFile = path.join(profileDir, 'DevToolsActivePort');
  const deadline = Date.now() + timeoutMs;
  let output = '';
  const onData = chunk => { output = (output + String(chunk)).slice(-12000); };
  chrome.stderr.on('data', onData);
  try {
    while (Date.now() < deadline) {
      if (chrome.exitCode !== null || chrome.signalCode !== null) {
        throw new Error(`Headless Chrome exited before its DevTools port was ready (${chrome.exitCode ?? chrome.signalCode})\n${output}`);
      }
      try {
        const port = Number(fs.readFileSync(portFile, 'utf8').split('\n')[0]);
        if (Number.isInteger(port) && port > 0 && port <= 65535) return port;
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
      await sleep(100);
    }
    throw new Error(`Timed out waiting for headless Chrome's DevTools port\n${output}`);
  } finally {
    chrome.stderr.removeListener('data', onData);
  }
}

async function waitForJson(url, predicate, label, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  let lastError = null;
  while (Date.now() < deadline) {
    try {
      const value = await fetch(url).then(response => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json();
      });
      if (predicate(value)) return value;
    } catch (error) {
      lastError = error;
    }
    await sleep(100);
  }
  throw new Error(`Timed out waiting for ${label}${lastError ? `: ${lastError.message}` : ''}`);
}

class CdpClient {
  constructor(webSocket) {
    this.webSocket = webSocket;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    webSocket.addEventListener('message', event => {
      const message = JSON.parse(String(event.data));
      if (message.id) {
        const pending = this.pending.get(message.id);
        if (!pending) return;
        this.pending.delete(message.id);
        if (message.error) pending.reject(new Error(message.error.message));
        else pending.resolve(message.result || {});
        return;
      }
      for (const listener of this.listeners.get(message.method) || []) listener(message.params || {});
    });
  }

  on(method, listener) {
    const listeners = this.listeners.get(method) || [];
    listeners.push(listener);
    this.listeners.set(method, listeners);
  }

  once(method, timeoutMs = 10000) {
    return new Promise((resolve, reject) => {
      let timer;
      const listener = value => {
        clearTimeout(timer);
        const listeners = this.listeners.get(method) || [];
        this.listeners.set(method, listeners.filter(item => item !== listener));
        resolve(value);
      };
      this.on(method, listener);
      timer = setTimeout(() => reject(new Error(`Timed out waiting for CDP event ${method}`)), timeoutMs);
    });
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.webSocket.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    try { this.webSocket.close(); } catch (_) {}
  }
}

async function connectWebSocket(url) {
  const webSocket = new WebSocket(url);
  await new Promise((resolve, reject) => {
    webSocket.addEventListener('open', resolve, { once: true });
    webSocket.addEventListener('error', reject, { once: true });
  });
  return new CdpClient(webSocket);
}

async function stopProcess(child) {
  if (!child || child.exitCode !== null) return;
  await new Promise(resolve => {
    const timer = setTimeout(() => {
      if (child.exitCode === null) child.kill('SIGKILL');
      resolve();
    }, 2000);
    child.once('exit', () => {
      clearTimeout(timer);
      resolve();
    });
    child.kill('SIGTERM');
  });
}

async function evaluate(client, expression) {
  const result = await client.send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.exception?.description || 'Runtime.evaluate failed');
  }
  return result.result?.value;
}

async function waitForRoute(client, route, baseUrl) {
  const url = `${baseUrl}${route.path}`;
  const load = client.once('Page.loadEventFired', 15000).catch(() => null);
  await client.send('Page.navigate', { url });
  await load;

  const deadline = Date.now() + 8000;
  let state;
  while (Date.now() < deadline) {
    state = await evaluate(client, `(() => {
      const body = document.body;
      const target = document.querySelector(${JSON.stringify(route.selector)});
      const style = body ? getComputedStyle(body) : null;
      const rect = body ? body.getBoundingClientRect() : null;
      return {
        ready: document.readyState,
        tokenChecking: document.documentElement.classList.contains('token-checking'),
        target: !!target,
        children: body ? body.children.length : 0,
        text: body ? body.innerText.trim().slice(0, 120) : '',
        visible: !!body && !!style && style.visibility !== 'hidden' && style.display !== 'none'
          && !!rect && rect.width > 0 && rect.height > 0,
      };
    })()`);
    if (state.ready !== 'loading' && !state.tokenChecking && state.target && state.visible && state.children > 0) break;
    await sleep(100);
  }
  // Keep the listeners active after the first visible surface. Delayed boot
  // work includes Maze arrival timers and Karasuki's first popup scheduling.
  await sleep(2000);
  assert.ok(state, `${route.name}: browser returned no document state`);
  assert.strictEqual(state.tokenChecking, false, `${route.name}: token gate remained visible`);
  assert.strictEqual(state.target, true, `${route.name}: expected surface ${route.selector} was not mounted`);
  assert.strictEqual(state.visible, true, `${route.name}: document is blank or hidden`);
  assert.ok(state.children > 0, `${route.name}: body has no rendered children`);
  return state;
}

// DEV unlocks are applied via the actual Karasuki checkboxes, then each
// destination must accept the unlock across a fresh document load.
async function devUnlockCheck(client, baseUrl) {
  const forest = { name: 'DEV Karasuki', path: '/karasuki.html?from=maze', selector: '#karasuki-app' };
  await waitForRoute(client, forest, baseUrl);
  const savedBefore = await evaluate(client, `JSON.stringify(BoohaAdventure.save.load().weekly.unlockedBonusGames)`);
  const unlocked = await evaluate(client, `(() => {
    b_3910();
    for (const id of ['dev-all-games', 'dev-utsuroba', 'dev-muenba', 'dev-grimmerglen']) document.getElementById(id).click();
    return BoohaUnlockSystem.isBonusGameUnlocked('booha_blocks');
  })()`);
  assert.strictEqual(unlocked, true, 'DEV panel opens the arcade');
  const arcade = [
    ['booha_blocks.html', 'booha_blocks', '#homeScreen'],
    ['booha_invaders.html', 'booha_invaders', '#startOverlay'],
    ['feed_booha.html', 'feed_booha', '#homeCard'],
    ['booha_destruction.html', 'booha_destruction', '#homeCard'],
    ['booha-dash/play.html?from=karasuki', 'booha_dash', '#stage'],
  ];
  for (const [path, id, selector] of arcade) {
    await waitForRoute(client, { name: `DEV ${id}`, path: '/' + path, selector }, baseUrl);
    assert.strictEqual(await evaluate(client, `BoohaUnlockSystem.isBonusGameUnlocked('${id}') && !document.documentElement.classList.contains('bonus-checking')`), true, `${id}: destination gate opens`);
  }
  await waitForRoute(client, forest, baseUrl);
  const state = await evaluate(client, `(() => {
    b_3910();
    const box = document.getElementById('dev-all-games');
    const wasChecked = box.checked;
    box.click();
    return { wasChecked, locked: !BoohaUnlockSystem.isBonusGameUnlocked('booha_blocks'), saved: JSON.stringify(BoohaAdventure.save.load().weekly.unlockedBonusGames) };
  })()`);
  assert.deepStrictEqual(state, { wasChecked: true, locked: true, saved: savedBefore }, 'DEV override persists, can be disabled, and leaves earned arcade unlocks alone');
  await waitForRoute(client, { name: 'DEV Akiya', path: '/akiya.html', selector: '#ak-title' }, baseUrl);
  assert.strictEqual(await evaluate(client, `BoohaUnlockSystem.isBonusGameUnlocked('akiya') && !document.getElementById('ak-enter').hidden`), true, 'Akiya opens from the Utsuroba DEV switch');
  const worlds = ['utsuroba', 'muenba', 'grimmerglen'];
  for (const world of worlds) {
    await waitForRoute(client, { name: `DEV ${world}`, path: `/${world}.html?from=karasuki&dev=1`, selector: `#${world}-app` }, baseUrl);
  }
  // A developer can also return when the individual switches are off.
  await evaluate(client, `(() => {
    for (const world of ['utsuroba', 'muenba', 'grimmerglen']) BoohaUnlockSystem.setDevUnlock(world, false);
    sessionStorage.setItem('grimmerglen_return_room', 'room_14');
  })()`);
  await waitForRoute(client, { name: 'DEV world return', path: '/karasuki.html', selector: '#karasuki-app' }, baseUrl);
  console.log('Browser smoke passed: DEV switches survive navigation to all five arcade games, Akiya and three output worlds, and the return to Karasuki.');
}

// Verify the real seasonal images decode in the shared restore screen, and
// the Maze's portrait prompt follows the phone orientation in the browser.
async function transitionCheck(client, baseUrl) {
  const worlds = [
    ['index.html', '#hubScene', 'hub'],
    ['maze.html', '#mazeScene', 'maze'],
    ['karasuki.html?from=maze', '#karasuki-app', 'karasuki'],
    ['millersburg.html', '#mb-loading', 'millersburg'],
    ['utsuroba.html?from=karasuki&dev=1', '#utsuroba-app', 'utsuroba'],
    ['muenba.html?from=karasuki&dev=1', '#muenba-app', 'muenba'],
    ['grimmerglen.html?from=karasuki&dev=1', '#grimmerglen-app', 'grimmerglen'],
    ['akiya.html', '#ak-title', 'akiya'],
    ['happy_house.html', '#hh-app', 'happy-house'],
    ['talk-time-house.html', '#th-canvas', 'talk-time-house'],
  ];
  for (const [file, selector, picture] of worlds) {
    const path = `/${file}${file.includes('?') ? '&' : '?'}intro-season=winter`;
    await waitForRoute(client, { name: `Transition ${picture}`, path, selector }, baseUrl);
    const state = await evaluate(client, `(async () => {
      BoohaWait.hold('sync');
      const img = document.querySelector('#booha-wait .bs-pic');
      await img.decode();
      const state = { src: img.getAttribute('src'), loaded: img.naturalWidth > 0,
        status: document.querySelector('#booha-wait .bs-note').textContent,
        artIsScene: !document.querySelector('#booha-wait .bs-who svg') };
      BoohaWait.release('sync');
      return state;
    })()`);
    assert.ok(state.src.endsWith(`/assets/intro/winter/${picture}.webp`), `${picture}: seasonal restore image ${state.src}`);
    assert.ok(state.loaded && state.status.includes('Restoring your adventure') && state.artIsScene, `${picture}: visible world art and restore status`);
  }

  await waitForRoute(client, { name: 'Maze portrait prompt', path: '/maze.html?intro-season=christmas', selector: '#mazeScene' }, baseUrl);
  await client.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await sleep(1000);
  const portrait = await evaluate(client, `(async () => {
    const el = document.getElementById('rotateOverlay');
    const img = el.querySelector('.bs-pic');
    await img.decode();
    return { visible: getComputedStyle(el).display !== 'none', src: img.getAttribute('src'), prompt: el.querySelector('.bs-big').textContent };
  })()`);
  assert.ok(portrait.visible && portrait.src.endsWith('/assets/intro/christmas/maze.webp') && portrait.prompt === 'Turn me!', 'Maze portrait: seasonal scene and rotation instruction');
  await client.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: true });
  await sleep(700);
  assert.strictEqual(await evaluate(client, `getComputedStyle(document.getElementById('rotateOverlay')).display`), 'none', 'Maze landscape: prompt clears');
  await client.send('Emulation.clearDeviceMetricsOverride');
  console.log('Browser smoke passed: seasonal restore artwork decodes in ten destinations, and the Maze portrait prompt clears when rotated.');
}

async function main() {
  const chromePath = findChrome();
  const serverPort = await freePort();
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'booha-browser-smoke-'));
  const server = spawn(process.execPath, [SERVER], {
    cwd: ROOT,
    env: { ...process.env, JUKU_PREVIEW_PORT: String(serverPort) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const chrome = spawn(chromePath, [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-networking',
    '--disable-dev-shm-usage',
    '--remote-debugging-port=0',
    `--user-data-dir=${profileDir}`,
    '--window-size=1280,900',
    'about:blank',
  ], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });

  let client;
  try {
    const [, chromePort] = await Promise.all([
      waitForLine(server, /Booha preview:/, 'preview server'),
      waitForDebugPort(chrome, profileDir),
    ]);
    const version = await waitForJson(
      `http://127.0.0.1:${chromePort}/json/version`,
      value => !!value.webSocketDebuggerUrl,
      'Chrome DevTools endpoint', 30000
    );
    const page = await waitForJson(
      `http://127.0.0.1:${chromePort}/json/list`,
      list => list.some(item => item.type === 'page' && item.webSocketDebuggerUrl),
      'Chrome page target', 30000
    );
    const pageTarget = page.find(item => item.type === 'page' && item.webSocketDebuggerUrl);
    client = await connectWebSocket(pageTarget.webSocketDebuggerUrl || version.webSocketDebuggerUrl);
    await client.send('Page.enable');
    await client.send('Runtime.enable');
    await client.send('Log.enable');

    const browserErrors = [];
    client.on('Runtime.consoleAPICalled', event => {
      if (event.type !== 'error') return;
      const message = (event.args || []).map(arg => arg.value ?? arg.description ?? '').join(' ');
      browserErrors.push(`console.error: ${message}`);
    });
    client.on('Runtime.exceptionThrown', event => {
      const description = event.exceptionDetails?.exception?.description
        || event.exceptionDetails?.text
        || 'uncaught exception';
      browserErrors.push(`uncaught exception: ${description}`);
    });
    client.on('Log.entryAdded', event => {
      if (event.entry?.level !== 'error') return;
      browserErrors.push(`browser log: ${event.entry.text || 'error'}`);
    });

    const baseUrl = `http://127.0.0.1:${serverPort}`;
    for (const route of ROUTES) {
      browserErrors.length = 0;
      const state = await waitForRoute(client, route, baseUrl);
      if (route.check) await route.check(client, state);
      assert.deepStrictEqual(browserErrors, [], `${route.name}: browser errors\n${browserErrors.join('\n')}`);
      console.log(`Browser smoke passed: ${route.name} (${state.children} body children)`);
    }
    console.log('Browser smoke passed: hub, Maze, Karasuki, Adventure Log and a game rendered for preview-student with no console errors; Booha is angry works on the game page.');
    await devUnlockCheck(client, baseUrl);
    await transitionCheck(client, baseUrl);
  } finally {
    client?.close();
    await Promise.all([stopProcess(chrome), stopProcess(server)]);
    fs.rmSync(profileDir, { recursive: true, force: true });
  }
}

main().catch(error => {
  console.error(`Browser smoke failed: ${error.stack || error.message}`);
  process.exitCode = 1;
});
