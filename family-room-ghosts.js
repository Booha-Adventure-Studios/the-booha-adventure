/* Akiya's exploration hauntings. Ghosts use existing transparent room artwork.
   Each clock runs only during exploration; movement and clues remain playable. */
(function () {
  'use strict';

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const rand = (min, max) => min + Math.random() * (max - min);

  function create(api) {
    const images = new Map();
    const sightings = new Map();
    let room = null;
    let collected = 0;
    let active = null;
    let elapsed = 0;
    let lastFrame = null;
    let nextAt = 0;
    let captured = false;
    const fadeIn = api.reduced ? 1100 : 520;
    const fadeOut = api.reduced ? 1100 : 480;

    function eligible() {
      return api.hauntings.filter(ghost => ghost.rooms[room] && collected >= ghost.afterEvidence);
    }

    function prepare() {
      const urls = [];
      for (const ghost of eligible()) {
        const url = api.overlayAssetUrl(ghost);
        urls.push(url);
        if (images.has(ghost.id)) continue;
        const art = new Image();
        images.set(ghost.id, art);
        art.onerror = () => images.delete(ghost.id);
        art.src = url;
      }
      return urls;
    }

    function enter(roomId, evidence) {
      room = roomId;
      collected = evidence;
      active = null;
      captured = false;
      elapsed = 0;
      lastFrame = null;
      // Give players a quiet second on arrival, then make the first sighting
      // dependable. Returning after two clues brings out the follower first.
      nextAt = rand(950, 1550);
      return prepare();
    }

    function evidenceChanged(evidence) {
      collected = evidence;
      if (!active) nextAt = Math.min(nextAt, elapsed + 420);
      return prepare();
    }

    function distance(point) {
      const [x, y] = api.roomPoint(point);
      const { booha } = api.snapshot();
      return Math.hypot(x - booha.x, y - booha.y);
    }

    function cue(name, level) {
      const [x, y] = api.roomPoint(active.point);
      api.onHaunt(name, level, x, y);
    }

    function seen(ghost) { return sightings.get(`${room}:${ghost.id}`) || 0; }

    function chooseGhost() {
      const available = eligible().filter(ghost => api.imageReady(images.get(ghost.id)));
      // At the first opportunity after the mystery deepens, prioritize its new
      // apparition. Later encounters alternate with the room's other ghost.
      return available.find(ghost => ghost.id === 'follower' && seen(ghost) === 0)
        || available.sort((a, b) => seen(a) - seen(b))[0];
    }

    function farthestPoint(ghost, exclude = -1) {
      return ghost.rooms[room].map((point, index) => ({ point, index, distance: distance(point) }))
        .filter(entry => entry.index !== exclude).sort((a, b) => b.distance - a.distance)[0];
    }

    function startGhost(ghost) {
      const { point, index } = farthestPoint(ghost);
      active = { ghost, point: [...point], anchor: index, age: 0, fadingAt: null, hops: 0, nextSound: 1400 };
      sightings.set(`${room}:${ghost.id}`, seen(ghost) + 1);
      if (ghost.id === 'eyes') cue('move', .11);
      if (ghost.id === 'follower') cue('move', .15);
    }

    function fade() {
      if (active.fadingAt === null) active.fadingAt = active.age;
    }

    function finishOrRelocate() {
      const { ghost, hops, anchor } = active;
      if (ghost.id === 'eyes' && hops < 2) {
        // The eyes vanish before appearing elsewhere in the shoji. Their
        // movement is never a visible teleport or a chase.
        const next = farthestPoint(ghost, anchor);
        active.point = [...next.point];
        active.anchor = next.index;
        active.hops += 1;
        active.age = -500;
        active.fadingAt = null;
        return;
      }
      active = null;
      nextAt = elapsed + rand(7500, 12500);
    }

    function pursuing() { return active?.ghost.id === 'follower' && active.age >= 2200 && active.fadingAt === null && !captured; }

    function defend() {
      if (!pursuing()) return false;
      fade();
      cue('anomaly', .2);
      return true;
    }

    function follow(dt, gap) {
      if (!pursuing()) return;
      if (gap < api.roomMinDimension() * .075) {
        captured = true;
        api.onCapture();
        return;
      }
      const [x, y] = api.roomPoint(active.point);
      const { booha } = api.snapshot();
      const step = Math.min(gap, api.roomMinDimension() * .24 * dt / 1000);
      const { u, v } = api.roomCoordinates(x + (booha.x - x) * step / gap, y + (booha.y - y) * step / gap);
      active.point = [u, v];
      if (active.age >= active.nextSound) {
        cue('move', .09);
        active.nextSound = active.age + 1600;
      }
    }

    function update(time) {
      if (!Number.isFinite(time)) return;
      const { state, paused, exitConfirmOpen } = api.snapshot();
      if (captured || !room || state !== 'exploring' || paused || exitConfirmOpen) { pause(); return; }
      const dt = lastFrame === null ? 0 : clamp(time - lastFrame, 0, 100);
      lastFrame = time;
      elapsed += dt;
      if (!active) {
        if (elapsed < nextAt) return;
        const ghost = chooseGhost();
        if (ghost) startGhost(ghost); else nextAt = elapsed + 750;
        return;
      }
      const previousAge = active.age;
      active.age += dt;
      if (active.age < 0) return;
      if (previousAge < 0) cue('move', .1);
      if (active.fadingAt !== null) {
        if (active.age >= active.fadingAt + fadeOut) finishOrRelocate();
        return;
      }
      const gap = distance(active.point);
      const illuminated = gap < api.lightRadius() * .92;
      switch (active.ghost.id) {
        case 'watcher':
          // Stand in the doorway until Booha actually approaches, or fade
          // away after several seconds if left alone.
          if (active.age >= fadeIn + 650 && illuminated) { cue('anomaly', .16); fade(); }
          else if (active.age > 8200) fade();
          break;
        case 'eyes':
          if (active.age > 2550 || (active.age >= fadeIn + 300 && illuminated)) fade();
          break;
        case 'follower':
          // The Follower gives a brief warning, then hunts until repelled, escaped or caught.
          follow(dt, gap);
          break;
      }
    }

    function pause() { lastFrame = null; }

    function opacity() {
      if (!active || active.age < 0) return 0;
      if (active.fadingAt !== null) return clamp(1 - (active.age - active.fadingAt) / fadeOut, 0, 1);
      return clamp(active.age / fadeIn, 0, 1);
    }

    function lightScale() {
      if (!active || api.reduced) return 1;
      const closeness = clamp(1 - distance(active.point) / (api.lightRadius() * 2), 0, 1);
      return 1 - closeness * opacity() * .13;
    }

    function draw() {
      const alpha = opacity();
      if (!active || alpha <= 0) return;
      const art = images.get(active.ghost.id);
      if (!api.imageReady(art)) return;
      const [x, y] = api.roomPoint(active.point);
      const size = api.roomMinDimension() * active.ghost.artSize;
      const scale = size / Math.max(art.naturalWidth, art.naturalHeight);
      const w = art.naturalWidth * scale, h = art.naturalHeight * scale;
      const ctx = api.ctx;
      ctx.save();
      // A low, cool outline separates the silhouette from the dark walls.
      // No bright flash or opaque rectangle accompanies an apparition.
      ctx.globalAlpha *= alpha * (active.ghost.id === 'eyes' ? .92 : .83);
      ctx.shadowColor = 'rgba(132,155,179,.34)';
      ctx.shadowBlur = Math.max(3, api.roomMinDimension() * .014);
      ctx.drawImage(art, x - w / 2, y - h / 2, w, h);
      ctx.restore();
    }

    return { enter, evidenceChanged, update, pause, draw, lightScale, pursuing, defend };
  }

  window.FamilyRoomGhosts = { create };
})();
