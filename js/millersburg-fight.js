/* ============================================================
   Millersburg fight extras
   js/millersburg-fight.js

   What the page adds on top of the horde fight (js/millersburg-horde.js):
     - October's voice lines (recordings in R2, audio-2027/shared/millersburg/)
     - the Booha meter and BOOHA button
     - the call banner when Booha is summoned (the fight holds still for it)

   Voice: one line at a time. A line never cuts off a more important one,
   and the small ones wait between turns so they stay special:
     ready  "Booha is ready!"            the meter is full
     call   "Booha, help me!"            the student tapped BOOHA
     go     "Go, Booha, go!"             as he flies in
     nice   "Got one!" / "Nice!" / "Yes!" now and then on takedowns
     watch  "Watch out!"                 a scarecrow came close
     caught "Oh no! They got me!"
     dawn   "We made it! The sun is up!"
     best   "New best!"                  after dawn or caught, on a record
   ============================================================ */
(function (root) {
  'use strict';

  const LINES = {
    ready: 'october-ready.mp3',
    call: 'october-call.mp3',
    go: 'october-go.mp3',
    nice: ['october-nice-1.mp3', 'october-nice-2.mp3', 'october-nice-3.mp3'],
    watch: 'october-watch-out.mp3',
    caught: 'october-caught.mp3',
    dawn: 'october-dawn.mp3',
    best: 'october-best.mp3'
  };
  // Higher wins; equal or lower waits for the line playing now to end.
  const PRIORITY = { nice: 1, watch: 2, ready: 3, go: 3, call: 4, best: 4, caught: 5, dawn: 5 };
  const LINE_MS = 1700;            // how long a line is treated as playing
  const NICE_EVERY = 5;            // takedowns between "nice" lines
  const NICE_GAP_MS = 4000;
  const WATCH_GAP_MS = 6000;
  const CALL_MS = 1300;            // the fight holds still while October calls
  const GO_AFTER_MS = 1500;

  function allFiles() {
    const out = [];
    Object.keys(LINES).forEach(k => { [].concat(LINES[k]).forEach(f => out.push(f)); });
    return out;
  }

  // deps: { play(url), url(file), warm(urls), now(), helperMs, callImg,
  //         els: { button, fill, banner, bannerImg } }
  function createFightUI(deps) {
    const now = () => (deps.now ? deps.now() : Date.now());
    let voiceUntil = 0;
    let voicePriority = 0;
    let lastNice = -Infinity;
    let lastWatch = -Infinity;
    let downs = 0;
    let holdUntil = 0;
    let goAt = 0;
    let bannerTimer = 0;
    let wasReady = false;

    function say(key) {
      const t = now();
      const pri = PRIORITY[key] || 1;
      if (t < voiceUntil && pri <= voicePriority) return false;
      const list = [].concat(LINES[key]);
      const file = list[Math.floor(Math.random() * list.length)];
      voiceUntil = t + LINE_MS;
      voicePriority = pri;
      deps.play(deps.url(file));
      return true;
    }

    function start() {
      voiceUntil = 0;
      voicePriority = 0;
      lastNice = -Infinity;
      lastWatch = -Infinity;
      downs = 0;
      holdUntil = 0;
      goAt = 0;
      wasReady = false;
      hideBanner();
      if (deps.warm) deps.warm(allFiles().map(deps.url));
      if (deps.callImg && deps.els.bannerImg) deps.els.bannerImg.src = deps.callImg;
    }

    function events(list) {
      const t = now();
      list.forEach(e => {
        if (e === 'down' || e === 'smash') {
          downs++;
          if (downs % NICE_EVERY === 0 && t - lastNice > NICE_GAP_MS && say('nice')) lastNice = t;
        } else if (e === 'close') {
          if (t - lastWatch > WATCH_GAP_MS && say('watch')) lastWatch = t;
        } else if (e === 'boohaReady') {
          say('ready');
        }
      });
    }

    function showBanner() {
      const b = deps.els.banner;
      if (!b) return;
      b.hidden = false;
      b.classList.remove('is-on');
      void b.offsetWidth;
      b.classList.add('is-on');
      clearTimeout(bannerTimer);
      bannerTimer = setTimeout(hideBanner, CALL_MS + 300);
    }
    function hideBanner() {
      clearTimeout(bannerTimer);
      if (deps.els.banner) { deps.els.banner.hidden = true; deps.els.banner.classList.remove('is-on'); }
    }

    // The student tapped BOOHA. Returns true when Booha is on his way.
    function summon(horde) {
      if (!horde || !horde.summon()) return false;
      const t = now();
      holdUntil = t + CALL_MS;
      goAt = t + GO_AFTER_MS;
      say('call');
      showBanner();
      meter(horde);
      return true;
    }

    // Every frame: the meter, the delayed "Go, Booha, go!", and whether
    // the fight should hold still (true while the banner is up).
    function frame(horde) {
      const t = now();
      if (goAt && t >= goAt) { goAt = 0; say('go'); }
      meter(horde);
      return t < holdUntil;
    }

    function meter(horde) {
      const hp = horde && horde.state.helper;
      if (!hp) return;
      const { button, fill } = deps.els;
      const isReady = !hp.active && hp.charge >= 1 && horde.state.status === 'playing';
      if (fill) fill.style.transform = `scaleX(${hp.active ? Math.max(0, hp.msLeft) / (deps.helperMs || 5000) : hp.charge})`;
      if (button) {
        button.disabled = !isReady;
        button.classList.toggle('is-ready', isReady);
        button.classList.toggle('is-active', !!hp.active);
      }
      wasReady = isReady;
    }

    // The fight is over. newBest is known once the run is recorded.
    function end(status) {
      holdUntil = 0;
      goAt = 0;
      hideBanner();
      voiceUntil = 0;
      voicePriority = 0;
      say(status === 'dawn' ? 'dawn' : 'caught');
    }
    function best(delayMs) {
      setTimeout(() => { voiceUntil = 0; say('best'); }, delayMs || 0);
    }

    return { say, start, events, summon, frame, meter, end, best, isReady: () => wasReady };
  }

  const api = { LINES, PRIORITY, NICE_EVERY, CALL_MS, allFiles, createFightUI };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.BoohaMillersburgFight = api;
})(typeof window !== 'undefined' ? window : null);
