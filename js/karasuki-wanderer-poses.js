/*
 * Karasuki Wanderer map poses.
 *
 * Each regular Wanderer has a second spot and map pose in its room. A room
 * picks one layout at random, switches on re-entry, and keeps it for the
 * visit (js/karasuki.js). Alternate centers are authored against the room
 * art and tap targets. Cards hosts keep their usual spot.
 *
 * `scale` sizes a map pose whose figure came out smaller than the first
 * pose (measured on the visible figure). It applies only while that pose
 * is on screen, grows from the feet, and grows the tap area with it.
 */
(function () {
  'use strict';

  const MAP_POSES = {
    'ichi-1.webp': { x: 515, y: 550, mapPose: 'ichi-map-alt.webp' },
    'mr_happy-1.webp': { x: 875, y: 590, mapPose: 'mr_happy-map-alt.webp' },
    'kara-ageha-1.webp': { x: 1190, y: 455, mapPose: 'kara-ageha-map-alt.webp' },
    'tom_katsu-1.webp': { x: 975, y: 500, mapPose: 'tom_katsu-map-alt.webp' },
    'denoying-1.webp': { x: 680, y: 520, mapPose: 'denoying-map-alt.webp' },
    'jinguru-kan-1.webp': { x: 495, y: 700, mapPose: 'jinguru-kan-map-alt.webp' },
    'uhibon-1.webp': { x: 650, y: 510, mapPose: 'uhibon-map-alt.webp', scale: 1.06 },
    'jacki-1.webp': { x: 995, y: 375, mapPose: 'jacki-map-alt.webp' },
    'tanoshiika-1.webp': { x: 700, y: 470, mapPose: 'tanoshiika-map-alt.webp' },
    'jamariko-1.webp': { x: 875, y: 450, mapPose: 'jamariko-map-alt.webp' },
    'san-1.webp': { x: 1120, y: 610, mapPose: 'san-map-alt.webp' },
    'oboteruyo-1.webp': { x: 505, y: 755, mapPose: 'oboteruyo-map-alt.webp' },
    'gorogane-1.webp': { x: 945, y: 495, mapPose: 'gorogane-map-alt.webp', scale: 1.14 },
    'sumiyo_horaguchi-1.webp': { x: 610, y: 503, mapPose: 'sumiyo_horaguchi-map-alt.webp' },
    'amekuro-1.webp': { x: 925, y: 505, mapPose: 'amekuro-map-alt.webp' },
    'snakuma-1.webp': { x: 590, y: 600, mapPose: 'snakuma-map-alt.webp' },
    'robert-1.webp': { x: 560, y: 530, mapPose: 'robert-map-alt.webp' },
    'jeffrey-1.webp': { x: 935, y: 455, mapPose: 'jeffrey-map-alt.webp' },
    'johnny-1.webp': { x: 1240, y: 320, mapPose: 'johnny-map-alt.webp', scale: 1.3 },
    'nulvane-1.webp': { x: 940, y: 555, mapPose: 'nulvane-map-alt.webp' },
    'yukan-1.webp': { x: 540, y: 495, mapPose: 'yukan-map-alt.webp' },
    'ni-1.webp': { x: 1040, y: 615, mapPose: 'ni-map-alt.webp' },
    'woozlebock-1.webp': { x: 1015, y: 352, mapPose: 'woozlebock-map-alt.webp' },
    'mimasayuki-1.webp': { x: 530, y: 520, mapPose: 'mimasayuki-map-alt.webp', scale: 1.1 },
    'columbus-1.webp': { x: 625, y: 460, mapPose: 'columbus-map-alt.webp' },
    'whistler-1.webp': { x: 1030, y: 610, mapPose: 'whistler-map-alt.webp' },
    'october_moriyama-1.webp': { x: 820, y: 420, mapPose: 'october_moriyama-map-alt.webp' },
    'poopika-1.webp': { x: 870, y: 630, mapPose: 'poopika-map-alt.webp' },
    'chillicothe-1.webp': { x: 620, y: 447, mapPose: 'chillicothe-map-alt.webp' },
    'takachika_green-1.webp': { x: 665, y: 417, mapPose: 'takachika_green-map-alt.webp' },
    'pugoo-1.webp': { x: 980, y: 590, mapPose: 'pugoo-map-alt.webp', scale: 1.16 },
    'ena_yamakage-1.webp': { x: 1015, y: 490, mapPose: 'ena_yamakage-map-alt.webp' },
    'mouhitome-1.webp': { x: 550, y: 560, mapPose: 'mouhitome-map-alt.webp' },
    'shoganai-1.webp': { x: 565, y: 280, mapPose: 'shoganai-map-alt.webp' },
    'tsukigase_jubei-1.webp': { x: 550, y: 490, mapPose: 'tsukigase_jubei-map-alt.webp' },
    'mikachan-1.webp': { x: 1135, y: 640, mapPose: 'mikachan-map-alt.webp' },
  };

  // The size factor applies only while the loaded map pose is drawn: never
  // to the first pose shown while it loads, and never to the popup pose.
  function poseScale(w) {
    const alt = w && w.images && w.images[2];
    if (!w || w.pose === 1 || !(w.mapPoseScale > 0)) return 1;
    return alt && alt.complete && alt.naturalWidth > 0 ? w.mapPoseScale : 1;
  }

  // The layout a room shows on this entry: random on the first visit, then
  // it switches on every re-entry. `layouts` lives for the page visit.
  function enterLayout(layouts, roomId, random) {
    const next = layouts.has(roomId) ? !layouts.get(roomId) : random() < 0.5;
    layouts.set(roomId, next);
    return next;
  }

  // The image a Wanderer shows on the map: its map pose when this visit uses
  // one (frames: first, popup, map pose), otherwise its first pose.
  function shownImage(w) {
    const images = (w && w.images) || [];
    return images[images.length > 2 ? 2 : 0] || null;
  }

  // Resolves true once every image is loaded and decoded, or false after
  // capMs, whichever comes first. A broken image never holds anything up.
  function whenReady(images, capMs, timers) {
    const list = (images || []).filter(Boolean);
    const decoded = img => (typeof img.decode === 'function' ? img.decode().catch(() => {}) : Promise.resolve());
    const one = img => {
      if (img.complete) return img.naturalWidth > 0 ? decoded(img) : Promise.resolve();
      return new Promise(done => {
        img.addEventListener('load', () => decoded(img).then(done), { once: true });
        img.addEventListener('error', done, { once: true });
      });
    };
    return new Promise(resolve => {
      const timer = timers.setTimeout(() => resolve(false), capMs);
      Promise.all(list.map(one)).then(() => { timers.clearTimeout(timer); resolve(true); });
    });
  }

  window.KARASUKI_WANDERER_MAP_POSES = MAP_POSES;
  window.KarasukiWandererPoses = Object.freeze({ poseScale, enterLayout, shownImage, whenReady });
})();
