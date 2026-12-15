/* ============================================================
   Millersburg room loading
   js/millersburg-room-loading.js

   prepare(src, fallbackSrc, opts) gets a room image ready before the room
   is shown: it reuses the preloaded image (opts.getImage), waits for it to
   decode, and tries the default room at once if the seasonal one fails.
   One deadline covers the whole attempt, fallback included. It resolves
   with { src, status }:
     ready     src decoded in time
     fallback  src failed; fallbackSrc decoded in time
     failed    both failed (src is fallbackSrc)
     timeout   nothing ready by the deadline (src is the image it was still
               waiting for: the room it wanted, or the default once the
               seasonal one has failed, so known-broken art is never asked
               for again; the page lets it fill in late if she is still there)

   lineFor(fromArea, toArea, dir) is the short bilingual line shown over
   the fade when a room takes long enough to notice: a trip to another
   area names the place, a step within one area names the direction she
   tapped. No direction, no line.
   ============================================================ */
(function (root) {
  'use strict';

  const DEADLINE_MS = 1600;   // PERFORMANCE-BUDGETS.md: room-transition readiness timeout
  const LINE_AFTER_MS = 300;  // the fade takes 220 ms; a warmed room never shows the line

  const AREA_LINES = {
    'town>farm': { en: 'Walking to the farm…', jp: 'のうじょうへ むかっているよ…' },
    'farm>town': { en: 'Walking back to town…', jp: 'まちへ もどっているよ…' },
    'farm>corn': { en: 'Walking to the cornfield…', jp: 'とうもろこしばたけへ むかっているよ…' },
    'corn>farm': { en: 'Walking back to the farm…', jp: 'のうじょうへ もどっているよ…' }
  };
  const STEP_LINES = {
    up: { en: 'Heading up…', jp: 'うえへ すすんでいるよ…' },
    down: { en: 'Heading down…', jp: 'したへ すすんでいるよ…' },
    left: { en: 'Heading left…', jp: 'ひだりへ すすんでいるよ…' },
    right: { en: 'Heading right…', jp: 'みぎへ すすんでいるよ…' }
  };

  function lineFor(fromArea, toArea, dir) {
    if (!dir || !Object.prototype.hasOwnProperty.call(STEP_LINES, dir)) return null;
    if (fromArea && toArea && fromArea !== toArea) {
      const trip = AREA_LINES[`${fromArea}>${toArea}`];
      if (trip) return trip;
    }
    return STEP_LINES[dir];
  }

  // Resolves once img is decoded; rejects if it fails to load.
  function whenDecoded(img) {
    if (!img) return Promise.reject(new Error('no image'));
    if (img.complete && img.naturalWidth === 0 && img.getAttribute && img.getAttribute('src')) {
      return Promise.reject(new Error('image failed'));
    }
    if (typeof img.decode === 'function') return img.decode();
    if (img.complete && img.naturalWidth > 0) return Promise.resolve();
    return new Promise((resolve, reject) => {
      img.addEventListener('load', () => resolve(), { once: true });
      img.addEventListener('error', () => reject(new Error('image failed')), { once: true });
    });
  }

  function prepare(src, fallbackSrc, opts) {
    const o = opts || {};
    const getImage = o.getImage;
    const deadlineMs = typeof o.deadlineMs === 'number' ? o.deadlineMs : DEADLINE_MS;
    const setT = o.setTimeout || root.setTimeout.bind(root);
    const clearT = o.clearTimeout || root.clearTimeout.bind(root);
    return new Promise((resolve) => {
      let done = false;
      const finish = (result) => {
        if (done) return;
        done = true;
        clearT(timer);
        resolve(result);
      };
      let current = src;   // the image still being waited for
      const timer = setT(() => finish({ src: current, status: 'timeout' }), deadlineMs);
      const attempt = (url, isFallback) => {
        current = url;
        let img = null;
        try { img = getImage(url); } catch (_) { img = null; }
        whenDecoded(img).then(
          () => finish({ src: url, status: isFallback ? 'fallback' : 'ready' }),
          () => {
            if (!isFallback && fallbackSrc && fallbackSrc !== url) attempt(fallbackSrc, true);
            else finish({ src: fallbackSrc || url, status: 'failed' });
          }
        );
      };
      attempt(src, false);
    });
  }

  const api = { DEADLINE_MS, LINE_AFTER_MS, AREA_LINES, STEP_LINES, lineFor, whenDecoded, prepare };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.BoohaMillersburgRoomLoading = api;
})(typeof window !== 'undefined' ? window : globalThis);
