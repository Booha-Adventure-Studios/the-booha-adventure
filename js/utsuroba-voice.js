/* ============================================================
   Drifter voices
   js/utsuroba-voice.js  (utsuroba.html and karasuki.html)

   No screen code here (tests/utsuroba-voice.test.cjs):
     createVoice    one Drifter line at a time, never over itself.
     createHush     the world music fades out for a voice, and back.
     isHeard, markHeard, allHeard
                    which lines this student has heard this week. The list
                    sits in the Drifter's weekly record, so the weekly reset
                    clears it and every line must be heard again.
     endQuest       mashing: the quest is over, its clues and heard lines are
                    gone, and the student starts again from the first line.
                    Memories already restored are never touched.

   The gramophone rest and the mash count are the ones Talk Time House uses
   (js/talk-house-rules.js). Clips play through js/booha-sfx.js as decoded
   sounds: a line can start long after the tap that opened the conversation,
   which iPad Safari may refuse for a new <audio> element.
   ============================================================ */
(function (root) {
  'use strict';

  const START_MS = 6000;     // a clip not playing by now is given up on
  const POLL_MS = 100;       // how often to look for sound being unlocked
  const KEEP = 10;           // decoded clips held in memory

  /* Curly quotes and the spaces round a dash don't change what is said. */
  function lineKey(text) {
    return String(text == null ? '' : text)
      .replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
      .replace(/\s*—\s*/g, '—').replace(/\s+/g, ' ').trim();
  }

  function fileFor(lines, drifterId, text) {
    const drifter = lines && lines[drifterId];
    const key = lineKey(text);
    return (drifter && Object.prototype.hasOwnProperty.call(drifter, key)) ? drifter[key] : null;
  }

  // Sibling of the curriculum audio folder, as Talk Time does it.
  function clipUrl(file, audioRoot) {
    const base = audioRoot === undefined
      ? (root.BOOHA_MEDIA && root.BOOHA_MEDIA.audioRoot) || ''
      : audioRoot;
    return new URL('../utsuroba/' + file, String(base).replace(/\/+$/, '') + '/').href;
  }

  /* ── One line at a time ─────────────────────────────────────────────────
     say(drifterId, text, on)     the conversation's own next line.
     replay(drifterId, text, on)  the student tapped the replay button. It
                                  also waits for the rest after the last clip,
                                  and tapping early makes the next rest longer.
     Both return false, and do nothing, while a line is loading or playing.
     on.fx, if given, is the effect the clip plays through (js/booha-sfx.js).
     on.start(seconds) when the sound begins; on.end(result) exactly once:
       heard        played to the end
       unavailable  no recording, no network, or sound never unlocked: show
                    the text and let the student go on
       interrupted  sound was cut (a call, the screen locking): play it again
       stopped      stop() was called: the panel closed or the page was left */
  function createVoice(deps) {
    const { sfx, lines, rules } = deps;
    const now = deps.now || (() => performance.now());
    const later = deps.setTimeout || ((fn, ms) => setTimeout(fn, ms));
    const url = deps.urlFor || (file => clipUrl(file));
    const rest = rules.createRest(now);
    const kept = [];
    let turn = 0;              // goes up whenever a line begins or ends
    let current = null;        // { id, file, on }

    function keep(file) {
      const at = kept.indexOf(file);
      if (at >= 0) kept.splice(at, 1);
      kept.push(file);
      while (kept.length > KEEP) sfx.unload(kept.shift());
    }

    function finish(id, result) {
      if (!current || current.id !== id) return;
      const line = current;
      current = null;
      turn += 1;
      rest.stop();
      if (line.file && result !== 'heard') sfx.stop(line.file);
      if (line.on.end) line.on.end(result);
    }

    function say(drifterId, text, on) {
      if (current) return false;
      const id = ++turn;
      const file = fileFor(lines, drifterId, text);
      const mine = () => !!current && current.id === id;
      current = { id, file, on: on || {} };
      rest.start();
      if (!file) { later(() => finish(id, 'unavailable'), 0); return true; }

      let started = false;
      later(() => { if (!started) finish(id, 'unavailable'); }, START_MS);

      const begin = () => {
        if (!mine()) return;
        if (!sfx.isRunning()) { sfx.context(); later(begin, POLL_MS); return; }
        started = true;
        const from = now();
        const seconds = sfx.play(file, {
          fx: current.on.fx,
          onEnd() {
            const whole = now() - from >= seconds * 1000 - 200;
            finish(id, seconds > 0 && whole && sfx.isRunning() ? 'heard' : 'interrupted');
          },
        });
        if (!seconds) { finish(id, 'unavailable'); return; }
        if (current.on.start) current.on.start(seconds);
      };
      sfx.load(file, url(file)).then(ok => {
        if (!ok) { finish(id, 'unavailable'); return; }
        keep(file);
        begin();
      });
      return true;
    }

    return {
      say,
      // Fetch the next line while this one is speaking.
      prepare(drifterId, text) {
        const file = fileFor(lines, drifterId, text);
        if (file) sfx.load(file, url(file)).then(ok => { if (ok) keep(file); });
      },
      replay(drifterId, text, on) {
        if (!rest.tap()) return false;
        return say(drifterId, text, on);
      },
      stop() { if (current) finish(current.id, 'stopped'); },
      busy: () => !!current,
      canReplay: () => !current && rest.ready(),
    };
  }

  /* ── Music steps aside ──────────────────────────────────────────────────
     The world music fades out while someone speaks and comes back after. It
     is paused, not just lowered: Utsuroba's track is mastered far louder than
     the voices. d: { full, volume(v), pause(), play() }; volume and pause do
     nothing while there is no music yet. */
  const FADE_STEP_MS = 50;
  function createHush(d) {
    const later = d.setTimeout || ((fn, ms) => setTimeout(fn, ms));
    let quiet = false;
    let run = 0;
    function fade(from, to, steps, then) {
      const mine = ++run;
      let i = 0;
      (function step() {
        if (mine !== run) return;
        i += 1;
        d.volume(from + ((to - from) * i) / steps);
        if (i < steps) later(step, FADE_STEP_MS);
        else if (then) then();
      })();
    }
    return {
      on: () => quiet,
      hush() { if (quiet) return; quiet = true; fade(d.full, 0, 8, () => d.pause()); },
      lift() { if (!quiet) return; quiet = false; d.play(); fade(0, d.full, 14); },
    };
  }

  /* ── Heard this week ────────────────────────────────────────────────────
     record is weekly.worlds.utsuroba.drifters[id]. Each recording is kept by
     the ten characters that end its file name, so the same clue at another
     reading level counts as a new line. */
  const mark = file => file.slice(-14, -4);
  const heardList = record => (record && Array.isArray(record.heard) ? record.heard : []);

  function isHeard(record, lines, drifterId, text) {
    const file = fileFor(lines, drifterId, text);
    return !!file && heardList(record).includes(mark(file));
  }

  // True when the record changed and needs saving.
  function markHeard(record, lines, drifterId, text) {
    const file = fileFor(lines, drifterId, text);
    if (!record || !file || heardList(record).includes(mark(file))) return false;
    record.heard = heardList(record).concat(mark(file));
    return true;
  }

  // Lines without a recording can't hold a student back.
  function allHeard(record, lines, drifterId, texts) {
    return texts.every(text => !fileFor(lines, drifterId, text) || isHeard(record, lines, drifterId, text));
  }

  /* ── Mashing ends the quest ─────────────────────────────────────────────
     world is weekly.worlds.utsuroba; talkingTo is the Drifter on screen, who
     has to be heard again too. Returns the id of the Drifter whose quest
     ended, or null when no quest was running. The caller saves. */
  function endQuest(world, talkingTo) {
    const records = (world && world.drifters) || {};
    if (records[talkingTo]) delete records[talkingTo].heard;
    const quest = world && world.drifterQuest;
    if (!quest || !quest.active) return null;
    const record = records[quest.active];
    if (record) {
      delete record.heard;
      const mode = quest.readingDifficulty;
      if (record.statusByMode && record.statusByMode[mode] === 'active') delete record.statusByMode[mode];
    }
    world.drifterQuest = null;
    return quest.active;
  }

  const api = Object.freeze({ START_MS, KEEP, lineKey, fileFor, clipUrl, createVoice, createHush, isHeard, markHeard, allHeard, endQuest });
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.UtsurobaVoice = api;
})(typeof window !== 'undefined' ? window : globalThis);
