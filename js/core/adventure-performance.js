/* Shared runtime performance monitor for the explorable worlds and the Maze.
   It only decides how much is drawn ('high' or 'low'); it never touches sound.

   Playing time is judged 12 seconds at a time. Two slow stretches in a row mean
   low, four good ones mean high again. Room changes, celebrations and popups
   are left out of the time, but they do not wipe it: a student who keeps
   walking is measured like one who stands still. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.BoohaPerformance = factory();
}(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const WINDOW_MS = 12000;
  const LONG_FRAMES = 4;   // this many long frames in 12 s is a slow device; one or two is a hiccup
  const LOW_RENDER_INTERVAL_MS = 1000 / 30;

  function create(options = {}) {
    const lowPowerHint = options.lowPowerHint === true;
    const promotionAllowed = options.allowPromotion !== false && !lowPowerHint;
    const poorAverageFps = Number(options.poorAverageFps) || 40;
    const poorLongFrameMs = Number(options.poorLongFrameMs) || 100;
    // startLow: slow a moment ago. It starts light, but unlike lowPowerHint may recover.
    let tier = lowPowerHint || options.startLow === true ? 'low' : 'high';
    let paused = true;
    let windowStart = 0;
    let lastSample = 0;
    let frameCount = 0;
    let windowWorstFrame = 0;
    let poorWindows = 0;
    let healthyWindows = 0;
    let windowEligible = true;
    let playMs = 0, playFrames = 0, longFrames = 0;     // the stretch being judged
    let dynamicallyDowngraded = tier === 'low' && !lowPowerHint;
    let recentFrameIntervals = [];
    let recentFps = 0;
    let windowFps = 0;
    let averageFps = 0;
    let worstFrame = 0;
    // When each canvas last drew. A page with two canvases gives each its own
    // name: with one shared time, the first to ask took every turn and the
    // other never drew at all.
    const lastDrawn = new Map();
    let overlay = null;
    let overlayTimer = 0;

    function reset(now = 0) {
      paused = true;
      windowStart = Number(now) || 0;
      lastSample = Number(now) || 0;
      frameCount = 0;
      windowWorstFrame = 0;
      windowEligible = true;
      recentFrameIntervals = [];
      recentFps = 0;
      windowFps = 0;
      lastDrawn.clear();
    }

    function pause() {
      reset();   // the stretch being judged is kept: a popup is a gap, not a fresh start
    }

    function sample(now, sampleOptions = {}) {
      const timestamp = Number(now) || 0;
      if (sampleOptions.countForTier === false) windowEligible = false;
      if (paused) {
        paused = false;
        windowStart = timestamp;
        lastSample = timestamp;
        frameCount = 0;
        windowWorstFrame = 0;
        return false;
      }
      const elapsed = Math.max(0, timestamp - lastSample);
      lastSample = timestamp;
      if (elapsed <= 0 || elapsed > 1000) return false;
      frameCount += 1;
      windowWorstFrame = Math.max(windowWorstFrame, elapsed);
      worstFrame = Math.max(worstFrame, elapsed);
      const windowElapsed = timestamp - windowStart;
      recentFrameIntervals.push(elapsed);
      if (recentFrameIntervals.length > 30) recentFrameIntervals.shift();
      const recentElapsed = recentFrameIntervals.reduce((sum, interval) => sum + interval, 0);
      recentFps = recentFrameIntervals.length ? recentFrameIntervals.length / recentElapsed * 1000 : 0;
      const poor = sampleOptions.countForTier === false ? false : judge(elapsed);
      if (windowElapsed < WINDOW_MS) return poor;

      windowFps = frameCount / windowElapsed * 1000;
      averageFps = windowFps;
      windowStart = timestamp;
      frameCount = 0;
      windowWorstFrame = 0;
      windowEligible = true;
      return poor;
    }

    // One playing frame. True when it ends a stretch that was too slow.
    function judge(elapsed) {
      playMs += elapsed;
      playFrames += 1;
      if (elapsed >= poorLongFrameMs) longFrames += 1;
      if (playMs < WINDOW_MS) return false;
      const poor = playFrames / playMs * 1000 < poorAverageFps || longFrames >= LONG_FRAMES;
      playMs = 0; playFrames = 0; longFrames = 0;
      if (poor) { poorWindows += 1; healthyWindows = 0; }
      else { poorWindows = 0; healthyWindows += 1; }
      const mayRecover = dynamicallyDowngraded && promotionAllowed
        && (typeof options.mayRecover !== 'function' || options.mayRecover());
      if (tier === 'high' && poorWindows >= 2) change('low');
      else if (tier === 'low' && mayRecover && healthyWindows >= 4) change('high');
      return poor;
    }

    function change(next) {
      tier = next;
      poorWindows = 0;
      healthyWindows = 0;
      if (next === 'low') dynamicallyDowngraded = true;
      if (typeof options.onTierChange === 'function') options.onTierChange(tier, metrics());
    }

    function shouldRender(now, canvasName = 'world', intervalMs = LOW_RENDER_INTERVAL_MS) {
      if (tier !== 'low') return true;
      const timestamp = Number(now) || 0;
      const last = lastDrawn.get(canvasName);
      if (!last || timestamp - last >= intervalMs - 0.5) {
        lastDrawn.set(canvasName, timestamp);
        return true;
      }
      return false;
    }

    function metrics(extra = {}) {
      return {
        tier,
        recentFps,
        windowFps,
        averageFps,
        worstFrame,
        poorWindows,
        healthyWindows,
        windowEligible,
        dynamicallyDowngraded,
        ...extra,
      };
    }

    function enableOverlay(getMetrics) {
      if (typeof document === 'undefined') return;
      let enabled = false;
      try { enabled = new URLSearchParams(window.location.search).get('perf') === '1'; } catch (_) {}
      if (!enabled || overlay) return;
      overlay = document.createElement('pre');
      overlay.id = `booha-perf-${options.name || 'world'}`;
      overlay.style.cssText = 'position:fixed;left:10px;bottom:10px;z-index:10000;margin:0;padding:8px 10px;max-width:min(360px,calc(100vw - 20px));background:rgba(0,0,0,.82);border:1px solid rgba(143,227,192,.35);border-radius:7px;color:#d8ffe9;font:11px/1.45 ui-monospace,monospace;white-space:pre-wrap;pointer-events:none;';
      document.body.appendChild(overlay);
      const refresh = () => {
        if (!overlay) return;
        let extra = {};
        try { extra = typeof getMetrics === 'function' ? (getMetrics() || {}) : {}; } catch (_) {}
        const m = metrics(extra);
        const lines = [
          `${options.name || 'world'}  ${m.tier || tier}  ${Number(m.recentFps || 0).toFixed(0)} fps`,
          `window ${Number(m.windowFps || 0).toFixed(0)}  worst ${Number(m.worstFrame || 0).toFixed(0)}ms  dpr ${m.dpr ?? '—'}`,
          `room imgs ${m.loadedRoomImageCount ?? '—'}  chars ${m.loadedCharacterImageCount ?? '—'}`,
          `decoded ${formatBytes(m.decodedImageMemoryBytes)}  wanderer ${formatBytes(m.wandererCacheUsageBytes)}/${formatBytes(m.wandererCacheBudgetBytes)}${m.wandererCacheOverBudget ? ' OVER' : ''}`,
          `protected ${formatBytes(m.wandererProtectedBytes)}`,
          `room decode ${m.roomLoadDecodeMs ?? '—'}ms  audio ${m.activeAudioBufferCount ?? '—'}`,
          `sw ${m.serviceWorkerCacheVersion || '—'}`,
        ];
        overlay.textContent = lines.join('\n');
      };
      refresh();
      overlayTimer = window.setInterval(refresh, 500);
    }

    function disposeOverlay() {
      if (overlayTimer) window.clearInterval(overlayTimer);
      overlayTimer = 0;
      if (overlay) overlay.remove();
      overlay = null;
    }

    return {
      sample,
      pause,
      reset,
      shouldRender,
      enableOverlay,
      disposeOverlay,
      isLow: () => tier === 'low',
      getTier: () => tier,
      metrics,
      constants: { windowMs: WINDOW_MS, lowRenderIntervalMs: LOW_RENDER_INTERVAL_MS },
    };
  }

  function formatBytes(value) {
    const bytes = Number(value);
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
    if (bytes >= 1048576) return `${(bytes / 1048576).toFixed(1)} MiB`;
    return `${Math.round(bytes / 1024)} KiB`;
  }

  return { create, formatBytes, WINDOW_MS, LOW_RENDER_INTERVAL_MS };
}));
