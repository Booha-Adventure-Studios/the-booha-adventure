/* ══════════════════════════════════════════════════════════════
   booha-sfx.js  —  Shared Web Audio engine for short game sounds
   (ding, fart, and future UI sounds). Loaded by game.html before
   game-utils.js; GAME_UTILS.unlockAudio / loadSFX / playSFX delegate
   here, so every engine shares one AudioContext and one buffer bank.

   Why this exists (Pass 1 — reliable ding/fart):
   - iPad Safari only starts audio from inside a real tap. The old
     unlock ran once at script load (no tap) and then latched, so later
     taps never re-unlocked. Here every tap re-arms the unlock until the
     context is actually running, and again after any interruption
     (screen lock, app switch, Siri, a phone call).
   - Older iPads (Safari < 14.1) only support the callback form of
     decodeAudioData; the promise-only call left them with no sounds.
   - A failed load is retried once instead of failing silently.
   - Sounds are decoded buffers, never cloned <audio> elements, so they
     start instantly and can overlap.
   - onEnd always fires (real end, or a safety timer), so answer chains
     can never stall on a sound that failed to play.
   ══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.BoohaSFX) return;

  var AC = window.AudioContext || window.webkitAudioContext;
  var ctx = null;
  var master = null;
  var buffers = new Map();   // name -> AudioBuffer
  var loading = new Map();   // name -> Promise<boolean>
  var voices = [];           // currently playing sources (oldest first)
  var MAX_VOICES = 8;
  var GESTURES = ['pointerdown', 'touchstart', 'touchend', 'mousedown', 'click', 'keydown'];
  var LISTEN_OPTS = { capture: true, passive: true };
  var armed = false;

  /* iOS 17+: let Web Audio play with the ring/silent switch on silent,
     the same way the word clips (HTML audio) already do. */
  function setPlaybackSession() {
    try {
      if (navigator.audioSession && navigator.audioSession.type !== 'playback') {
        navigator.audioSession.type = 'playback';
      }
    } catch (_) {}
  }

  function ensure() {
    if (!AC) return null;
    if (ctx && ctx.state === 'closed') ctx = null;
    if (!ctx) {
      try { ctx = new AC(); } catch (_) { ctx = null; return null; }
      master = ctx.createGain();
      master.gain.value = 1;
      master.connect(ctx.destination);
      // Interrupted → re-arm the tap unlock; running again (including an
      // async resume finishing after the tap) → remove the listeners.
      var mine = ctx;
      var onState = function () { if (mine !== ctx) return; if (ctx.state === 'running') disarm(); else arm(); };
      if (ctx.addEventListener) ctx.addEventListener('statechange', onState);
      else ctx.onstatechange = onState;
    }
    return ctx;
  }

  function running() { return !!ctx && ctx.state === 'running'; }

  function tryResume() {
    if (!ctx || ctx.state === 'running' || ctx.state === 'closed') return;
    try {
      var p = ctx.resume();
      if (p && p.catch) p.catch(function () {});
    } catch (_) {}
  }

  /* Call from inside a user gesture. Safe to call any number of times. */
  function unlock() {
    setPlaybackSession();
    var c = ensure();
    if (!c) return;
    tryResume();
    // iOS needs a source started inside the gesture itself.
    try {
      var b = c.createBuffer(1, 1, 22050);
      var s = c.createBufferSource();
      s.buffer = b;
      s.connect(master);
      if (s.start) s.start(0); else s.noteOn(0);
    } catch (_) {}
    if (running()) disarm(); else arm();
  }

  function onGesture() { unlock(); }

  function arm() {
    if (armed) return;
    armed = true;
    GESTURES.forEach(function (ev) { document.addEventListener(ev, onGesture, LISTEN_OPTS); });
  }

  function disarm() {
    if (!armed) return;
    armed = false;
    GESTURES.forEach(function (ev) { document.removeEventListener(ev, onGesture, LISTEN_OPTS); });
  }

  /* Coming back to the tab (or from the back/forward cache): try to resume
     right away, and keep the tap unlock armed in case the browser refuses. */
  function onReturn() {
    if (document.visibilityState === 'hidden') return;
    tryResume();
    if (!running()) arm();
  }
  document.addEventListener('visibilitychange', onReturn);
  window.addEventListener('pageshow', onReturn);
  window.addEventListener('focus', onReturn);

  function decode(arrayBuffer) {
    return new Promise(function (resolve, reject) {
      try {
        // Callback form works everywhere; newer browsers also return a promise.
        var p = ctx.decodeAudioData(arrayBuffer, resolve, function (e) { reject(e || new Error('decode failed')); });
        if (p && p.then) p.then(resolve, reject);
      } catch (e) { reject(e); }
    });
  }

  function fetchAndDecode(url) {
    return fetch(url, { cache: 'force-cache' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.arrayBuffer();
      })
      .then(decode);
  }

  /* A speaker that has been quiet (Bluetooth, a TV, a sleeping iPad) needs a
     moment to wake, and swallows whatever plays first. This puts that moment in
     front of a voice. It is hiss far too soft to hear, because browsers and
     speakers stay asleep through true silence. */
  function withLead(buf, seconds) {
    var gap = Math.round(seconds * buf.sampleRate);
    var out = ctx.createBuffer(buf.numberOfChannels, buf.length + gap, buf.sampleRate);
    for (var c = 0; c < buf.numberOfChannels; c++) {
      var data = out.getChannelData(c);
      for (var i = 0; i < gap; i++) data[i] = (Math.random() - 0.5) * 0.0004;
      data.set(buf.getChannelData(c), gap);
    }
    return out;
  }

  /* opts.lead: seconds of near-silence to put in front (withLead above).
     Resolves true when the sound is ready, false if it could not load.
     Never rejects, so Promise.all([...loads]) can't break a game start. */
  function load(name, url, opts) {
    if (buffers.has(name)) return Promise.resolve(true);
    if (loading.has(name)) return loading.get(name);
    if (!ensure()) return Promise.resolve(false);
    var attempt = function () { return fetchAndDecode(url); };
    var p = attempt()
      .catch(function () {
        return new Promise(function (r) { setTimeout(r, 800); }).then(attempt);
      })
      .then(function (buf) { buffers.set(name, opts && opts.lead > 0 ? withLead(buf, opts.lead) : buf); return true; })
      .catch(function () {
        console.warn('[booha-sfx] Could not load sound:', name, url);
        return false;
      })
      .then(function (ok) { loading.delete(name); return ok; });
    loading.set(name, p);
    return p;
  }

  /* Play a loaded sound now. Returns its duration in seconds (0 if it could
     not play). opts: { volume = 1, rate = 1, onEnd, fx } — onEnd always fires.
     fx(context) returns { input, output, stop } to put between the sound and
     its volume; without it, or if it fails, the sound plays clean. */
  function play(name, opts) {
    opts = opts || {};
    var onEnd = typeof opts.onEnd === 'function' ? opts.onEnd : null;
    var fired = false;
    var done = function () {
      if (fired) return;
      fired = true;
      if (onEnd) { try { onEnd(); } catch (e) { console.error(e); } }
    };

    var c = ensure();
    var buf = buffers.get(name);
    if (!c || !buf) { setTimeout(done, 0); return 0; }
    if (!running()) { tryResume(); arm(); }

    while (voices.length >= (filesOnly ? MAX_FILES : MAX_VOICES)) {
      var old = voices.shift();
      try { old.stop(0); } catch (_) {}
    }

    var rate = Number(opts.rate) > 0 ? Number(opts.rate) : 1;
    var vol = opts.volume == null ? 1 : Math.max(0, Math.min(1, Number(opts.volume) || 0));
    if (filesOnly) return playAsFile(name, buf, vol, rate, opts.fx, done);
    var src = c.createBufferSource();
    var g = c.createGain();
    src.buffer = buf;
    try { src.playbackRate.value = rate; } catch (_) {}
    g.gain.value = vol;
    var fx = null;
    if (typeof opts.fx === 'function') { try { fx = opts.fx(c); } catch (_) { fx = null; } }
    if (fx) { src.connect(fx.input); fx.output.connect(g); } else src.connect(g);
    g.connect(master);

    var dur = buf.duration / rate;
    var cleanup = function () {
      var i = voices.indexOf(src);
      if (i >= 0) voices.splice(i, 1);
      try { src.disconnect(); g.disconnect(); } catch (_) {}
      if (fx) { try { fx.stop(); } catch (_) {} fx = null; }
      done();
    };
    src.onended = cleanup;
    // A suspended context never fires onended; this keeps chains moving and
    // stops a sound that never started, so it can't burst out on a later tap.
    setTimeout(function () {
      try { src.stop(0); } catch (_) {}
      cleanup();
    }, Math.round(dur * 1000) + 250);

    try {
      if (src.start) src.start(0); else src.noteOn(0);
    } catch (_) { cleanup(); return 0; }
    src._name = name;
    voices.push(src);
    return dur;
  }

  /* The same, for Safari on a Mac ("Sound as files" below). An effect is
     rendered into the file first; without one the file starts in the tap. */
  var MAX_FILES = 5;                       // leaves players for the music
  var fileUrls = new Map();                // name -> address
  function playAsFile(name, buf, vol, rate, makeFx, done) {
    var dur = buf.duration / rate, file = null, own = '', over = false, timer = 0;
    var voice = { _name: name, stop: finish };
    function finish() {
      if (over) return;
      over = true;
      clearTimeout(timer);
      if (file) file.stop();
      if (own) URL.revokeObjectURL(own);
      var i = voices.indexOf(voice);
      if (i >= 0) voices.splice(i, 1);
      done();
    }
    function go(url) {
      if (!over) file = playFile(url, { volume: vol, rate: rate, onEnd: finish, onFail: finish });
    }
    function plain() {
      if (!fileUrls.has(name)) fileUrls.set(name, toFile(buf));
      go(fileUrls.get(name));
    }
    voices.push(voice);
    // Never leave an answer chain waiting for a file that does not end.
    timer = setTimeout(finish, Math.round(dur * 1000) + 2500);
    if (typeof makeFx !== 'function') { plain(); return dur; }
    withFx(buf, makeFx).then(function (url) {
      if (over) { URL.revokeObjectURL(url); return; }
      own = url; go(url);
    }, plain);
    return dur;
  }
  function withFx(buf, makeFx) {
    return new Promise(function (resolve) {
      var Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      var o = new Offline(buf.numberOfChannels, Math.ceil((buf.duration + 0.4) * buf.sampleRate), buf.sampleRate);
      var src = o.createBufferSource(), fx = makeFx(o);
      src.buffer = buf; src.connect(fx.input); fx.output.connect(o.destination); src.start(0);
      var job = o.startRendering();
      resolve(job && job.then ? job : new Promise(function (r) { o.oncomplete = function (e) { r(e.renderedBuffer); }; }));
    }).then(toFile);
  }

  /* Stop every voice of one sound now (Audio Pass 5: the speed games'
     level-4 fire sting is cut when the streak breaks). */
  function stop(name) {
    voices.slice().forEach(function (src) {
      if (src._name === name) { try { src.stop(0); } catch (_) {} }
    });
  }

  /* Drop one decoded sound. Long voice lines would otherwise pile up in
     memory; load() fetches it again (from the browser cache) if needed. */
  function unload(name) {
    buffers.delete(name);
    if (fileUrls.has(name)) { URL.revokeObjectURL(fileUrls.get(name)); fileUrls.delete(name); }
  }

  /* Audio Pass 4: music volume that works on iPad. iOS ignores writes to
     <audio>.volume (it always reads back 1), so every quieter music level
     and every "duck the music" moment did nothing there. On those browsers
     the element is routed once through a GainNode on this context and the
     volume goes on the gain. Everywhere else the element's own volume is
     used, so desktop playback is unchanged. A routed element is heard only
     while the context runs; the tap unlock above keeps it running. */
  var volumeIgnored = null;
  function elementVolumeIgnored() {
    if (volumeIgnored === null) {
      try {
        var probe = document.createElement('audio');
        probe.volume = 0.5;
        volumeIgnored = Math.abs(probe.volume - 0.5) > 0.01;
      } catch (_) { volumeIgnored = false; }
    }
    return volumeIgnored;
  }
  var routes = typeof WeakMap === 'function' ? new WeakMap() : null;
  var routedContext = null;
  function setVolume(el, volume) {
    if (!el) return;
    var v = Math.max(0, Math.min(1, Number(volume) || 0));
    if (!routes || !elementVolumeIgnored()) { try { el.volume = v; } catch (_) {} return; }
    var route = routes.get(el);
    if (!route) {
      var c = ensure();
      if (!c || typeof c.createMediaElementSource !== 'function') { try { el.volume = v; } catch (_) {} return; }
      try {
        var src = c.createMediaElementSource(el);
        var g = c.createGain();
        src.connect(g);
        g.connect(c.destination);
        route = { gain: g };
        routes.set(el, route);
        routedContext = c;
      } catch (_) { try { el.volume = v; } catch (_) {} return; }
    }
    try { route.gain.gain.value = v; } catch (_) {}
  }

  /* A context that says it runs while its clock stands still is stuck (seen
     in desktop Safari). check() looks; call it from a tap or a slow timer. It
     replaces the shared context and returns true. Whoever keeps nodes of its
     own compares context() with the one it built on. */
  var MAX_RENEWED = 3, renewed = 0;
  var seen = { ctx: null, at: 0, clock: 0 };
  function renew() {
    if (!AC || renewed >= MAX_RENEWED) return false;
    // A media element can only be connected to one MediaElementSourceNode.
    // On iOS keep its context alive and attempt to resume it in place.
    if (ctx && ctx === routedContext) { tryResume(); return false; }
    var previous = ctx;
    renewed += 1;
    ctx = null; seen.ctx = null;
    if (!ensure()) { ctx = previous; return false; }
    voices = [];
    if (previous && previous.state !== 'closed') {
      try { var closing = previous.close(); if (closing && closing.catch) closing.catch(function () {}); } catch (_) {}
    }
    tryResume();
    if (!running()) arm();
    return true;
  }
  function check() {
    var now = performance.now();
    if (!running()) { seen.ctx = null; return false; }
    if (seen.ctx !== ctx) { seen = { ctx: ctx, at: now, clock: ctx.currentTime }; return false; }
    if (now - seen.at < 1000) return false;
    var stuck = ctx.currentTime === seen.clock;
    seen = { ctx: ctx, at: now, clock: ctx.currentTime };
    return stuck ? renew() : false;
  }

  /* Sound as files. On some Macs, desktop Safari's Web Audio runs but is not
     heard, and no script can tell. Audio files are always heard there, so the
     Maze, Karasuki, the intros and play() above turn their sounds into files on
     desktop Safari and play those. ?sound=files or ?sound=live chooses by hand, for testing. */
  var filesOnly = (function () {
    try {
      var asked = /[?&]sound=(files|live)/.exec(location.search);
      if (asked) return asked[1] === 'files';
      var ua = navigator.userAgent;
      return /Macintosh/.test(ua) && /Safari\//.test(ua) && !/Chrome|Chromium|CriOS|FxiOS|Edg/.test(ua) && !(navigator.maxTouchPoints > 0);
    } catch (_) { return false; }
  })();
  // A decoded or rendered sound as a WAV file's address.
  function toFile(buf) {
    var ch = buf.numberOfChannels, n = buf.length, bytes = n * ch * 2;
    var view = new DataView(new ArrayBuffer(44 + bytes));
    var word = function (at, text) { for (var i = 0; i < 4; i++) view.setUint8(at + i, text.charCodeAt(i)); };
    word(0, 'RIFF'); view.setUint32(4, 36 + bytes, true); word(8, 'WAVE'); word(12, 'fmt ');
    view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, ch, true);
    view.setUint32(24, buf.sampleRate, true); view.setUint32(28, buf.sampleRate * ch * 2, true);
    view.setUint16(32, ch * 2, true); view.setUint16(34, 16, true); word(36, 'data'); view.setUint32(40, bytes, true);
    var out = new Int16Array(view.buffer, 44);
    for (var c = 0; c < ch; c++) {
      var data = buf.getChannelData(c);
      for (var i = 0; i < n; i++) out[i * ch + c] = Math.max(-1, Math.min(1, data[i])) * 32767;
    }
    return URL.createObjectURL(new Blob([view.buffer], { type: 'audio/wav' }));
  }
  /* For sounds built note by note: draw them on recorder(seconds, channels).context
     as if it were live (it starts at 0), then file() makes the address of a file,
     cut where the sound has died away. */
  var RECORD_RATE = 32000;
  function recorder(seconds, channels) {
    var Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    var o = new Offline(channels || 1, Math.ceil(seconds * RECORD_RATE), RECORD_RATE);
    return { context: o, file: function () {
      return new Promise(function (resolve) {
        var job = o.startRendering();
        resolve(job && job.then ? job : new Promise(function (r) { o.oncomplete = function (e) { r(e.renderedBuffer); }; }));
      }).then(function (buf) {
        var sides = [], end = 0;
        for (var c = 0; c < buf.numberOfChannels; c++) {
          var data = buf.getChannelData(c), i = data.length;
          while (i > end && Math.abs(data[i - 1]) < 0.0005) i--;
          end = Math.max(end, i);
          sides.push(data);
        }
        return toFile({ numberOfChannels: sides.length, length: Math.min(buf.length, end + 640), sampleRate: buf.sampleRate, getChannelData: function (c) { return sides[c]; } });
      });
    } };
  }
  // Players that a tap has already allowed to sound, so they may start later.
  var PLAYERS = 8, players = [], silence = '';
  function prime() {
    if (!filesOnly) return;
    if (!silence) silence = toFile({ numberOfChannels: 1, length: 1600, sampleRate: 16000, getChannelData: function () { return new Float32Array(1600); } });
    while (players.length < PLAYERS) players.push({ el: new Audio(), ok: false, proved: false, busy: false });
    players.forEach(function (p) {
      if (p.proved || p.busy) return;      // not every event counts as a tap, so try again until one has worked
      p.ok = true;
      var attempt = p.attempt = (p.attempt || 0) + 1;
      try {
        if (p.el.src !== silence) p.el.src = silence;
        var q = p.el.play();
        if (q && q.then) q.then(function () { if (p.attempt === attempt) p.proved = true; }, function (e) { if (p.attempt === attempt && e && e.name === 'NotAllowedError') p.ok = false; });
      } catch (_) { p.ok = false; }
    });
  }
  /* opts: { volume, rate, loop, at (seconds in), onStart, onEnd (it played to its
     end), onFail }. Returns { el, stop }. */
  function playFile(url, opts) {
    opts = opts || {};
    var p = players.find(function (x) { return x.proved && x.ok && !x.busy; }) ||
      players.find(function (x) { return x.ok && !x.busy; }) || { el: new Audio(), ok: true };
    p.busy = true;
    p.attempt = (p.attempt || 0) + 1;
    var el = p.el, over = false;
    var seek = function () { if (!over && opts.at) try { el.currentTime = opts.at; } catch (_) {} };
    var end = function () {
      if (over) return;
      over = true;
      el.onended = el.onerror = null;
      el.removeEventListener('loadedmetadata', seek);
      try { el.pause(); el.removeAttribute('src'); el.load(); } catch (_) {}
      p.busy = false;
    };
    el.onended = function () { if (over) return; end(); if (opts.onEnd) opts.onEnd(); };
    el.loop = !!opts.loop;
    el.src = url;
    // Faster is higher, like a record. The player is shared, so always set it.
    el.preservesPitch = el.webkitPreservesPitch = !opts.rate || opts.rate === 1;
    el.defaultPlaybackRate = el.playbackRate = opts.rate || 1;
    el.volume = opts.volume == null ? 1 : opts.volume;
    if (opts.at) el.addEventListener('loadedmetadata', seek, { once: true });
    var again = true, playbackAttempt = 0, started = false;
    var fail = function (e, attempt) {
      if (over || attempt !== playbackAttempt) return;
      if (!started && again && e && e.name !== 'NotAllowedError') { again = false; el.load(); go(); return; }
      end(); console.warn('[booha-sfx] Could not play a sound file:', e && e.name, e && e.message);
      if (e && e.name === 'NotAllowedError') p.ok = p.proved = false;
      if (opts.onFail) opts.onFail(e);
    };
    function go() {
      var attempt = ++playbackAttempt;
      el.onerror = function () { fail(el.error || new Error('Audio file failed'), attempt); };
      try {
        var q = el.play();
        if (q && q.then) q.then(function () {
          if (over || attempt !== playbackAttempt) return;
          p.ok = p.proved = true;
          started = true;
          if (opts.onStart) opts.onStart();
        }, function (e) { fail(e, attempt); });
        else if (opts.onStart) setTimeout(function () { if (!over) opts.onStart(); }, 0);
      } catch (e) { fail(e, attempt); }
    }
    go();
    return {
      el: el, stop: end,
      pause: function () { if (!over) el.pause(); },
      resume: function () { return over ? Promise.resolve() : el.play(); }
    };
  }
  if (filesOnly) ['pointerdown', 'mousedown', 'touchend', 'click', 'keydown'].forEach(function (ev) { document.addEventListener(ev, prime, LISTEN_OPTS); });

  // Arm from the start so the very first tap anywhere unlocks audio.
  arm();

  window.BoohaSFX = {
    unlock: unlock,
    load: load,
    play: play,
    has: function (name) { return buffers.has(name); },
    duration: function (name) { var b = buffers.get(name); return b ? b.duration : 0; },
    // Can a sound be heard now? For files: a tap has allowed a player.
    isRunning: function () { return running() || (filesOnly && players.some(function (p) { return p.proved; })); },
    context: function () { return ensure(); },
    setVolume: setVolume,
    stop: stop,
    check: check,
    renew: renew,
    filesOnly: function () { return filesOnly; },
    toFile: toFile,
    recorder: recorder,
    prime: prime,
    playFile: playFile,
    unload: unload,
    buffer: function (name) { return buffers.get(name) || null; },
  };
})();
