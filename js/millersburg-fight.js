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
     go     "Go, Booha, go!"             when the call ends, if Booha is still
                                         out in the same fight
     nice   "Got one!" / "Nice!" / "Yes!" now and then on takedowns: her
                                         signature line first in every fight,
                                         then the others from a shuffle bag
     watch  "Watch out!"                 a scarecrow came close
     caught "Oh no! They got me!"
     dawn   "We made it! The sun is up!"
     best   "New best!"                  after dawn or caught, on a record

   Timing: a line holds the voice until its clip ends (LINE_MS if the end is
   never reported). Lines that wait for something (go, best) belong to one
   fight: ending the fight, starting a new one, or leaving the screens
   (cancel) drops them, so they can never play somewhere else.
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
  // October's catchphrase: the first takedown line of every fight, so
  // learners hear it often and can say it with her. Change it here.
  const SIGNATURE_NICE = 'october-nice-1.mp3';

  // Plays every line once before any repeats, never the same line twice in
  // a row (not even across a refill). More recordings just join the list.
  function createShuffleBag(list, random) {
    const rnd = random || Math.random;
    let bag = [];
    let last = null;
    function refill() {
      bag = list.slice();
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
      // The bag is drawn from the end: keep the last line off the first draw.
      if (bag.length > 1 && bag[bag.length - 1] === last) [bag[0], bag[bag.length - 1]] = [bag[bag.length - 1], bag[0]];
    }
    return {
      next() {
        if (!list.length) return null;
        if (!bag.length) refill();
        last = bag.pop();
        return last;
      }
    };
  }

  // Higher wins; equal or lower waits for the line playing now to end.
  const PRIORITY = { nice: 1, watch: 2, ready: 3, go: 3, call: 4, best: 4, caught: 5, dawn: 5 };
  const LINE_MS = 1700;            // longest a line holds the voice if its end is never reported
  const NICE_EVERY = 5;            // takedowns between "nice" lines
  const NICE_GAP_MS = 4000;
  const WATCH_GAP_MS = 6000;
  const CALL_MS = 1300;            // the fight holds still while October calls

  function allFiles() {
    const out = [];
    Object.keys(LINES).forEach(k => { [].concat(LINES[k]).forEach(f => out.push(f)); });
    return out;
  }

  // deps: { play(url, then), url(file), warm(urls), now(), helperMs, callImg,
  //         setTimeout, clearTimeout, random, els: { button, fill, banner, bannerImg } }
  // play calls then({ failed }) when the clip ends; never if it was cut off.
  function createFightUI(deps) {
    const now = () => (deps.now ? deps.now() : Date.now());
    const later = deps.setTimeout || setTimeout;
    const cancelTimer = deps.clearTimeout || clearTimeout;
    let voiceUntil = 0;
    let voicePriority = 0;
    let lastNice = -Infinity;
    let lastWatch = -Infinity;
    let downs = 0;
    let holdUntil = 0;
    let bannerTimer = 0;
    let bestTimer = 0;
    let voiceTurn = 0;
    let fightId = 0;               // changes when a fight starts, ends or is left
    let signatureSaid = false;     // this fight's first takedown line has played
    const niceBag = createShuffleBag(LINES.nice.filter(f => f !== SIGNATURE_NICE), deps.random);
    let wasReady = false;

    function canSay(key) {
      return !(now() < voiceUntil && (PRIORITY[key] || 1) <= voicePriority);
    }
    // after({ failed }): runs when this line's clip ends (not if cut off).
    // file: which recording, for lines with more than one.
    function say(key, after, file) {
      const t = now();
      const pri = PRIORITY[key] || 1;
      if (!canSay(key)) return false;
      const list = [].concat(LINES[key]);
      if (!file) file = list[Math.floor(Math.random() * list.length)];
      const turn = ++voiceTurn;
      voiceUntil = t + LINE_MS;
      voicePriority = pri;
      deps.play(deps.url(file), r => {
        if (turn === voiceTurn) { voiceUntil = 0; voicePriority = 0; }
        if (after) after(r || {});
      });
      return true;
    }

    function start() {
      fightId++;
      cancelTimer(bestTimer);
      bestTimer = 0;
      voiceUntil = 0;
      voicePriority = 0;
      lastNice = -Infinity;
      lastWatch = -Infinity;
      downs = 0;
      signatureSaid = false;
      holdUntil = 0;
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
          if (downs % NICE_EVERY === 0 && t - lastNice > NICE_GAP_MS && canSay('nice')) {
            // Only draw a line when it will play, so none is skipped.
            const file = signatureSaid ? (niceBag.next() || SIGNATURE_NICE) : SIGNATURE_NICE;
            signatureSaid = true;
            say('nice', null, file);
            lastNice = t;
          }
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
    // "Go, Booha, go!" follows the call only if the call played through and
    // the same fight is still on with Booha still out.
    function summon(horde) {
      if (!horde || !horde.summon()) return false;
      const t = now();
      holdUntil = t + CALL_MS;
      const fight = fightId;
      say('call', r => {
        if (r.failed || fight !== fightId) return;
        const hp = horde.state && horde.state.helper;
        if (horde.state.status !== 'playing' || !hp || !hp.active) return;
        say('go');
      });
      showBanner();
      meter(horde);
      return true;
    }

    // Every frame: the meter, and whether the fight should hold still
    // (true while the banner is up).
    function frame(horde) {
      meter(horde);
      return now() < holdUntil;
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
      fightId++;
      holdUntil = 0;
      hideBanner();
      voiceUntil = 0;
      voicePriority = 0;
      say(status === 'dawn' ? 'dawn' : 'caught');
    }
    // Once per result screen; cancel() (leaving it) drops it.
    function best(delayMs) {
      cancelTimer(bestTimer);
      const fight = fightId;
      bestTimer = later(() => {
        bestTimer = 0;
        if (fight !== fightId) return;
        voiceUntil = 0;
        say('best');
      }, delayMs || 0);
    }

    // The student left the fight and result screens: drop every waiting line.
    function cancel() {
      fightId++;
      cancelTimer(bestTimer);
      bestTimer = 0;
      holdUntil = 0;
      hideBanner();
    }

    return { say, start, events, summon, frame, meter, end, best, cancel, isReady: () => wasReady };
  }

  const api = { LINES, PRIORITY, NICE_EVERY, CALL_MS, SIGNATURE_NICE, allFiles, createShuffleBag, createFightUI };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.BoohaMillersburgFight = api;
})(typeof window !== 'undefined' ? window : null);
