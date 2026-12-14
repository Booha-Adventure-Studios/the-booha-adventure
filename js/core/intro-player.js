/*
 * Intro player: one world picture, a slow camera move, the title, an effect
 * layer and the intro's sound, all timed from one clock (the audio's).
 * Settings: js/core/intro-config.js. Sounds for worlds without a recorded
 * cue: js/core/intro-stings.js. The weekly once-per-week rule stays with the
 * caller (js/core/intro-videos.js).
 *
 *   BoohaIntroPlayer.unlock()          call inside the student's tap, before any
 *                                      wait or fade, so iPads allow the sound
 *   BoohaIntroPlayer.preload(id)       optional, warms the picture and sound
 *   BoohaIntroPlayer.play(id, opts)    -> Promise<'ended' | 'skipped' | 'error'>
 *   BoohaIntroPlayer.close()           removes the intro layer
 *
 * play() covers the page with a black layer, plays the intro and resolves;
 * the layer stays black so the caller can navigate without a flash. A tap or
 * Escape skips. If the picture can't load it resolves 'error' at once; if
 * only the sound fails it plays silently. If the audio clock doesn't move
 * (a suspended context on an older iPad), the intro carries on silently on
 * the wall clock, and it always finishes within 2 s of its length. Reduced motion: no camera move or
 * effects, the title simply fades in.
 *
 * opts: season ({look, snow}, default: today's phase or ?intro-season=),
 *       container (element to play inside, default: the whole page),
 *       keep (true: leave the black layer up; default true).
 * BoohaIntroPlayer.configure({ root, fonts, audioExt }) changes asset paths.
 */
(function (root) {
  'use strict';

  const C = root.BoohaIntroConfig;
  const paths = { root: C ? C.ROOT : 'assets/intro', fonts: 'assets/fonts', audioExt: null };
  const LOAD_TIMEOUT_MS = 6000;
  const CLOCK_GRACE_S = 0.35;   // audio clock must move within this, or the intro runs on the wall clock
  const BACKSTOP_S = 2;         // whatever happens, finish this long after the intro's length
  let ctx = null;
  const buffers = {};
  const pending = {};
  let fontsPromise = null;
  let styled = false;
  let active = null;

  const clamp = v => Math.min(1, Math.max(0, v));
  const sine = t => -(Math.cos(Math.PI * clamp(t)) - 1) / 2;
  const outCubic = t => 1 - Math.pow(1 - clamp(t), 3);
  const reducedMotion = () => {
    try { return root.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) { return false; }
  };

  function configure(next) { Object.assign(paths, next || {}); }

  function audioContext() {
    if (!ctx) {
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC(); } catch (_) { return null; }
    }
    return ctx;
  }

  // Inside the tap: wake the audio context and play one silent sample.
  function unlock() {
    const c = audioContext();
    if (!c) return null;
    try {
      if (c.state !== 'running') c.resume().catch(() => {});
      const b = c.createBuffer(1, 1, 22050), s = c.createBufferSource();
      s.buffer = b; s.connect(c.destination); s.start(0);
    } catch (_) {}
    return c;
  }

  function decode(c, data) {
    return new Promise((resolve, reject) => {
      const r = c.decodeAudioData(data, resolve, reject);
      if (r && typeof r.then === 'function') r.then(resolve, reject);
    });
  }

  function soundFor(world) {
    const key = world.audio || `sting:${world.sting}`;
    if (buffers[key]) return Promise.resolve(buffers[key]);
    if (pending[key]) return pending[key];
    let job;
    if (world.audio) {
      const file = paths.audioExt ? world.audio.replace(/\.m4a$/, paths.audioExt) : world.audio;
      job = fetch(`${paths.root}/audio/${file}`)
        .then(r => { if (!r.ok) throw new Error(`intro audio ${r.status}`); return r.arrayBuffer(); })
        .then(data => { const c = audioContext(); if (!c) throw new Error('no audio'); return decode(c, data); });
    } else {
      job = root.BoohaIntroStings ? root.BoohaIntroStings.render(world.sting) : Promise.reject(new Error('no stings'));
    }
    pending[key] = job.then(b => { buffers[key] = b; delete pending[key]; return b; },
      e => { delete pending[key]; throw e; });
    return pending[key];
  }

  const images = {};
  function picture(src) {
    if (!images[src]) {
      const img = new Image();
      img.decoding = 'async';
      img.src = src;
      images[src] = { img, ready: (img.decode ? img.decode() : new Promise((ok, no) => { img.onload = ok; img.onerror = no; })) };
      images[src].ready.catch(() => { delete images[src]; });
    }
    return images[src];
  }

  function injectStyle() {
    if (styled) return;
    styled = true;
    const css = `
@font-face{font-family:BoohaIntroTitle;font-weight:600;font-display:block;src:url(${paths.fonts}/cinzel-600.woff2) format('woff2')}
@font-face{font-family:BoohaIntroTitle;font-weight:900;font-display:block;src:url(${paths.fonts}/cinzel-900.woff2) format('woff2')}
.bi-layer{position:fixed;inset:0;z-index:2147483000;background:#000;overflow:hidden;cursor:pointer;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;touch-action:manipulation}
.bi-layer.bi-in{position:absolute}
.bi-shot{position:absolute;left:0;top:0;transform-origin:0 0;will-change:transform,opacity;backface-visibility:hidden;pointer-events:none}
.bi-fx,.bi-veil,.bi-glow{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.bi-veil{background:#000}
.bi-glow{background:radial-gradient(ellipse 46% 30% at 50% 50%,rgba(0,0,0,.72),rgba(0,0,0,.35) 55%,transparent 100%);opacity:0}
.bi-title{position:absolute;left:0;right:0;top:50%;transform:translateY(-50%);text-align:center;pointer-events:none;line-height:1.02;font-family:BoohaIntroTitle,Georgia,serif}
.bi-k{display:block;font-size:calc(var(--bi-w)*.032);font-weight:600;letter-spacing:.32em;padding-left:.32em;color:#d9c9a3;opacity:0;margin-bottom:.35em;filter:drop-shadow(0 .06em .12em rgba(0,0,0,.9))}
.bi-l{display:block;font-size:calc(var(--bi-w)*var(--bi-fs));font-weight:900;white-space:nowrap;filter:drop-shadow(0 .03em 0 #1a120a) drop-shadow(0 .06em .16em rgba(0,0,0,.85)) drop-shadow(0 0 .35em rgba(150,185,215,.22))}
.bi-c{display:inline-block;opacity:0;will-change:transform,opacity,filter;background:linear-gradient(180deg,#fdf6e4 0%,#eadbb6 42%,#b9955a 78%,#7d5c2e 100%);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;color:#eadbb6}
.bi-s{display:inline-block;width:.3em}`;
    const tag = document.createElement('style');
    tag.textContent = css;
    document.head.appendChild(tag);
  }

  function fonts() {
    if (!fontsPromise) {
      injectStyle();
      fontsPromise = document.fonts && document.fonts.load
        ? Promise.all([document.fonts.load('900 40px BoohaIntroTitle', 'A'), document.fonts.load('600 40px BoohaIntroTitle', 'a')]).catch(() => {})
        : Promise.resolve();
    }
    return fontsPromise;
  }

  function currentSeason() {
    const preview = C.previewSeason(root.location && root.location.search);
    if (preview) return preview;
    return root.BoohaSkins ? C.seasonFor(root.BoohaSkins) : C.DEFAULT_SEASON;
  }

  function preload(id, season) {
    const world = C && C.WORLDS[id];
    if (!world) return Promise.resolve();
    const look = (season || currentSeason()).look;
    const shots = C.shotsFor(id, look);
    return Promise.all([fonts(), soundFor(world).catch(() => null),
      ...shots.map(s => picture(C.pictureSrc(s.picture, look, paths.root)).ready)]).catch(() => {});
  }

  // Cover the stage with the picture, centred on (x, y), at zoom z (>= 1).
  function place(iw, ih, w, h, x, y, z) {
    const s = Math.max(w / iw, h / ih) * z, dw = iw * s, dh = ih * s;
    const tx = Math.min(0, Math.max(w - dw, w / 2 - x * dw));
    const ty = Math.min(0, Math.max(h - dh, h / 2 - y * dh));
    return { s, tx, ty };
  }

  // ── effects ───────────────────────────────────────────────────────────
  let glowSprite = null;
  const tints = {};
  function sprite(color) {
    if (!glowSprite) {
      glowSprite = document.createElement('canvas'); glowSprite.width = glowSprite.height = 64;
      const g = glowSprite.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    }
    if (!tints[color]) {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const g = c.getContext('2d'); g.drawImage(glowSprite, 0, 0);
      g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, 64, 64);
      tints[color] = c;
    }
    return tints[color];
  }
  const rnd = i => { const v = Math.sin(i * 127.1 + 3.7) * 43758.5; return v - Math.floor(v); };

  function drawEffect(g, kind, t, w, h, emit) {
    const area = (w * h) / (800 * 600);
    if (kind === 'snow-light' || kind === 'snow-heavy') {
      const n = Math.round((kind === 'snow-heavy' ? 170 : 70) * area);
      g.fillStyle = '#fff';
      for (let i = 0; i < n; i++) {
        const r = 0.6 + rnd(i) * 2.4, sp = 0.05 + rnd(i + 99) * 0.08;
        const y = ((rnd(i + 7) + t * sp * (1 + r * 0.4)) % 1.05) * h;
        const x = ((rnd(i + 13) + 0.012 * Math.sin(t * 1.1 + i) + t * 0.006) % 1) * w;
        g.globalAlpha = 0.35 + 0.18 * r; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      }
    } else if (kind === 'fireflies') {
      const n = Math.round(26 * area);
      for (let i = 0; i < n; i++) {
        const x = (rnd(i) + 0.03 * Math.sin(t * 0.6 + i * 2)) * w, y = (0.45 + 0.5 * rnd(i + 5) + 0.03 * Math.cos(t * 0.5 + i)) * h;
        const a = Math.max(0, Math.sin(t * 1.7 + i * 2.3)); g.globalAlpha = 0.85 * a;
        g.drawImage(sprite('#ffd879'), x - 9, y - 9, 18, 18);
      }
    } else if (kind === 'mist') {
      for (let i = 0; i < 7; i++) {
        const x = ((rnd(i) + t * 0.02 * (i % 2 ? 1 : -1)) % 1.3 - 0.15) * w, y = (0.62 + 0.25 * rnd(i + 3)) * h, r = w * (0.3 + 0.15 * rnd(i + 8));
        g.globalAlpha = 0.16; g.drawImage(sprite('#c9d6e0'), x - r, y - r * 0.35, r * 2, r * 0.7);
      }
    } else if (kind === 'embers' || kind === 'sparks') {
      const n = Math.round((kind === 'embers' ? 22 : 16) * area);
      for (let i = 0; i < n; i++) {
        const life = (t * (0.25 + rnd(i) * 0.2) + rnd(i + 4)) % 1;
        const ox = kind === 'embers' && emit ? emit.x : (0.15 + 0.7 * rnd(i + 11)) * w;
        const oy = kind === 'embers' && emit ? emit.y : (0.7 + 0.2 * rnd(i + 12)) * h;
        const x = ox + (rnd(i + 2) - 0.5) * w * 0.12 + Math.sin(t * 2 + i) * 6, y = oy - life * h * 0.35;
        g.globalAlpha = (1 - life) * 0.9; g.drawImage(sprite('#ff9a3c'), x - 5, y - 5, 10, 10);
      }
    } else if (kind === 'orbs') {
      for (let i = 0; i < 9; i++) {
        const x = (0.1 + 0.8 * rnd(i) + 0.04 * Math.sin(t * 0.4 + i)) * w, y = (0.35 + 0.45 * rnd(i + 3) + 0.03 * Math.sin(t * 0.7 + i * 2)) * h;
        const a = 0.45 + 0.35 * Math.sin(t * 1.3 + i * 1.7), r = 10 + 8 * rnd(i + 9);
        g.globalAlpha = a; g.drawImage(sprite('#bfe3ff'), x - r, y - r, r * 2, r * 2);
      }
    } else if (kind === 'leaves') {
      const cols = ['#c8501e', '#e08a2a', '#a8321c', '#d9a13b'], n = Math.round(24 * area);
      for (let i = 0; i < n; i++) {
        const y = ((rnd(i + 7) + t * (0.06 + rnd(i) * 0.05)) % 1.1 - 0.05) * h;
        const x = ((rnd(i + 3) + 0.05 * Math.sin(t * 1.4 + i) + t * 0.02) % 1) * w, rot = t * (1 + rnd(i)) + i;
        g.save(); g.translate(x, y); g.rotate(rot); g.scale(1, 0.35 + 0.65 * Math.abs(Math.sin(t * 2 + i)));
        g.globalAlpha = 0.9; g.fillStyle = cols[i % 4]; g.beginPath(); g.ellipse(0, 0, 6, 3.2, 0, 0, 7); g.fill(); g.restore();
      }
    } else if (kind === 'sparkles') {
      const cols = ['#ffd1f0', '#d9c6ff', '#bfefff', '#fff2b8'];
      for (let i = 0; i < 30; i++) {
        const x = (0.05 + 0.9 * rnd(i) + 0.02 * Math.sin(t * 0.7 + i)) * w, y = (1 - ((t * 0.05 + rnd(i + 7)) % 1)) * h;
        g.globalAlpha = 0.5 + 0.5 * Math.sin(t * 3 + i); g.drawImage(sprite(cols[i % 4]), x - 9, y - 9, 18, 18);
      }
    } else if (kind === 'dust') {
      g.fillStyle = '#ffe9c2';
      for (let i = 0; i < 40; i++) {
        const x = ((rnd(i) + t * 0.01 + 0.02 * Math.sin(t * 0.5 + i)) % 1) * w, y = ((rnd(i + 3) + t * 0.008 * (i % 2 ? 1 : -1) + 1) % 1) * h;
        g.globalAlpha = 0.25 + 0.25 * Math.sin(t * 1.5 + i); g.beginPath(); g.arc(x, y, 0.7 + rnd(i + 5) * 1.3, 0, 7); g.fill();
      }
    }
    g.globalAlpha = 1;
  }

  // ── one intro ─────────────────────────────────────────────────────────
  function build(world, shots, look, holder) {
    injectStyle();
    const layer = document.createElement('div');
    layer.className = holder === document.body ? 'bi-layer' : 'bi-layer bi-in';
    layer.setAttribute('role', 'presentation');
    const imgs = shots.map(s => {
      const img = document.createElement('img');
      img.className = 'bi-shot'; img.alt = ''; img.draggable = false;
      img.src = C.pictureSrc(s.picture, look, paths.root);
      layer.appendChild(img);
      return img;
    });
    const fx = document.createElement('canvas'); fx.className = 'bi-fx';
    const glow = document.createElement('div'); glow.className = 'bi-glow';
    const title = document.createElement('div'); title.className = 'bi-title';
    let html = world.kicker ? `<span class="bi-k">${world.kicker}</span>` : '';
    world.lines.forEach((line, i) => {
      html += `<span class="bi-l" style="--bi-fs:${world.size[i] || 0.1}">` +
        [...line].map(ch => (ch === ' ' ? '<span class="bi-s"></span>' : `<span class="bi-c">${ch}</span>`)).join('') + '</span>';
    });
    title.innerHTML = html;
    const veil = document.createElement('div'); veil.className = 'bi-veil';
    layer.append(fx, glow, title, veil);
    holder.appendChild(layer);
    return { layer, imgs, fx, g: fx.getContext('2d'), glow, title, veil,
      kicker: title.querySelector('.bi-k'), lines: [...title.querySelectorAll('.bi-l')] };
  }

  function play(id, opts = {}) {
    const world = C && C.WORLDS[id];
    if (!world || typeof document === 'undefined') return Promise.resolve('error');
    unlock();
    close();
    const season = opts.season || currentSeason();
    const shots = C.shotsFor(id, season.look);
    const holder = opts.container || document.body;
    const still = reducedMotion();
    const ui = build(world, shots, season.look, holder);
    const run = { ui, done: null, raf: 0, src: null, finished: false };
    active = run;

    return new Promise(resolve => {
      const finish = result => {
        if (run.finished) return;
        run.finished = true;
        cancelAnimationFrame(run.raf);
        if (run.src) { try { run.src.stop(); } catch (_) {} }
        document.removeEventListener('visibilitychange', onVisibility);
        document.removeEventListener('keydown', onKey);
        ui.veil.style.opacity = 1;
        if (opts.keep === false) close();
        resolve(result);
      };
      run.done = finish;
      const skip = () => {
        if (run.finished || !run.started) return;
        const from = parseFloat(ui.veil.style.opacity) || 0, at = performance.now();
        if (run.src) { try { run.src.stop(); } catch (_) {} run.src = null; }
        run.skipping = true;
        const step = () => {
          const k = clamp((performance.now() - at) / 300);
          ui.veil.style.opacity = from + (1 - from) * k;
          if (k < 1) requestAnimationFrame(step); else finish('skipped');
        };
        step();
      };
      const onKey = e => { if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') skip(); };
      let pausedAt = null;
      const onVisibility = () => {
        if (!run.clock) return;
        if (document.hidden) {
          pausedAt = run.clock(); run.hiddenAt = performance.now() / 1000;
          if (ctx && run.src) ctx.suspend().catch(() => {});
        } else if (pausedAt !== null) {
          const at = pausedAt;
          run.pausedTotal = (run.pausedTotal || 0) + (performance.now() / 1000 - run.hiddenAt);
          if (ctx && run.src) ctx.resume().catch(() => {});
          if (run.resumeWall) run.resumeWall(at);
          pausedAt = null;
        }
      };
      ui.layer.addEventListener('click', skip);
      document.addEventListener('keydown', onKey);
      document.addEventListener('visibilitychange', onVisibility);

      const timeout = new Promise(r => setTimeout(() => r('timeout'), LOAD_TIMEOUT_MS));
      const loads = Promise.all([
        soundFor(world).catch(() => null),
        fonts(),
        ...shots.map(s => picture(C.pictureSrc(s.picture, season.look, paths.root)).ready),
      ]);
      Promise.race([loads, timeout]).then(result => {
        if (run.finished) return;
        if (result === 'timeout') { finish('error'); return; }
        start(result[0]);
      }, () => finish('error')).catch(() => finish('error'));

      function start(buffer) {
        const c = audioContext();
        const wallStart = performance.now() / 1000;
        let audioClock = null;
        // Any failure setting up the sound leaves audioClock null: the art
        // plays silently on the wall clock instead of hanging on black.
        let t0 = 0, latency = 0, src = null;
        if (buffer && c) {
          try {
            if (c.state !== 'running') c.resume().catch(() => {});
            src = c.createBufferSource();
            src.buffer = buffer; src.connect(c.destination);
            t0 = c.currentTime + 0.05;
            src.start(t0);
            run.src = src;
            latency = c.outputLatency || 0;
          } catch (_) {
            if (src) { try { src.disconnect(); } catch (__) {} }
            run.src = null;
          }
        }
        if (run.src) {
          // Audio clocks tick coarsely on some browsers (Safari): read the clock
          // through getOutputTimestamp and fill in with performance.now().
          audioClock = () => {
            if (c.state === 'running' && c.getOutputTimestamp) {
              const ts = c.getOutputTimestamp();
              if (ts && ts.contextTime > 0 && ts.performanceTime > 0) {
                return ts.contextTime + (performance.now() - ts.performanceTime) / 1000 - t0;
              }
            }
            return c.currentTime - latency - t0;
          };
        }
        // The wall clock is the safety net: if the audio context never starts,
        // or stops (an older iPad refusing resume() after the app was hidden),
        // the art keeps moving silently from the same moment.
        let wallBase = wallStart, lastAudio = -Infinity, stalledSince = null, onWall = !audioClock;
        const wall = () => (pausedAt !== null ? pausedAt : performance.now() / 1000 - wallBase);
        const clock = () => {
          if (onWall) return wall();
          const a = audioClock();
          const now = performance.now() / 1000;
          if (a > lastAudio + 0.001) { lastAudio = a; stalledSince = null; }
          else if (pausedAt === null) {
            if (stalledSince === null) stalledSince = now;
            if (now - stalledSince > CLOCK_GRACE_S) {
              onWall = true;
              wallBase = now - Math.max(0, lastAudio);
              if (run.src) { try { run.src.stop(); } catch (_) {} }
              return wall();
            }
          }
          return a;
        };
        run.clock = () => Math.max(0, clock());
        run.resumeWall = at => { wallBase = performance.now() / 1000 - at; };
        run.started = true;
        const frame = () => {
          if (run.finished || run.skipping) return;
          let t;
          // A drawing error ends the intro ('error'): the destination opens and
          // the intro is not counted as seen.
          try { t = run.clock(); render(t); } catch (_) { finish('error'); return; }
          const overdue = pausedAt === null && performance.now() / 1000 - wallStart - (run.pausedTotal || 0) > world.duration + BACKSTOP_S;
          if (t >= world.duration || overdue) { finish('ended'); return; }
          run.raf = requestAnimationFrame(frame);
        };
        run.raf = requestAnimationFrame(frame);
      }

      let lastW = 0, lastH = 0;
      function render(t) {
        const w = ui.layer.clientWidth || 1, h = ui.layer.clientHeight || 1;
        if (w !== lastW || h !== lastH) {
          lastW = w; lastH = h;
          const dpr = Math.min(2, root.devicePixelRatio || 1);
          ui.fx.width = Math.round(w * dpr); ui.fx.height = Math.round(h * dpr);
          ui.g.setTransform(dpr, 0, 0, dpr, 0, 0);
          ui.layer.style.setProperty('--bi-w', `${Math.min(w, h * 1.55)}px`);
        }
        const cam = C.CAMERA;
        let glow = 0, current = 0, emit = null;
        shots.forEach((s, i) => {
          const img = ui.imgs[i];
          const k = still ? 1 : sine((t - s.t0) / (s.t1 - s.t0));
          const z = Math.pow(cam.startZoom, 1 - k);
          const q = place(img.naturalWidth || 1536, img.naturalHeight || 1024, w, h,
            s.x + (s.lx - s.x) * k, s.y + (0.5 - s.y) * k, z);
          img.style.transform = `translate3d(${q.tx.toFixed(2)}px,${q.ty.toFixed(2)}px,0) scale(${q.s.toFixed(5)})`;
          let o = 1;
          if (i > 0) o = clamp((t - s.t0) / cam.crossfade);
          if (i < shots.length - 1 && t > s.t1) o = clamp(1 - (t - s.t1) / cam.crossfade);
          img.style.opacity = o;
          if (o > 0 && t >= s.t0 - 0.001) { current = i; glow = s.glow; emit = { x: q.tx + s.x * (img.naturalWidth || 1536) * q.s, y: q.ty + s.y * (img.naturalHeight || 1024) * q.s }; }
        });
        const end = world.duration;
        ui.veil.style.opacity = Math.max(t < cam.fadeIn ? 1 - t / cam.fadeIn : 0, t > end - cam.fadeOut ? clamp((t - (end - cam.fadeOut)) / cam.fadeOut) : 0);
        title(t, glow);
        ui.g.clearRect(0, 0, w, h);
        if (!still) {
          const shot = shots[current];
          const kind = shot.indoor ? 'dust' : season.snow ? `snow-${season.snow}` : world.effect;
          drawEffect(ui.g, kind, t, w, h, emit);
        }
      }

      function title(t, glow) {
        const lt = t - world.titleIn;
        let shown = lt < 0 ? 0 : outCubic(lt / 0.9);
        if (world.titleOut && t >= world.titleOut) shown *= 1 - clamp((t - world.titleOut) / 0.45);
        ui.glow.style.opacity = (glow * shown).toFixed(3);
        if (lt < 0) {
          ui.title.querySelectorAll('.bi-c').forEach(e => { e.style.opacity = 0; });
          ui.lines.forEach(l => { l.style.letterSpacing = '.2em'; });
          if (ui.kicker) ui.kicker.style.opacity = 0;
          return;
        }
        if (still) {
          ui.title.querySelectorAll('.bi-c').forEach(e => { e.style.opacity = shown; e.style.filter = 'none'; e.style.transform = 'none'; });
          ui.lines.forEach(l => { l.style.letterSpacing = '.05em'; });
          if (ui.kicker) ui.kicker.style.opacity = shown;
          return;
        }
        // Letters open from the centre out of a soft blur while the word slowly
        // tightens; then one light passes across.
        const tight = outCubic(lt / 2.6);
        ui.lines.forEach(l => { l.style.letterSpacing = `${(0.2 - 0.15 * tight).toFixed(4)}em`; });
        const out = world.titleOut && t >= world.titleOut ? clamp((t - world.titleOut) / 0.45) : 0;
        if (ui.kicker) {
          const k = outCubic(lt / 0.8);
          ui.kicker.style.opacity = (k * (1 - out)).toFixed(3);
          ui.kicker.style.letterSpacing = `${(0.5 - 0.18 * k).toFixed(3)}em`;
        }
        ui.lines.forEach(l => {
          const letters = [...l.querySelectorAll('.bi-c')], m = letters.length, mid = (m - 1) / 2;
          letters.forEach((e, j) => {
            const d = Math.abs(j - mid) / Math.max(1, mid), k = clamp((lt - (0.12 + d * 0.55)) / 0.9), c = outCubic(k);
            const sweep = Math.exp(-Math.pow((lt - 1.5) * 2.2 - (j / m) * 2.2, 2) * 3);
            e.style.opacity = (c * (1 - out)).toFixed(3);
            e.style.transform = `translateY(${((1 - c) * 0.1).toFixed(3)}em)`;
            const blur = (1 - c) * 9 + out * 7;
            e.style.filter = `${blur > 0.05 ? `blur(${blur.toFixed(2)}px) ` : ''}brightness(${(1 + 0.45 * sweep).toFixed(3)})`;
          });
        });
      }
    });
  }

  function close() {
    if (!active) return;
    const run = active;
    active = null;
    if (!run.finished && run.done) run.done('skipped');
    if (run.ui.layer.parentNode) run.ui.layer.parentNode.removeChild(run.ui.layer);
  }

  // Pages restored from the back-forward cache (Back after an intro) come
  // back with the intro's black layer still mounted: remove it.
  if (root.addEventListener) {
    root.addEventListener('pageshow', e => { if (e && e.persisted) close(); });
  }

  root.BoohaIntroPlayer = Object.freeze({ configure, unlock, preload, play, close, season: currentSeason });
})(typeof window !== 'undefined' ? window : globalThis);
