/* Daily Check: who is mashing?

   Only early taps count: a tap anywhere on the screen while the English is
   being read, while it is the student's turn to speak, or before the quiz
   answers open. A tap on a button that is ready never counts, and
   daily-check.js never reports taps while a clip is loading or broken.

     2 early taps within 4 seconds  -> 'warn'   (TOO FAST!)
     6 early taps within 4 seconds  -> 'angry'  (Booha is angry)

   Why not js/game-angry.js: that one belongs to game.html. It silences the
   whole page until the page is left, and this check shares its page with the
   Hub and Blitz.

   Anger is remembered while the page stays open, so closing the check and
   opening it again does not calm him down. Finishing a group of five does. */
(function () {
  'use strict';

  const RULES = { windowMs: 4000, warn: 2, angry: 6 };
  let angryDay = null;

  function create(now) {
    const clock = now || Date.now;
    let taps = [];
    return {
      early() {
        const t = clock();
        taps = taps.filter(at => t - at < RULES.windowMs);
        taps.push(t);
        if (taps.length >= RULES.angry) { taps = []; return 'angry'; }
        return taps.length >= RULES.warn ? 'warn' : null;
      },
      forget() { taps = []; }
    };
  }

  window.DailyCheckGuard = {
    create, RULES,
    anger: day => { angryDay = day; },
    calm: () => { angryDay = null; },
    isAngry: day => angryDay !== null && angryDay === day
  };
})();
