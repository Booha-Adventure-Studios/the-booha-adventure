/* ============================================================
   Sound is a once-a-day treat
   js/ui/sound-day.js   (every profile page)

   These pages are open in class, so taps are for the eyes. Sound has to be
   earned, or it is the day's first visit. This file keeps that one rule:

     first(name, SFX)      true once per student per day, and only when it can
                           really be heard, so a treat is never used up in silence
     heard(name)           has it been used today?
     opening(world, SFX, play, busy)
                           plays the world's big show on the first tap of the
                           day. It waits while busy() is true or a medal is open
     fader(level)          where a page's sounds are drawn: context() to build on,
                           or null while nothing can be heard. Its volume ducks
                           under a voice and stays down until the show would have
                           ended. In Safari on a Mac live sound may not be heard
                           (js/booha-sfx.js), so all that is drawn in one moment
                           becomes one audio file, and that is played

   It remembers the day on this iPad, per student. Nothing goes in the save.
   With the teacher's DEV switch on (js/core/unlock-system.js), every page load is
   a new day and nothing is remembered.
   ============================================================ */
(function (root) {
  'use strict';

  const KEY = 'booha_sound_day:v1';
  let spare = null;   // used when the browser will not store anything

  function today() {
    try { return String(root.CALENDAR.getTodayKey()); } catch (_) { return new Date().toDateString(); }
  }
  function student() {
    try { return localStorage.getItem('booha_userid') || 'guest'; } catch (_) { return 'guest'; }
  }
  function read() {
    let kept = spare;
    try { kept = JSON.parse(localStorage.getItem(KEY)) || spare; } catch (_) {}
    return kept && kept.day === today() && kept.heard ? kept : { day: today(), heard: {} };
  }
  const testing = () => { try { return sessionStorage.getItem('booha_dev_worlds') === '1'; } catch (_) { return false; } };
  const tested = new Set();
  const heard = name => (testing() ? tested.has(name) : (read().heard[student()] || []).includes(name));
  function mark(name) {
    if (heard(name)) return;
    if (testing()) { tested.add(name); return; }
    const now = read(), who = student();
    now.heard[who] = (now.heard[who] || []).concat(name);
    spare = now;
    try { localStorage.setItem(KEY, JSON.stringify(now)); } catch (_) {}
  }
  function first(name, SFX) {
    if (heard(name) || (SFX && !SFX.awake())) return false;
    mark(name);
    return true;
  }

  function opening(world, SFX, play, busy) {
    const name = `show:${world}`;
    let done = heard(name);
    if (done) return;
    function attempt(tries) {
      if (done || (busy && busy()) || (root.BoohaMedalVoice && root.BoohaMedalVoice.isOpen())) return;
      // The tap wakes the audio, and that can take a moment.
      if (!SFX.awake()) { if (tries < 12) setTimeout(() => attempt(tries + 1), 100); return; }
      done = true;
      document.removeEventListener('click', tap, true);
      if (first(name)) play();
    }
    function tap(event) {
      if (!event.target.closest('a[href]')) setTimeout(() => attempt(0), 40);
    }
    document.addEventListener('click', tap, true);
  }

  const TAKE_SECONDS = 14;   // longer than any show
  function fader(level) {
    let ctx = null, gain = null, ducked = false, until = 0;
    let take = null;               // files: what is being drawn now
    const files = new Set();       // files: what is playing
    const S = () => root.BoohaSFX || null;
    const asFiles = () => !!(S() && S().filesOnly && S().filesOnly());
    const now = () => (asFiles() ? Date.now() / 1000 : ctx ? ctx.currentTime : 0);
    const loud = () => !ducked;
    function settle() {
      if (asFiles()) { if (!loud()) files.forEach(fadeOut); return; }
      if (!gain) return;
      const t = ctx.currentTime;
      gain.gain.cancelScheduledValues(t);
      gain.gain.setTargetAtTime(loud() ? level : 0.0001, loud() ? Math.max(t, until) : t, 0.05);
    }
    function fadeOut(file) {
      files.delete(file);
      let left = 5;
      (function lower() {
        left -= 1;
        file.sound.el.volume = left / 5;
        if (left) setTimeout(lower, 30); else file.end();
      })();
    }
    function playTake(url) {
      const file = { sound: null, end() { files.delete(file); if (file.sound) file.sound.stop(); URL.revokeObjectURL(url); } };
      if (!loud() || document.hidden) { file.end(); return; }
      files.add(file);
      file.sound = S().playFile(url, { onEnd: file.end, onFail: file.end });
    }
    function awake() {
      if (!S()) return false;
      if (asFiles()) return S().isRunning();
      const c = typeof S().context === 'function' ? S().context() : null;
      return !!c && c.state === 'running';
    }
    function context() {
      if (!awake()) return null;
      if (!asFiles()) return S().context();
      if (!take) {
        const mine = take = S().recorder(TAKE_SECONDS);
        setTimeout(() => { take = null; mine.file().then(playTake).catch(() => {}); }, 0);
      }
      return take.context;
    }
    return {
      context, awake,
      attach(c, node) { ctx = c; gain = node; if (!asFiles()) until = 0; gain.gain.value = level; if (!loud()) settle(); },
      duck(value) { if (ducked !== !!value) { ducked = !!value; settle(); } },
      show(seconds) { if (gain) until = now() + seconds; },
      showing: () => now() < until
    };
  }

  root.BoohaSoundDay = Object.freeze({ KEY, heard, mark, first, opening, fader });
})(typeof window !== 'undefined' ? window : globalThis);
