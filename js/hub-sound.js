/* Hub and index: every button sound, plus the homework voice.

   The sounds are made in code with the Daily Check's bells and wind
   (js/daily-check-sound.js), so the Hub and the check are one forest.
   index.html says what happened with the names it always used:
   BoohaHubSound.play('panelOpen').

   Mashing must not be fun, but the buttons must always work:
     - one sound at a time, whichever button it came from: its own length
       plus a short rest
     - more than 6 sounding taps in 4 seconds: silent until 3 calm seconds
     - earned() sounds (a charm, a finished Blitz week) always play

   The homework voice plays to the end, one clip at a time, then rests.
   Taps in between do nothing, and the Hub stays quiet while it speaks. */
(function () {
  'use strict';

  const RULES = {
    gapMs: 250, windowMs: 4000, maxTaps: 6, calmMs: 3000,
    clipStartMs: 2500, clipMaxMs: 15000, clipRestMs: 1500
  };

  const run = (v, notes, step, level, len) => notes.forEach((f, i) => v.bell(f, i * step, level, len));
  // ms = how long each one sounds. always = never dropped for the sound
  // before it: leaving the Hub or starting the check happens once.
  // Buttons are bells only; the wind is kept for a charm. ENTER must be over
  // before the next page loads (LEAVE_MS in index.html).
  const TAP    = { ms: 220, make: v => v.bell(660, 0, 0.11, 0.22) };
  const OPEN   = { ms: 420, make: v => run(v, [523, 698], 0.07, 0.1, 0.35) };
  const CLOSE  = { ms: 390, make: v => run(v, [698, 523], 0.07, 0.09, 0.32) };
  const CHOOSE = { ms: 460, make: v => run(v, [784, 1047], 0.08, 0.12, 0.38) };
  const ENTER  = { ms: 460, always: true, make: v => run(v, [392, 523, 659], 0.07, 0.14, 0.32) };
  const START  = { ms: 760, always: true, make: v => run(v, [523, 659, 784, 1047], 0.07, 0.13, 0.55) };
  const SOUNDS = {
    buttonPress: TAP,
    panelOpen: OPEN, popupOpen: OPEN,
    panelClose: CLOSE, popupClose: CLOSE,
    hubSelect: CHOOSE, hubPrimary: ENTER, mischiefReward: START
  };
  const EARNED = {
    charm: v => { v.gust(300, 2600, 0, 0.14, 0.9); run(v, [659, 784, 988], 0.09, 0.15, 0.8); v.bell(1319, 0.27, 0.15, 1.5); },
    blitz: v => run(v, [523, 659, 784, 1047, 1319], 0.08, 0.14, 0.9)
  };

  function sound(make, key) {
    const kit = window.DailyCheckSound;
    return !!(kit && kit.voices && kit.voices(make, key));
  }

  let asked = 0, freeAt = 0, lastTap = 0, taps = [], silent = false;

  function play(name) {
    const s = SOUNDS[name];
    if (!s) return false;
    asked += 1;
    const now = Date.now();
    if (silent && now - lastTap >= RULES.calmMs) { silent = false; taps = []; }
    lastTap = now;
    taps = taps.filter(at => now - at < RULES.windowMs);
    taps.push(now);
    if (taps.length > RULES.maxTaps) silent = true;
    if (silent || clip === 'starting' || clip === 'playing') return false;
    if (now < freeAt && !s.always) return false;
    freeAt = now + s.ms + RULES.gapMs;
    return sound(s.make, `hub:${name}`);
  }

  /* No button on the Hub is silent. A button that asked for a sound itself (or
     started the homework voice) is left alone; any other gets one here. */
  const PLACES = '#hubScene, #picker, #homeworkList, #homeworkProjector, #juku-popup, #dcSkipConfirm, #blitz-rec-panel';
  const CLOSERS = '#homeworkProjectorClose, #blitz-rec-close';
  if (document.addEventListener) document.addEventListener('click', event => {
    const target = event.target, button = target && target.closest && target.closest('button, a[href], [role="button"]');
    const outside = target && target.id === 'blitz-rec-panel';      // a tap beside the Records closes them
    if (!outside && (!button || button.disabled || !button.closest(PLACES))) return;
    const before = asked;
    setTimeout(() => {
      if (asked !== before) return;
      play(outside || button.matches(CLOSERS) ? 'panelClose' : button.matches('.blitz-rec-play') ? 'hubSelect' : 'buttonPress');
    }, 0);
  }, true);

  function earned(name) { return EARNED[name] ? sound(EARNED[name], `earned:${name}`) : false; }

  /* ── The homework voice: idle → starting → playing → rest → idle ── */
  let clip = 'idle', clipToken = 0, audio = null, onClip = null;

  function to(next, ms, then) {
    clip = next;
    const t = ++clipToken;
    if (onClip) onClip(next);
    if (ms) setTimeout(() => { if (t === clipToken) then(); }, ms);
  }
  const idle = () => to('idle');
  const rest = () => { if (clip === 'starting' || clip === 'playing') to('rest', RULES.clipRestMs, idle); };

  function element() {
    if (audio) return audio;
    audio = document.createElement('audio');      // on the first tap, never at load
    audio.preload = 'auto';
    audio.addEventListener('playing', () => { if (clip === 'starting') to('playing', RULES.clipMaxMs, rest); });
    audio.addEventListener('pause', () => { if (clip === 'playing') rest(); });   // a call, or the app put away
    audio.addEventListener('ended', rest);
    audio.addEventListener('error', () => { if (clip === 'starting' || clip === 'playing') idle(); });
    return audio;
  }

  // onState('starting' | 'playing' | 'rest' | 'idle'). false = ignored: a clip
  // is still playing or resting.
  function say(url, onState) {
    asked += 1;
    if (clip !== 'idle') return false;
    const a = element();
    onClip = onState || null;
    to('starting', RULES.clipStartMs, idle);      // never started: let them try again
    const t = clipToken;
    try {
      a.src = url;
      const p = a.play();
      if (p && p.catch) p.catch(() => { if (t === clipToken) idle(); });
    } catch (_) { idle(); }
    return true;
  }

  function hush() {
    if (clip === 'idle' || clip === 'rest') return;
    rest();
    try { audio.pause(); } catch (_) {}
  }

  const kit = window.DailyCheckSound;
  if (kit?.prepare) {
    Object.entries(SOUNDS).forEach(([name, sound]) => kit.prepare(`hub:${name}`, sound.make));
    Object.entries(EARNED).forEach(([name, make]) => kit.prepare(`earned:${name}`, make));
  }

  window.BoohaHubSound = { play, earned, say, hush, RULES, names: Object.keys(SOUNDS), isSilent: () => silent, clipState: () => clip };
})();
