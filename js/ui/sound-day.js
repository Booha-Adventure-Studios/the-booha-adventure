/* ============================================================
   Sound is a once-a-day treat
   js/ui/sound-day.js   (every world's profile page)

   These pages are open in class, so taps are for the eyes. Sound has to be
   earned, or it is the day's first visit. This file keeps that one rule:

     first(name, SFX)      true once per student per day, and only when it can
                           really be heard, so a treat is never used up in silence
     heard(name)           has it been used today?
     opening(world, SFX, play, busy)
                           plays the world's big show on the first tap of the
                           day. It waits while busy() is true or a medal is open
     fader(level)          a volume that ducks under a voice and stays down
                           until the show would have ended

   It remembers the day on this iPad, per student. Nothing goes in the save.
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
  const heard = name => (read().heard[student()] || []).includes(name);
  function mark(name) {
    if (heard(name)) return;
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
      if (done || !SFX.isOn() || (busy && busy()) || (root.BoohaMedalVoice && root.BoohaMedalVoice.isOpen())) return;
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

  function fader(level) {
    let ctx = null, gain = null, ducked = false, on = true, until = 0;
    function settle() {
      if (!gain) return;
      const loud = on && !ducked, t = ctx.currentTime;
      gain.gain.cancelScheduledValues(t);
      gain.gain.setTargetAtTime(loud ? level : 0.0001, loud ? Math.max(t, until) : t, 0.05);
    }
    return {
      attach(c, node) { ctx = c; gain = node; until = 0; gain.gain.value = level; if (ducked || !on) settle(); },
      duck(value) { if (ducked !== !!value) { ducked = !!value; settle(); } },
      power(value) { if (on !== !!value) { on = !!value; settle(); } },
      show(seconds) { if (gain) until = ctx.currentTime + seconds; },
      showing: () => !!ctx && ctx.currentTime < until
    };
  }

  root.BoohaSoundDay = Object.freeze({ KEY, heard, mark, first, opening, fader });
})(typeof window !== 'undefined' ? window : globalThis);
