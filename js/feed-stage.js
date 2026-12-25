/* Feed Booha: the stage. Two sizes, wide for landscape and tall for portrait,
   fitted to the bottom of the screen with the room's picture filling the rest.
   Also draws what belongs to the room: hooks, lights and the stars of a catch.

   All positions are stage units. view is what the screen shows of them, which
   is usually a little more than the stage: the candy bounces off the edges of
   the screen, not off walls nobody can see. */
(function () {
  'use strict';

  const SIZES = { wide: { W: 1200, H: 800 }, tall: { W: 540, H: 960 } };
  const MAX_PIXELS = 2.6e6;             // old iPads: a full Retina canvas is too much
  const LIGHT_REACH = 48;               // candy to light, centre to centre
  const stage = { kind: 'tall', W: 540, H: 960, floor: 900, scale: 1, view: { left: 0, right: 540, top: 0, bottom: 960 } };
  let canvas = null, ctx = null, backdrop = null, picture = '', glow = null, left = 0, top = 0;

  const landscape = () => window.innerWidth > window.innerHeight;
  const kindFor = level => (landscape() && level.wide ? 'wide' : 'tall');

  // The layout of a level that suits the screen now (old levels have only one).
  function layoutOf(level) {
    const kind = kindFor(level);
    return level[kind] ? Object.assign({ id: level.id, room: level.room, parCuts: level.parCuts }, level[kind]) : level;
  }

  function init(theCanvas, theContext) {
    canvas = theCanvas; ctx = theContext;
    backdrop = document.getElementById('roomBackdrop');
    addSparkles();
  }

  // A few slow glints in the air, between the picture and the game.
  function addSparkles() {
    const layer = document.createElement('div');
    layer.className = 'particle-layer';
    canvas.before(layer);
    for (let i = 0; i < 16; i++) {
      const dot = document.createElement('div'), size = 1.5 + Math.random() * 4, seconds = 1.8 + Math.random() * 3;
      dot.className = 'dom-sparkle';
      dot.style.cssText = `left:${Math.random() * 100}%;bottom:${Math.random() * 100}%;width:${size}px;height:${size}px;` +
        `animation-duration:${seconds}s;animation-delay:${-Math.random() * seconds}s`;
      layer.appendChild(dot);
    }
  }

  function setKind(kind) {
    stage.kind = kind;
    Object.assign(stage, SIZES[kind]);
    stage.floor = stage.H - 60;
    fit();
  }

  function fit() {
    if (!canvas) return;
    const box = canvas.getBoundingClientRect(), w = box.width || stage.W, h = box.height || stage.H;
    const scale = Math.min(w / stage.W, h / stage.H);
    left = (w - stage.W * scale) / 2;
    top = h - stage.H * scale;
    stage.scale = scale;
    stage.view = { left: -left / scale, right: stage.W + left / scale, top: -top / scale, bottom: stage.H };
    const sharp = Math.max(1, Math.min(2, window.devicePixelRatio || 1, Math.sqrt(MAX_PIXELS / (w * h))));
    const pw = Math.round(w * sharp), ph = Math.round(h * sharp);
    if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
    ctx.setTransform(scale * sharp, 0, 0, scale * sharp, left * sharp, top * sharp);
  }

  function point(evt) {
    const box = canvas.getBoundingClientRect();
    return { x: (evt.clientX - box.left - left) / stage.scale, y: (evt.clientY - box.top - top) / stage.scale };
  }

  // The picture follows the screen, not the level, and fades up when it changes.
  function showRoom(room, next) {
    if (!room || !backdrop) return;
    const kind = landscape() ? 'wide' : 'tall', src = room.art[kind];
    if (src !== picture) {
      picture = src;
      backdrop.style.backgroundImage = `url("${src}")`;
      backdrop.classList.remove('room-in');
      void backdrop.offsetWidth;                    // restart the fade
      backdrop.classList.add('room-in');
    }
    if (next) new Image().src = next.art[kind];     // ready before the door opens
  }

  // ── Drawing ────────────────────────────────────────────────
  // The rope hangs from somewhere: a thin line up out of sight, and an iron ring.
  function drawHook(x, y) {
    ctx.save();
    ctx.strokeStyle = 'rgba(30,20,14,0.85)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x, stage.view.top - 20); ctx.lineTo(x, y - 8); ctx.stroke();
    ctx.lineWidth = 5; ctx.strokeStyle = '#2b2119';
    ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 2; ctx.strokeStyle = '#b08a4a';
    ctx.beginPath(); ctx.arc(x, y, 9, Math.PI * 1.05, Math.PI * 1.8); ctx.stroke();
    ctx.restore();
  }

  function glowPicture() {
    if (glow) return glow;
    glow = document.createElement('canvas'); glow.width = glow.height = 128;
    const g = glow.getContext('2d'), fade = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    [[0, 'rgba(255,255,244,1)'], [0.1, 'rgba(255,240,170,1)'], [0.24, 'rgba(255,205,90,0.5)'], [0.55, 'rgba(255,170,60,0.14)'], [1, 'rgba(255,150,40,0)']]
      .forEach(([at, color]) => fade.addColorStop(at, color));
    g.fillStyle = fade; g.fillRect(0, 0, 128, 128);
    return glow;
  }

  function drawLights(lights, seconds) {
    if (!lights || !lights.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    lights.forEach((l, i) => {
      if (l.got) return;
      const beat = Math.sin(seconds * 2.4 + i * 2.1), size = 104 + beat * 12;
      const x = l.x + Math.sin(seconds * 1.3 + i) * 3, y = l.y + Math.cos(seconds * 1.7 + i * 2) * 4;
      ctx.globalAlpha = 0.86 + beat * 0.14;
      ctx.drawImage(glowPicture(), x - size / 2, y - size / 2, size, size);
    });
    ctx.restore();
  }

  // Lights the candy is touching now. Marks them, and says which are new.
  function touchLights(lights, candy) {
    return (lights || []).filter(l => !l.got && Math.hypot(candy.x - l.x, candy.y - l.y) < LIGHT_REACH && (l.got = true));
  }

  Object.assign(stage, { init, setKind, kindFor, layoutOf, fit, point, showRoom, drawHook, drawLights, touchLights });
  window.FeedStage = stage;
})();
