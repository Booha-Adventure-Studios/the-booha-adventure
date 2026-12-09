/* ============================================================
   Millersburg audio queue
   js/millersburg-audio.js

   One player, one sequence of clips at a time. Every sequence has a kind:
     question  the question clips. Nothing automatic may cut them off.
     tap       the student tapped a Listen button.
     line      everything else: feedback, October, fight cues.
   A line asked for while a question is playing is dropped, so a late
   cheer can never cut a question short.

   A sequence reports to its own `then` when its last clip ends, with
   failed: true if any clip errored, was refused, or stalled. A sequence
   that gets replaced never reports, so nothing else can finish it.
   Each clip has its own stall timer (its length plus slack once known),
   so a broken clip moves on instead of blocking play.
   ============================================================ */
(function (root) {
  'use strict';

  const CLIP_STALL_MS = 8000;      // a clip that never starts or ends is skipped
  const CLIP_SLACK_MS = 2000;      // past a clip's known length

  // deps: { player (an Audio), onBusy(bool), setTimeout, clearTimeout }
  function createAudioQueue(deps) {
    const player = deps.player;
    const later = deps.setTimeout || setTimeout;
    const cancel = deps.clearTimeout || clearTimeout;
    const busy = on => { if (deps.onBusy) deps.onBusy(on); };
    let seq = null;                // { kind, queue, failed, then }
    let playing = 0;
    let stallTimer = 0;
    let nextId = 1;

    function watch(id, ms) {
      cancel(stallTimer);
      stallTimer = later(() => advance(id, true), ms);
    }
    // A failed clip can report through 'error', play() and the stall timer;
    // only the first report for a clip moves the queue on.
    function advance(id, failed) {
      if (!id || id !== playing) return;
      playing = 0;
      cancel(stallTimer);
      if (failed && seq) seq.failed = true;
      playNext();
    }
    player.addEventListener('ended', () => advance(playing, false));
    player.addEventListener('error', () => advance(playing, true));
    player.addEventListener('loadedmetadata', () => {
      const d = player.duration;
      if (playing && isFinite(d) && d > 0) watch(playing, d * 1000 + CLIP_SLACK_MS);
    });

    function playNext() {
      const s = seq;
      if (!s) return;
      const next = s.queue.shift();
      if (!next) {
        seq = null;
        busy(false);
        if (s.then) s.then({ failed: s.failed });
        return;
      }
      const id = nextId++;
      playing = id;
      watch(id, CLIP_STALL_MS);
      player.src = next;
      let p = null;
      try { p = player.play(); } catch (_) { advance(id, true); return; }
      if (p && p.catch) p.catch(() => advance(id, true));
    }

    // Returns false when nothing was played (a line during a question).
    function play(urls, opts) {
      const o = opts || {};
      const kind = o.kind || 'line';
      if (kind === 'line' && seq && seq.kind === 'question') return false;
      const queue = (urls || []).filter(Boolean);
      cancel(stallTimer);
      playing = 0;
      // A question with no clips was never heard.
      seq = { kind, queue, failed: kind === 'question' && !queue.length, then: o.then || null };
      try { player.pause(); } catch (_) {}
      if (queue.length) busy(true);
      playNext();
      return true;
    }

    function stop() {
      seq = null;
      playing = 0;
      cancel(stallTimer);
      try { player.pause(); } catch (_) {}
      busy(false);
    }

    return { play, stop, kind: () => (seq ? seq.kind : null) };
  }

  const api = { CLIP_STALL_MS, CLIP_SLACK_MS, createAudioQueue };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.BoohaMillersburgAudio = api;
})(typeof window !== 'undefined' ? window : null);
