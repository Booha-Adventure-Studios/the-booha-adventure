/* Akiya house traversal. Room artwork is requested only when approached. */
(function () {
  'use strict';

  function create(api) {
    const doorButton = document.getElementById('house-doorway');
    const location = document.getElementById('house-location');
    const status = document.getElementById('house-status');
    const images = new Map();
    let roomId = 'genkan';
    let loading = false;
    let retryRequired = false;
    const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

    function message(text) { status.textContent = text; }

    function draw() {
      const { state, exitConfirmOpen, width, height, roomCamera } = api.snapshot();
      doorButton.hidden = state !== 'exploring' || loading || exitConfirmOpen;
      if (doorButton.hidden) return;
      const door = api.doors[roomId];
      const [x, y] = api.roomPoint(door.point);
      doorButton.style.left = `${clamp(x + roomCamera.x, 68, width - 68)}px`;
      doorButton.style.top = `${clamp(y + roomCamera.y, 100, height - 86)}px`;
      doorButton.textContent = door.label;
    }

    function approach() {
      const { state, exitConfirmOpen, booha } = api.snapshot();
      if (state !== 'exploring' || loading || exitConfirmOpen) return;
      retryRequired = false;
      [booha.targetX, booha.targetY] = api.roomPoint(api.doors[roomId].point);
    }

    async function load(nextRoom) {
      if (loading) return;
      loading = true;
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
        const controller = window.navigator?.serviceWorker?.controller;
        if (controller) {
          const urls = [content.base, ...api.audioUrls].map(url => new URL(url, window.location.href).pathname);
          controller.postMessage({ type: 'CACHE_URLS', payload: urls });
        }
        roomId = nextRoom;
        const room = api.rooms.find(entry => entry.id === roomId);
        api.enter(roomId, art, api.doors[roomId].arrival);
        location.textContent = `${room.name} / ${room.jp}`;
        message('Explore the house / いえを たんけん');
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
      if (api.snapshot().state !== 'title' || loading) return;
      retryRequired = false;
      api.ensureAudio();
      load('genkan');
    }

    function update() {
      const { state, exitConfirmOpen, booha } = api.snapshot();
      if (state !== 'exploring' || loading || exitConfirmOpen) return;
      const door = api.doors[roomId];
      const [x, y] = api.roomPoint(door.point);
      const near = Math.hypot(booha.x - x, booha.y - y) < api.roomMinDimension() * .055;
      if (!near) retryRequired = false;
      if (near && !retryRequired) load(door.to);
      else draw();
    }

    doorButton.addEventListener('click', approach);
    return { start, approach, update, draw, get loading() { return loading; } };
  }

  window.FamilyRoomExploration = { create };
})();
