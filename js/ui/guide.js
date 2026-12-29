/*
 * This week's guide, on the English pages.
 *
 * The three weekly Blitz games earn a guide (js/core/booha-skins.js). The worlds
 * ask that file for their own picture; the games, their menus and the score card
 * ask here. Without an earned guide, everything is the yellow Booha.
 *
 *   BoohaGuide.earned()      { name, nameJp } or null
 *   BoohaGuide.art(pose)     'still' | 'sway' | 'wave' | 'cheer' -> picture address
 *   BoohaGuide.show(img, p)  puts it in an <img>; a missing picture becomes yellow Booha
 *   BoohaGuide.warm()        loads the dance pictures early, so none flashes
 */
(function (root) {
  'use strict';

  const BASE = '/the-booha-adventure/';
  const YELLOW = {
    still: 'assets/img/booha_ghost.webp', sway: 'assets/img/booha_ghost_dance_sway.webp',
    wave: 'assets/img/booha_ghost_dance_wave.webp', cheer: 'assets/img/booha_ghost_dance_arms_up.webp',
  };
  const ROLE = { still: 'static', sway: 'danceSway', wave: 'danceWave', cheer: 'danceArmsUp' };

  function earned() {
    try {
      const skin = root.BoohaSkins.get(root.BoohaSkins.selectedId());
      return skin ? { name: skin.name, nameJp: skin.nameJp } : null;
    } catch (_) { return null; }
  }
  const yellow = pose => BASE + (YELLOW[pose] || YELLOW.still);
  function art(pose) {
    let found = null;
    try { found = root.BoohaSkins.asset('maze', ROLE[pose] || 'static'); } catch (_) {}
    return found ? BASE + found : yellow(pose);
  }
  function show(img, pose) {
    const src = art(pose);
    if (img.getAttribute('src') === src) return;
    img.onerror = () => { img.onerror = null; img.src = yellow(pose); };
    img.src = src;
  }
  const warmed = new Set();
  function warm() {
    Object.keys(ROLE).forEach(pose => {
      const src = art(pose);
      if (warmed.has(src)) return;
      warmed.add(src);
      new root.Image().src = src;
    });
  }

  root.BoohaGuide = Object.freeze({ earned, art, show, warm });
})(typeof window !== 'undefined' ? window : globalThis);
