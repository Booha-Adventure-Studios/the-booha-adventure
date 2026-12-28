/* Plays a world's music and sounds that are made in code.

   The way of playing is the Maze's (js/maze-music.js), so a world sounds on
   the same devices: Mac Safari, iPad, iPhone and everything else.
     - Everywhere but Safari on a Mac: live, on the shared audio context
       (js/booha-sfx.js), which the first tap wakes. A stuck or dead context is
       noticed by check() and replaced for the whole page.
     - Safari on a Mac, where live sound can run and still not be heard: the
       same tune and sounds are rendered into audio files, and those are played.
       One file for each size of band; a bigger one takes over at the same spot.
     - The tune carries on from where it was, even after a reload.
     - If the browser refuses to play, blocked(true) is called: show a button.
       Any tap tries again.
   ?sound=files or ?sound=live on the address chooses by hand, for testing.

   const band = BoohaBand.create({
     name, key,                 for messages; where the place in the tune is kept (sessionStorage)
     build(ac, destination)     -> kit { ac, music, effects, ear, off() }
     step(kit, n, at, size)     one step of the tune
     STEPS, LENGTH, BAR         how many steps, seconds each, steps in a bar
     PIECE, TAIL                steps rendered at a time; seconds the last note rings on
     SOUNDS                     { name: { ms, make(kit, at), rest, tail, always } }
     FIRST                      the sounds to make ready first
     level()                    how loud the music should be now, 0 to 1
     blocked(yes)
     busy()                     optional: true puts off making files (a game needs the computer)
     CAST(size)                 optional: who plays in a band of that size. Another cast is another file
     LAZY                       optional: files are made only when asked for: prepare(size)
     RECOVER                    optional: restart stalled or interrupted file playback
   });
   band.play(() => size, returning)  .stop()  .park()  .sound(name)  .state()
   band.prepare(size)           make that band's file before it is needed.   .rewind()  from the top
   band.at()                    seconds into the tune, as heard now; null while it is silent */
(function (root) {
  'use strict';

  const AHEAD = 0.3, TICK_MS = 60;         // notes booked in advance, so a slow frame is not heard
  const REST_MS = 400, SOUND_TAIL = 1.2;
  const RATE = 32000, LOUD = 0.82, SETTLED_MS = 1200;
  const FILE_STALL_MS = 1500, FILE_START_MS = 3000, FILE_RETRY_MS = 150, FILE_RETRIES = 2;

  function create(tune) {
    const { STEPS, LENGTH, BAR, SOUNDS } = tune;
    const FILES = !!(root.BoohaSFX && root.BoohaSFX.filesOnly && root.BoohaSFX.filesOnly());
    let kit = null, wanted = false, size = () => 0;
    let n = 0, nextAt = null, loud = 0, parked = false, pageAway = false, liveWaitAt = null, blocked = false;
    const freeAt = {};
    const level = () => Math.max(0, Math.min(1, Number(tune.level()) || 0));
    const bandSize = () => Math.max(0, Math.min(9, Math.floor(size()) || 0));

    function setBlocked(value) {
      if (blocked === value) return;
      blocked = value;
      tune.blocked(value);
    }
    function wake() {
      const shared = root.BoohaSFX, ac = shared && shared.context();
      if (!ac) return null;
      if (kit && kit.ac !== ac) drop();
      if (!kit) { try { kit = tune.build(ac, ac.destination); kit.music.gain.value = 0.0001; } catch (_) { return null; } }
      return ac;
    }
    function drop() {
      if (kit) try { kit.off(); } catch (_) {}
      kit = null; loud = 0; nextAt = null;
    }

    /* ── The safety net ─────────────────────────────────────
       Twice a second while the music should be playing:
         it says it runs but its clock stands still   wake it, then replace it
         it will not wake, even after a tap           replace it at the next tap
         notes are playing but nothing comes out      rebuild, then replace it */
    let fresh = 0, tapped = false, freshOnTap = false;
    const heart = { at: 0, clock: -1, stuck: 0, asleep: 0, silent: 0, rebuilt: 0, wave: new Float32Array(2048), peak: 0 };
    const calm = () => { heart.clock = -1; heart.stuck = heart.asleep = heart.silent = 0; };
    function wakeUp(ac) {
      try { const p = ac.resume(); if (p && p.catch) p.catch(() => {}); } catch (_) {}
    }
    function startFresh() {
      freshOnTap = false; calm();
      if (!root.BoohaSFX.renew || !root.BoohaSFX.renew()) return;      // it stops after a few
      fresh += 1; heart.rebuilt = 0;
      drop();
    }
    function check(ac) {
      const now = root.performance.now();
      if (now < heart.at) return;
      heart.at = now + 500;
      if (ac.state !== 'running') {
        heart.clock = -1; heart.stuck = heart.silent = 0;
        if (!tapped) return;                                  // it may not start before a tap
        wakeUp(ac);
        if (++heart.asleep >= 4) { heart.asleep = 0; freshOnTap = true; }
        return;
      }
      heart.asleep = 0; freshOnTap = false;
      heart.stuck = ac.currentTime === heart.clock ? heart.stuck + 1 : 0;
      heart.clock = ac.currentTime;
      if (heart.stuck === 2) { try { ac.suspend().then(() => ac.resume()).catch(() => {}); } catch (_) {} }
      if (heart.stuck >= 5) { startFresh(); return; }
      if (!kit || heart.stuck || nextAt === null || loud < 1) { heart.silent = 0; return; }
      kit.ear.getFloatTimeDomainData(heart.wave);
      let broken = false; heart.peak = 0;
      for (const v of heart.wave) { if (!Number.isFinite(v)) { broken = true; break; } heart.peak = Math.max(heart.peak, Math.abs(v)); }
      heart.silent = broken ? 3 : heart.peak === 0 ? heart.silent + 1 : 0;
      if (heart.silent < 3) return;
      heart.silent = 0;
      if (heart.rebuilt++) startFresh(); else drop();
    }
    // Inside a tap, the only moment Safari is sure to let sound start.
    function onTap() {
      tapped = true;
      if (!wanted) return;
      if (blocked) resetFileRecovery();
      setBlocked(false);
      if (FILES) { tick(); return; }
      liveWaitAt = null;
      if (freshOnTap) { startFresh(); return; }
      const ac = wake();
      if (ac && ac.state !== 'running') wakeUp(ac);
    }
    function fade(to, seconds) {
      if (!kit || loud === to) return;
      loud = to;
      const g = kit.music.gain, now = kit.ac.currentTime;
      g.cancelScheduledValues(now); g.setTargetAtTime(Math.max(0.0001, to), now, seconds / 3);
    }

    /* ── Sound as files ───────────────────────────────────── */
    const ready = new Map();               // name -> promise of a file's address
    const readySounds = new Map(), done = new Map();      // what can play at once: sounds by name, bands by size
    const lines = { music: Promise.resolve(), sound: Promise.resolve() };      // each made one at a time
    let band = null, going = [], asked = -1, askedAt = 0, starting = false, startingSize = null;
    let pendingBand = null, startEpoch = 0, resuming = false, resumeEpoch = 0;
    let fileRetries = 0, retryAt = 0;
    function resetFileRecovery() { fileRetries = 0; retryAt = 0; }
    function render(seconds, fill) {
      const Offline = root.OfflineAudioContext || root.webkitOfflineAudioContext;
      const ac = new Offline(2, Math.ceil(seconds * RATE), RATE);
      fill(tune.build(ac, ac.destination));
      const job = ac.startRendering();
      return job && job.then ? job : new Promise(resolve => { ac.oncomplete = e => resolve(e.renderedBuffer); });
    }
    function file(name, make, kind) {
      if (!ready.has(name)) {
        const job = lines[kind].then(make);
        lines[kind] = job.catch(() => {});
        ready.set(name, job);
        job.catch(e => { ready.delete(name); console.warn(`[${tune.name}] Could not make`, name, e && e.message); });
      }
      return ready.get(name);
    }
    // Rendered in short pieces, far quicker than one long one. Each piece's tail
    // is laid over the next, and the last one's over the first: no seam.
    const nameOf = players => (tune.CAST ? `${players} ${tune.CAST(players)}` : players);
    const musicFile = players => { const id = nameOf(players); return file(`music ${id}`, async () => {
      const length = Math.round(STEPS * LENGTH * RATE), sides = [new Float32Array(length), new Float32Array(length)];
      for (let from = 0; from < STEPS; from += tune.PIECE) {
        while (tune.busy && tune.busy()) await new Promise(next => root.setTimeout(next, 300));
        const steps = Math.min(tune.PIECE, STEPS - from);
        const buffer = await render(steps * LENGTH + tune.TAIL, k => { for (let i = 0; i < steps; i++) tune.step(k, from + i, i * LENGTH, players); });
        const at = Math.round(from * LENGTH * RATE);
        sides.forEach((side, c) => { const data = buffer.getChannelData(c); for (let i = 0; i < data.length; i++) side[(at + i) % length] += data[i]; });
      }
      if (nameOf(players) !== id) throw new Error('the band changed');      // half of it would be someone else's
      const url = root.BoohaSFX.toFile({ numberOfChannels: 2, length, sampleRate: RATE, getChannelData: c => sides[c] });
      done.set(id, url);
      prune();
      return url;
    }, 'music'); };
    const soundFile = name => file(name, async () => {
      const s = SOUNDS[name];
      const buffer = await render(s.ms / 1000 + (s.tail === undefined ? SOUND_TAIL : s.tail), k => s.make(k, 0.01));
      const url = root.BoohaSFX.toFile(buffer);
      readySounds.set(name, url);
      return url;
    }, 'sound');
    function prune() {
      // Keep the fallback, the requested band, and anything still playing or starting.
      const keep = new Set([nameOf(0), nameOf(asked), startingSize, band?.id, ...going.map(p => p.id)]);
      done.forEach((url, id) => {
        if (keep.has(id)) return;
        root.URL.revokeObjectURL(url);
        done.delete(id);
        ready.delete(`music ${id}`);
      });
    }
    function finishStart() { starting = false; startingSize = null; pendingBand = null; }
    function cancelStart() {
      if (!starting) return;
      startEpoch++;
      pendingBand?.sound?.stop();
      finishStart();
    }
    const canPlay = () => wanted && !parked && !pageAway && !document.hidden && !!level();
    // A loop may stop without being paused or may fail after it was heard. The saved
    // clock is from before playFile releases its media element, which resets currentTime.
    function fileInterrupted(mine, epoch, error) {
      const pending = epoch === startEpoch && pendingBand === mine;
      const active = band === mine;
      if (!pending && !active && !going.includes(mine)) return;
      if (pending) { if (tune.RECOVER) cancelStart(); else finishStart(); }
      if (active) {
        band = null;
        if (tune.RECOVER) {
          place = mine.position >= STEPS * LENGTH - .12 ? 0 : mine.position;
          cancelStart();
          if (resuming) { resumeEpoch++; resuming = false; }
        }
      }
      going = going.filter(p => p !== mine);
      if (!tune.RECOVER) { if (canPlay()) setBlocked(true); return; }
      mine.sound?.stop();
      if (!canPlay() || (!pending && !active)) return;      // an old crossfade is already finished
      if (error?.name === 'NotAllowedError' || fileRetries >= FILE_RETRIES) setBlocked(true);
      else { fileRetries++; retryAt = root.performance.now() + FILE_RETRY_MS; }
    }
    function monitorFile(mine, now) {
      const at = mine.sound.el.currentTime;
      if (Number.isFinite(at) && at !== mine.clock) {
        if (at > 0 || mine.clock !== null) mine.position = at;
        mine.clock = at;
        mine.movedAt = now;
        if (now - mine.startedAt > FILE_STALL_MS * 2) resetFileRecovery();
      } else if (now - mine.movedAt > FILE_STALL_MS) {
        fileInterrupted(mine, mine.epoch);
      }
    }
    function start(players, at) {
      const epoch = ++startEpoch, id = nameOf(players);
      starting = true; startingSize = id;
      const begin = url => {
        if (epoch !== startEpoch) return;
        if (!canPlay() || blocked) { finishStart(); return; }
        const position = band ? band.sound.el.currentTime : at;
        const born = root.performance.now();
        const mine = { size: players, id, epoch, volume: 0, sound: null, position, clock: null, movedAt: born, startedAt: born };
        pendingBand = mine;
        // The band that is playing stays until the new one is really heard.
        mine.sound = root.BoohaSFX.playFile(url, { volume: 0, loop: true, at: position,
          onStart: () => {
            if (epoch !== startEpoch) { mine.sound?.stop(); return; }
            if (!canPlay()) { mine.sound?.stop(); finishStart(); return; }
            finishStart();
            if (band) { going.push(band); try { mine.sound.el.currentTime = band.sound.el.currentTime; } catch (_) {} }
            band = mine;
            mine.startedAt = mine.movedAt = root.performance.now();
            setBlocked(false);
          },
          onEnd: tune.RECOVER ? () => fileInterrupted(mine, epoch) : undefined,
          onFail: error => fileInterrupted(mine, epoch, error) });
      };
      if (done.has(id)) begin(done.get(id));
      else musicFile(players).then(begin, () => { if (epoch === startEpoch) finishStart(); });
    }
    let place = 0;                         // where the tune was when it was last put away
    function rememberPosition() {
      try {
        const at = FILES ? (band ? band.sound.el.currentTime : place) : n * LENGTH;
        if (Number.isFinite(at)) root.sessionStorage.setItem(tune.key, String(at));
      } catch (_) {}
    }
    function restorePosition() {
      try {
        const saved = root.sessionStorage.getItem(tune.key);
        root.sessionStorage.removeItem(tune.key);
        if (saved === null || band) return;
        const at = Number(saved);
        if (!Number.isFinite(at) || at < 0) return;
        place = at % (STEPS * LENGTH);
        if (!FILES) n = Math.floor(place / LENGTH) % STEPS;
      } catch (_) {}
    }
    function pauseFiles() {
      cancelStart();
      if (resuming) { resumeEpoch++; resuming = false; }
      if (band) {
        band.volume = 0;
        band.movedAt = root.performance.now();
        band.sound.el.volume = 0;
        if (!band.sound.el.paused) band.sound.pause();
      }
      going.forEach(p => p.sound.stop());
      going = [];
      prune();
    }
    function putAway() {
      cancelStart();
      if (resuming) { resumeEpoch++; resuming = false; }
      if (band) { place = band.sound.el.currentTime || 0; band.sound.stop(); band = null; }
      going.forEach(p => p.sound.stop());
      going = [];
      prune();
    }
    function resumeBand() {
      const mine = band, epoch = ++resumeEpoch;
      resuming = true;
      const success = () => {
        if (epoch !== resumeEpoch) { if (band === mine && !canPlay()) mine.sound.pause(); return; }
        resuming = false;
        if (band !== mine) return;
        if (!canPlay()) { mine.sound.pause(); return; }
        setBlocked(false);
      };
      const failure = error => {
        if (epoch !== resumeEpoch) return;
        resuming = false;
        if (band !== mine || !canPlay()) return;
        if (tune.RECOVER) fileInterrupted(mine, mine.epoch, error);
        else if (error?.name === 'NotAllowedError') setBlocked(true);
        else { mine.sound.stop(); band = null; }
      };
      try { Promise.resolve(mine.sound.resume()).then(success, failure); }
      catch (error) { failure(error); }
    }
    function tickFiles() {
      if (parked || pageAway || document.hidden) {
        loud = 0;
        pauseFiles();
        return;
      }
      const want = wanted ? level() : 0;
      loud = want;
      const move = (p, to) => { p.volume += Math.max(-0.12, Math.min(0.08, to - p.volume)); p.sound.el.volume = Math.max(0, Math.min(1, p.volume)) * LOUD; };
      going = going.filter(p => { move(p, 0); if (p.volume > 0.001) return true; p.sound.stop(); return false; });
      if (band) {
        if (want && band.sound.el.paused) {
          if (!blocked && !resuming) resumeBand();
        } else move(band, want);
        if (!want && band.volume <= 0.001) putAway();
      }
      const t = root.performance.now();
      if (tune.RECOVER && want && !blocked) {
        if (pendingBand && t - pendingBand.startedAt > FILE_START_MS) fileInterrupted(pendingBand, pendingBand.epoch);
        if (band) monitorFile(band, t);
      }
      if (!want || blocked || starting || resuming || t < retryAt) { prune(); return; }
      const players = bandSize();
      if (players !== asked) { asked = players; askedAt = t; }
      prune();
      // The full size may still be in the making: a smaller band plays until it is ready.
      const settled = t - askedAt > SETTLED_MS;
      if (settled && !done.has(nameOf(players))) musicFile(players).catch(() => {});
      if (!band) start(done.has(nameOf(players)) || tune.LAZY ? players : 0, place);
      else if (nameOf(players) !== band.id && done.has(nameOf(players)) && settled) start(players);
    }

    /* ── Playing ──────────────────────────────────────────── */
    function tick() {
      if (FILES) { tickFiles(); return; }
      if (!wanted || parked || pageAway || document.hidden) { fade(0, 0.3); nextAt = null; liveWaitAt = null; calm(); return; }
      if (wake()) check(kit.ac);
      const ac = wake();
      if (!ac || ac.state !== 'running') {
        nextAt = null;
        if (level()) {
          const now = root.performance.now();
          if (liveWaitAt === null) liveWaitAt = now;
          else if (now - liveWaitAt >= 500) setBlocked(true);
        }
        return;      // a fresh document may need another tap
      }
      liveWaitAt = null;
      setBlocked(false);
      const want = level();
      fade(want, want < loud ? 0.25 : 0.9);
      if (!want) { nextAt = null; return; }
      const now = ac.currentTime;
      if (nextAt === null || nextAt < now - 0.1) {     // start, or carry on, at the top of a bar
        nextAt = now + 0.06;
        n = Math.ceil(n / BAR) * BAR % STEPS;
      }
      while (nextAt < now + AHEAD) {
        tune.step(kit, n, nextAt, bandSize());
        n = (n + 1) % STEPS;
        nextAt += LENGTH;
      }
    }
    function play(count, returning = false) {
      if (returning) restorePosition();
      if (typeof count === 'function') size = count;
      wanted = true; parked = false; pageAway = false;
      resetFileRecovery();
      setBlocked(false);
      tick();
    }
    function stop() { wanted = false; parked = false; setBlocked(false); tick(); }
    // Leaving: keep the player the browser has allowed, and the place in the tune.
    function park() {
      rememberPosition();
      wanted = false; parked = true;
      setBlocked(false);
      tick();
    }
    // Cooldowns only. false: still sounding or resting.
    function sound(name) {
      const s = SOUNDS[name];
      if (!s || document.hidden) return false;
      const now = Date.now();
      if (now < (freeAt[name] || 0) && !s.always) return false;
      freeAt[name] = now + s.ms + (s.rest === undefined ? REST_MS : s.rest);
      if (FILES) {
        const url = readySounds.get(name);
        if (url) root.BoohaSFX.playFile(url, { volume: LOUD });
        else soundFile(name).then(made => { if (Date.now() - now < 400) root.BoohaSFX.playFile(made, { volume: LOUD }); }).catch(() => {});
        return true;
      }
      const ac = wake();
      if (!ac) return false;
      const ring = () => s.make(kit, kit.ac.currentTime + 0.01);
      if (ac.state === 'running') { ring(); return true; }
      // The first tap may still be waking the audio: wait a moment, never longer.
      try { ac.resume().then(() => { if (ac.state === 'running' && Date.now() - now < 250) ring(); }).catch(() => {}); } catch (_) {}
      return true;
    }

    function prepare(players) { if (FILES) { asked = players; musicFile(players).catch(() => {}); } }
    function rewind() { n = 0; place = 0; nextAt = null; }
    function at() {
      if (FILES) return band && !band.sound.el.paused ? band.sound.el.currentTime : null;
      if (nextAt === null || !kit) return null;
      const whole = STEPS * LENGTH, late = Math.min(0.25, kit.ac.outputLatency || kit.ac.baseLatency || 0);
      return ((n * LENGTH - (nextAt - kit.ac.currentTime) - late) % whole + whole) % whole;
    }

    root.setInterval(tick, TICK_MS);
    ['pointerdown', 'touchend', 'click', 'keydown'].forEach(name => document.addEventListener(name, onTap, { capture: true, passive: true }));
    document.addEventListener('visibilitychange', tick);
    root.addEventListener('pagehide', () => {
      if (wanted || parked) rememberPosition();
      pageAway = true;
      if (FILES) pauseFiles();
      if (kit) fade(0, 0.05);
      nextAt = null;
    });
    root.addEventListener('pageshow', () => { pageAway = false; tick(); });
    // Made ahead, so the first tap is answered at once.
    if (FILES) {
      (tune.FIRST || []).concat(Object.keys(SOUNDS)).forEach(name => { soundFile(name).catch(() => {}); });
      if (!tune.LAZY) musicFile(0).catch(() => {});
    }

    return Object.freeze({
      play, stop, park, sound, at, prepare, rewind,
      state: () => ({ wanted, n, loud, playing: FILES ? !!band && !band.sound.el.paused : nextAt !== null, how: FILES ? 'files' : 'live', fresh,
        cachedBands: done.size, file: band ? { size: band.size, at: band.sound.el.currentTime, volume: band.sound.el.volume, paused: band.sound.el.paused } : null, blocked,
        context: kit ? kit.ac.state : 'none', clock: kit ? kit.ac.currentTime : 0, rate: kit ? kit.ac.sampleRate : 0, peak: heart.peak }),
    });
  }

  root.BoohaBand = Object.freeze({ create });
})(typeof window !== 'undefined' ? window : globalThis);
