/*
 * Seasonal page backgrounds: the hub, homework page and Maze.
 *
 * Load after js/core/seasonal-backgrounds.js and name the backgrounds this
 * page shows on the script tag:
 *   <script src="js/ui/seasonal-page-backgrounds.js" data-backgrounds="background-1"></script>
 *
 * CSS backgrounds read a custom property with their default as fallback, e.g.
 *   var(--seasonal-background-1, url('../assets/img/background-1.webp'))
 * The property is set straight away (so the page never flashes its summer
 * art first) to a full address (relative paths in custom properties can
 * resolve against the stylesheet instead of the page). If the seasonal image
 * fails to load, the property is removed and the default shows.
 *
 * <img data-seasonal-background="maze"> elements switch to the seasonal
 * image and go back to their own default if it fails.
 *
 * The look is chosen once, when the page opens. Only the active look's
 * images for the names listed here are ever requested.
 */
(function applySeasonalPageBackgrounds(root) {
  'use strict';

  const doc = root.document;
  const api = root.BoohaSeasonalBackgrounds;
  if (!doc || !api) return;

  const script = doc.currentScript;
  const names = String((script && script.dataset.backgrounds) || '').split(/\s+/).filter(Boolean);
  let look = null;
  try { look = api.activeLook(); } catch (_) { look = null; }
  if (!look || !names.length) return;

  const page = doc.documentElement;
  for (const name of names) {
    const src = api.hubSrc(name, look);
    if (!src) continue;
    const href = new URL(src, doc.baseURI).href;

    const property = api.HUB_CSS_VARS[name];
    if (property) {
      page.style.setProperty(property, `url("${href}")`);
      const probe = new root.Image();
      probe.addEventListener('error', () => page.style.removeProperty(property), { once: true });
      probe.src = href;
    }

    doc.querySelectorAll(`img[data-seasonal-background="${name}"]`).forEach(img => {
      const fallback = img.getAttribute('src');
      img.addEventListener('error', () => {
        if (img.dataset.seasonalFallback || !fallback) return;
        img.dataset.seasonalFallback = 'default';
        img.src = fallback;
      });
      img.src = href;
    });
  }
})(typeof window !== 'undefined' ? window : globalThis);
