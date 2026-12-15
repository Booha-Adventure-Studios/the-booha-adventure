/*
 * Seasonal page backgrounds: the hub, homework page, Maze, and Daily Check
 * wherever it opens (hub, Maze, profile, Millersburg).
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
 * The look is applied once when the page opens. Pages that stay open across
 * days (the hub) call BoohaSeasonalPageBackgrounds.apply() again when the
 * date changes; with no look active, apply() restores every default. Only
 * the active look's images for the names listed here are ever requested.
 */
(function seasonalPageBackgrounds(root) {
  'use strict';

  const doc = root.document;
  if (!doc) return;
  const script = doc.currentScript;
  const names = String((script && script.dataset.backgrounds) || '').split(/\s+/).filter(Boolean);
  const imgDefaults = new Map();
  let current = null;

  function activeLook(api) {
    try { return api.activeLook({ world: 'hub' }); } catch (_) { return null; }
  }

  function watchImage(img) {
    if (imgDefaults.has(img)) return;
    imgDefaults.set(img, img.getAttribute('src'));
    img.addEventListener('error', () => {
      const fallback = imgDefaults.get(img);
      if (!fallback || img.getAttribute('src') === fallback) return;   // default failed: nothing to do
      img.dataset.seasonalFallback = 'default';
      img.src = fallback;
    });
  }

  function apply() {
    const api = root.BoohaSeasonalBackgrounds;
    if (!api || !names.length) return null;
    const look = activeLook(api);
    if (look === current) return current;
    const page = doc.documentElement;

    for (const name of names) {
      const src = look ? api.hubSrc(name, look) : null;
      const href = src ? new URL(src, doc.baseURI).href : null;

      const property = api.HUB_CSS_VARS[name];
      if (property) {
        if (href) {
          const value = `url("${href}")`;
          page.style.setProperty(property, value);
          const probe = new root.Image();
          probe.addEventListener('error', () => {
            // Only undo this look's image, never one applied after it.
            if (page.style.getPropertyValue(property) === value) page.style.removeProperty(property);
          }, { once: true });
          probe.src = href;
        } else {
          page.style.removeProperty(property);
        }
      }

      doc.querySelectorAll(`img[data-seasonal-background="${name}"]`).forEach(img => {
        watchImage(img);
        const next = href || imgDefaults.get(img);
        if (next && img.getAttribute('src') !== next) {
          delete img.dataset.seasonalFallback;
          img.src = next;
        }
      });
    }
    current = look;
    return look;
  }

  root.BoohaSeasonalPageBackgrounds = Object.freeze({ apply });
  apply();
})(typeof window !== 'undefined' ? window : globalThis);
