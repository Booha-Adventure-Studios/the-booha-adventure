/* ============================================================
   Millersburg quiz effects
   js/millersburg-quiz-fx.js

   Small moving touches for the listening questions, all made in code
   (no image files):
     fireflies(box, count)    drifting lights behind the questions
     bolt(fromEl, toEl, done) a spark flies from the answer to the power
                              meter; done() runs when it lands
     burst(el, count)         sparks pop out of a right answer
   Colors are the Millersburg lantern set: amber, teal, plum, moss.
   With "reduce motion" on, nothing moves: bolt() calls done() at once.
   ============================================================ */
(function (root) {
  'use strict';

  const COLORS = ['#ffb347', '#4fd1c5', '#c58cff', '#9be36b', '#ffd98a'];
  const BOLT_MS = 460;

  function still() {
    try { return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); }
    catch (_) { return false; }
  }

  function pick(list) { return list[Math.floor(Math.random() * list.length)]; }

  function centre(el) {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  function fireflies(box, count) {
    if (!box || box.querySelector('.mb-flies')) return;
    const layer = document.createElement('div');
    layer.className = 'mb-flies';
    layer.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < count; i++) {
      const fly = document.createElement('i');
      fly.style.left = `${Math.round(Math.random() * 100)}%`;
      fly.style.top = `${Math.round(20 + Math.random() * 75)}%`;
      fly.style.setProperty('--fly-color', pick(COLORS));
      fly.style.setProperty('--fly-x', `${Math.round(Math.random() * 80 - 40)}px`);
      fly.style.setProperty('--fly-y', `${Math.round(-30 - Math.random() * 60)}px`);
      fly.style.animationDuration = `${(5 + Math.random() * 6).toFixed(1)}s`;
      fly.style.animationDelay = `${(-Math.random() * 8).toFixed(1)}s`;
      layer.appendChild(fly);
    }
    box.insertBefore(layer, box.firstChild);
  }

  function spark(x, y, color, size) {
    const el = document.createElement('i');
    el.className = 'mb-spark';
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.width = el.style.height = `${size}px`;
    el.style.setProperty('--spark-color', color);
    document.body.appendChild(el);
    return el;
  }

  function bolt(fromEl, toEl, done) {
    const finish = typeof done === 'function' ? done : () => {};
    if (!fromEl || !toEl || still() || typeof Element === 'undefined' || !Element.prototype.animate) { finish(); return; }
    const a = centre(fromEl);
    const b = centre(toEl);
    const el = spark(a.x, a.y, '#ffd98a', 18);
    el.classList.add('mb-bolt');
    // A curved path: up and over, like a thrown spark.
    const midX = (a.x + b.x) / 2 + (Math.random() * 80 - 40);
    const midY = Math.min(a.y, b.y) - 60;
    const anim = el.animate([
      { transform: 'translate(-50%, -50%) scale(.6)', left: `${a.x}px`, top: `${a.y}px`, opacity: 1 },
      { transform: 'translate(-50%, -50%) scale(1.3)', left: `${midX}px`, top: `${midY}px`, opacity: 1, offset: 0.5 },
      { transform: 'translate(-50%, -50%) scale(.5)', left: `${b.x}px`, top: `${b.y}px`, opacity: 0.9 }
    ], { duration: BOLT_MS, easing: 'cubic-bezier(.3,.1,.4,1)', fill: 'forwards' });
    let landed = false;
    const land = () => { if (landed) return; landed = true; el.remove(); finish(); };
    anim.onfinish = land;
    setTimeout(land, BOLT_MS + 200);
  }

  function burst(el, count) {
    if (!el || still() || typeof Element === 'undefined' || !Element.prototype.animate) return;
    const c = centre(el);
    for (let i = 0; i < count; i++) {
      const s = spark(c.x, c.y, pick(COLORS), 6 + Math.random() * 6);
      const angle = Math.random() * Math.PI * 2;
      const dist = 40 + Math.random() * 70;
      const anim = s.animate([
        { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 },
        { transform: `translate(calc(-50% + ${Math.cos(angle) * dist}px), calc(-50% + ${Math.sin(angle) * dist}px)) scale(.2)`, opacity: 0 }
      ], { duration: 420 + Math.random() * 260, easing: 'cubic-bezier(.2,.7,.4,1)', fill: 'forwards' });
      anim.onfinish = () => s.remove();
      setTimeout(() => s.remove(), 900);
    }
  }

  const api = { COLORS, BOLT_MS, fireflies, bolt, burst };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.BoohaMillersburgQuizFX = api;
})(typeof window !== 'undefined' ? window : null);
