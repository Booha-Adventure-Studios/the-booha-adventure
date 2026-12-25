/* Akiya house traversal. Room artwork is requested only when approached. */
(function () {
  'use strict';

  function create(api) {
    const doorButton = document.getElementById('house-doorway');
    const location = document.getElementById('house-location');
    const status = document.getElementById('house-status');
    const investigation = document.getElementById('house-investigation');
    const investigateButton = document.getElementById('house-investigate');
    const notesSummary = document.getElementById('house-notes-summary');
    const notes = document.getElementById('house-notes');
    const latest = document.getElementById('house-latest');
    const images = new Map();
    const clueImages = new Map();
    const cacheRequested = new Set();
    const warning = document.getElementById('house-orientation');
    const warningShadow = document.getElementById('orientation-shadow');
    const warningText = document.getElementById('orientation-count');
    const chaseText = document.getElementById('house-chase');
    const defense = document.getElementById('house-defense');
    let portraitMs = 0;
    let portraitFrame = null;
    let captured = false;
    let captureFrame = null;
    const ghosts = window.FamilyRoomGhosts.create({ ...api, onCapture: capture });

    function capture() {
      if (captured) return;
      captured = true;
      captureFrame = null;
      api.releasePointerInteraction();
      warning.hidden = false;
      warningShadow.style.transform = 'scale(3.4)';
      warningText.textContent = 'IT FOUND YOU / みつかった';
      warning.classList.add('caught');
    }

    function portrait() {
      const { width, height } = api.snapshot();
      return width > 0 && height > width;
    }

    function orientation(time) {
      const { paused } = api.snapshot();
      if (captured) {
        if (captureFrame === null) captureFrame = time;
        if (time - captureFrame >= 1200) api.exitHouse();
        return true;
      }
      if (!portrait()) {
        warning.hidden = true;
        portraitMs = 0;
        portraitFrame = null;
        return false;
      }
      warning.hidden = false;
      if (!paused && portraitFrame !== null) portraitMs += clamp(time - portraitFrame, 0, 100);
      portraitFrame = paused ? null : time;
      ghosts.pause();
      const progress = Math.min(1, portraitMs / 12000);
      warningShadow.style.transform = `scale(${.45 + progress * 2.7})`;
      warningShadow.style.opacity = String(.42 + progress * .56);
      warningText.textContent = `TURN SIDEWAYS BEFORE IT REACHES YOU · ${Math.ceil((12000 - portraitMs) / 1000)} / よこに して！`;
      if (progress >= 1) capture();
      return true;
    }

    function defend() {
      if (captured || portrait() || !ghosts.pursuing() || !api.consumeCharge()) return;
      ghosts.defend();
      draw();
    }

    let collected = 0;
    let roomId = 'genkan';
    let loading = false;
    let retryRequired = false;
    const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

    function message(text) { status.textContent = text; }

    // Derive the opening story from an ordered prefix of stable evidence IDs.
    // Older weekly saves without this field start at the beginning.
    function readEvidence(data) {
      const ids = data?.weekly?.worlds?.familyRoom?.investigationEvidence;
      if (!Array.isArray(ids)) return 0;
      const firstMissing = api.evidence.findIndex(clue => !ids.includes(clue.id));
      return firstMissing < 0 ? api.evidence.length : firstMissing;
    }

    function restoreEvidence() {
      try { collected = readEvidence(window.BoohaAdventure?.save?.load?.()); }
      catch (_) { collected = 0; }
    }

    function persistEvidence() {
      const save = window.BoohaAdventure?.save;
      if (!save?.load || !save?.save) return;
      try {
        const data = save.load() || {};
        const weekly = data.weekly || (data.weekly = {});
        const worlds = weekly.worlds || (weekly.worlds = {});
        const familyRoom = worlds.familyRoom || (worlds.familyRoom = {});
        collected = Math.max(collected, readEvidence(data));
        familyRoom.investigationEvidence = api.evidence.slice(0, collected).map(clue => clue.id);
        save.save(data);
      } catch (error) { console.warn('[Family Room] investigation save unavailable', error); }
    }

    function updateNotes() {
      notesSummary.textContent = `CASE NOTES · ${collected} / じけんメモ`;
      notes.textContent = collected ? api.evidence.slice(0, collected).map(clue => `${clue.en}\n${clue.jp}`).join('\n\n')
        : 'No evidence yet. / まだ なにも みつかっていない。';
      message(api.evidence[collected]?.hint || 'Something is still inside. / まだ なにかが いえの なかに いる。');
    }

    function visibleEvidence() {
      return api.evidence.slice(0, collected + 1).filter(clue => clue.room === roomId);
    }

    function anomalyFor(clue) {
      return api.content[clue.room].anomalies.find(anomaly => anomaly.id === clue.anomaly);
    }

    function requestCache(urls) {
      const controller = window.navigator?.serviceWorker?.controller;
      if (!controller) return;
      const paths = urls.map(url => new URL(url, window.location.href).pathname).filter(url => !cacheRequested.has(url));
      if (!paths.length) return;
      try {
        controller.postMessage({ type: 'CACHE_URLS', payload: paths });
        paths.forEach(url => cacheRequested.add(url));
      } catch (error) { console.warn('[Family Room] cache request unavailable', error); }
    }

    function prepareEvidence() {
      const urls = [];
      for (const clue of visibleEvidence()) {
        const url = api.overlayAssetUrl(anomalyFor(clue));
        urls.push(url);
        if (clueImages.has(clue.id)) continue;
        const art = new Image();
        clueImages.set(clue.id, art);
        art.onerror = () => {
          clueImages.delete(clue.id);
          if (roomId === clue.room) message('Evidence unavailable. Return to retry. / もどって もういちど。');
        };
        art.src = url;
      }
      return urls;
    }

    function drawEvidence() {
      for (const clue of visibleEvidence()) {
        const art = clueImages.get(clue.id);
        if (api.imageReady(art)) api.drawAnomaly(anomalyFor(clue), art);
      }
    }

    function nearbyEvidence() {
      const { state, exitConfirmOpen, booha } = api.snapshot();
      const clue = api.evidence[collected];
      if (captured || portrait() || ghosts.pursuing() || state !== 'exploring' || exitConfirmOpen || loading || clue?.room !== roomId || !api.imageReady(clueImages.get(clue.id))) return null;
      const [u, v, radius] = anomalyFor(clue).target;
      const [x, y] = api.roomPoint([u, v]);
      return Math.hypot(booha.x - x, booha.y - y) <= api.roomMinDimension() * Math.min(radius, .13) ? clue : null;
    }

    function investigate() {
      const clue = nearbyEvidence();
      if (!clue) return;
      collected += 1;
      persistEvidence();
      updateNotes();
      latest.textContent = `${clue.en}\n${clue.jp}`;
      latest.hidden = false;
      requestCache([...prepareEvidence(), ...ghosts.evidenceChanged(collected)]);
      api.onDiscovery();
      draw();
    }

    function draw() {
      const { state, exitConfirmOpen, width, height, roomCamera } = api.snapshot();
      doorButton.hidden = captured || portrait() || state !== 'exploring' || loading || exitConfirmOpen;
      chaseText.hidden = doorButton.hidden || !ghosts.pursuing();
      defense.hidden = chaseText.hidden;
      defense.disabled = api.charges() < 1;
      defense.textContent = `FLASHLIGHT · ${api.charges()} / フラッシュライト`;
      investigation.hidden = state !== 'exploring' || exitConfirmOpen;
      investigateButton.hidden = !nearbyEvidence();
      if (doorButton.hidden) return;
      const door = api.doors[roomId];
      const [x, y] = api.roomPoint(door.point);
      doorButton.style.left = `${clamp(x + roomCamera.x, 68, width - 68)}px`;
      doorButton.style.top = `${clamp(y + roomCamera.y, 100, height - 86)}px`;
      doorButton.textContent = door.label;
    }

    function approach() {
      const { state, exitConfirmOpen, booha } = api.snapshot();
      if (captured || portrait() || state !== 'exploring' || loading || exitConfirmOpen) return;
      retryRequired = false;
      [booha.targetX, booha.targetY] = api.roomPoint(api.doors[roomId].point);
    }

    async function load(nextRoom) {
      if (loading) return;
      loading = true;
      ghosts.pause();
      draw();
      message('Entering… / はいる…');
      api.releasePointerInteraction();
      const content = api.content[nextRoom];
      try {
        let art = images.get(nextRoom);
        if (!art) {
          art = new Image();
          const ready = new Promise((resolve, reject) => {
            art.onload = resolve;
            art.onerror = reject;
          });
          art.src = content.base;
          if (!api.imageReady(art)) await ready;
          if (!api.imageReady(art)) throw new Error('Room image unavailable');
          images.set(nextRoom, art);
        }
        roomId = nextRoom;
        latest.hidden = true;
        requestCache([content.base, ...api.audioUrls, ...prepareEvidence(), ...ghosts.enter(roomId, collected)]);
        const room = api.rooms.find(entry => entry.id === roomId);
        api.enter(roomId, art, api.doors[roomId].arrival);
        location.textContent = `${room.name} / ${room.jp}`;
        updateNotes();
      } catch (error) {
        console.warn('[Family Room] house image unavailable', error);
        message('Room unavailable. Try again. / もういちど');
        retryRequired = true;
      } finally {
        loading = false;
        draw();
      }
    }

    function start() {
      if (portrait() || captured || api.snapshot().state !== 'title' || loading) return;
      retryRequired = false;
      restoreEvidence();
      updateNotes();
      api.ensureAudio();
      load('genkan');
    }

    function update(time) {
      const { state, exitConfirmOpen, paused, booha } = api.snapshot();
      if (state !== 'exploring' || loading || exitConfirmOpen || paused) { ghosts.pause(); return; }
      const door = api.doors[roomId];
      const [x, y] = api.roomPoint(door.point);
      const near = Math.hypot(booha.x - x, booha.y - y) < api.roomMinDimension() * .055;
      if (!near) retryRequired = false;
      if (near && !retryRequired) load(door.to);
      else { ghosts.update(time); draw(); }
    }

    doorButton.addEventListener('click', approach);
    investigateButton.addEventListener('click', investigate);
    defense.addEventListener('click', defend);
    return { start, approach, investigate, update, draw, drawEvidence, orientation, defend, get blocked() { return portrait() || captured; },
      drawGhosts: ghosts.draw, ghostLightScale: ghosts.lightScale, pauseGhosts: () => { ghosts.pause(); portraitFrame = null; },
      get loading() { return loading; } };
  }

  window.FamilyRoomExploration = { create };
})();
