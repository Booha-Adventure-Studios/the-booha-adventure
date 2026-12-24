/* ============================================================
   Talk Time House: the show
   js/talk-house-show.js

   Eight seconds nobody can stop. The house rumbles, tears itself out of the
   maze, flexes, spins into a corkscrew, squeezes to nothing and pops. A
   crooked mailbox drops where it stood. Drawn from the house picture on one
   full-screen canvas; every sound is made in code and plays over the maze
   music. No saving and no maze code here (that is js/talk-house-ending.js).

   play({ house, mailbox, spot, mail, calm }) -> { done, stop }
     house, mailbox  loaded images
     spot, mail      { x, y, w }: middle and width on screen, in CSS pixels
                     (mail.tilt: how crooked the mailbox ends up)
     calm            reduced motion: smoke, a fade, the mailbox
     done            a promise: 'done', or 'stopped' after stop()
   Must be called inside a tap, so iPads allow the sound.
   ============================================================ */
(function (root) {
  'use strict';

  const LENGTH = 8, CALM_LENGTH = 2.8;
  const T = { up: 1.1, flex: 2.0, spin: 3.9, squeeze: 5.95, pop: 6.6, drop: 6.78, land: 7.46 };
  const FLEXES = [{ t: 2.1, l: 1, r: 0 }, { t: 2.68, l: 0, r: 1 }, { t: 3.26, l: 1.15, r: 1.15 }];
  const WEIRD = ['#8fffc0', '#c79bff', '#ff9fd0', '#9fc4ff', '#ffcf73'];

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const part = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
  const smooth = k => k * k * (3 - 2 * k);
  const back = k => 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2);
  const mix = (a, b, k) => a + (b - a) * k;

  /* ── Smoke: soft lumpy clouds, made once ────────────────── */
  function puffs() {
    return ['186,170,152', '142,126,162', '98,90,112'].map(rgb => {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const g = c.getContext('2d');
      for (let i = 0; i < 26; i++) {
        const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * 38, r = 10 + Math.random() * 16;
        const x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d;
        const f = g.createRadialGradient(x, y - r * 0.2, 0, x, y, r);
        f.addColorStop(0, `rgba(${rgb},.2)`); f.addColorStop(0.5, `rgba(${rgb},.1)`); f.addColorStop(1, `rgba(${rgb},0)`);
        g.fillStyle = f; g.fillRect(x - r, y - r, r * 2, r * 2);
      }
      return c;
    });
  }

  /* ── The picture ────────────────────────────────────────── */
  function play(options) {
    const { house, mailbox, spot, mail, calm } = options;
    const length = calm ? CALM_LENGTH : LENGTH;
    const canvas = document.createElement('canvas');
    canvas.className = 'th-show';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:9000;touch-action:none;';
    document.body.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(1.5, root.devicePixelRatio || 1);
    let W = 0, H = 0;
    const fitScreen = () => {
      W = canvas.clientWidth; H = canvas.clientHeight;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    };
    fitScreen();
    root.addEventListener('resize', fitScreen);
    // Taps and keys do nothing until it is over.
    const block = e => { e.preventDefault(); e.stopPropagation(); };
    ['pointerdown', 'touchstart', 'touchmove', 'click', 'wheel'].forEach(n => canvas.addEventListener(n, block, { passive: false }));
    root.addEventListener('keydown', block, true);

    const clouds = puffs();
    let smoke = [], bits = [];
    const ratio = house.naturalHeight / house.naturalWidth;
    const small = spot.w, big = () => Math.min(W * 0.5, H * 0.66 / ratio);
    let raf = 0, over = false, t0 = 0, last = 0, popped = false, landed = false, resolve = null;
    const done = new Promise(r => { resolve = r; });
    const sound = calm ? startSound(calmScore, length) : startSound(score, length);

    function puff(x, y, o) {
      if (smoke.length > 150) return;
      smoke.push(Object.assign({ x, y, vx: 0, vy: -20, r: 20, grow: 30, life: 1, fade: 0.8, spin: Math.random() * 6, turn: Math.random() - 0.5, c: clouds[(Math.random() * 3) | 0] }, o));
    }
    function bit(x, y, vx, vy, r, color, g) {
      if (bits.length < 170) bits.push({ x, y, vx, vy, r, color, g: g === undefined ? 500 : g, life: 1 });
    }

    // The house in thin slices, so it can bulge like muscle and twist like a rope.
    function drawHouse(cx, cy, w, h, o) {
      const N = 56, sh = house.naturalHeight / N, dh = h / N;
      ctx.save();
      ctx.translate(cx, cy); ctx.rotate(o.tilt || 0);
      for (let i = 0; i < N; i++) {
        const v = (i + 0.5) / N;
        const arm = Math.exp(-Math.pow((v - 0.52) / 0.17, 2)), waist = -0.24 * Math.exp(-Math.pow((v - 0.86) / 0.1, 2));
        let L = -w / 2 * (1 + (o.l || 0) * (0.42 * arm + waist)), R = w / 2 * (1 + (o.r || 0) * (0.42 * arm + waist));
        if (o.angle !== undefined) {
          const c = Math.cos(o.angle + (o.twist || 0) * (v - 0.5));
          const k = Math.sign(c || 1) * Math.max(0.05, Math.abs(c));
          L *= k; R *= k;
        }
        ctx.save();
        const y = -h / 2 + i * dh;
        ctx.translate((L + R) / 2, y);
        ctx.scale(R < L ? -1 : 1, 1);
        const ww = Math.abs(R - L);
        ctx.drawImage(house, 0, i * sh, house.naturalWidth, sh, -ww / 2, 0, ww, dh + 0.8);
        ctx.restore();
      }
      ctx.restore();
    }
    function glow(x, y, r, color, a) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
      ctx.restore();
    }
    // Window light sweeping round as it spins.
    function beams(x, y, len, angle, a) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      WEIRD.forEach((color, i) => {
        const dir = angle * 0.5 + i * Math.PI * 2 / WEIRD.length, wide = 0.13;
        const g = ctx.createRadialGradient(x, y, 0, x, y, len);
        g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = a; ctx.fillStyle = g;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, len, dir - wide, dir + wide); ctx.closePath(); ctx.fill();
      });
      ctx.restore();
    }
    // near: 0 at its spot, 1 close to the viewer.
    function drawMail(k, lean, near) {
      const ratio2 = mailbox.naturalHeight / mailbox.naturalWidth, n = near || 0, u = 1 - n;
      const w = mix(mail.w, Math.min(W * 0.34, H * 0.46), Math.pow(n, 1.2)), h = w * ratio2;
      // In from above, across the middle of the screen, and away to its spot.
      const curve = (a, b, c) => n * n * a + 2 * n * u * b + u * u * c;
      const x = curve(W * 0.42, W * 0.5, mail.x), y = curve(-h * 0.1, H * 1.25, mail.y + mail.w * ratio2 / 2) + k;
      glow(x, y - h * 0.55, w * 0.75, '#ffb45e', 0.5);
      ctx.save();
      ctx.translate(x, y); ctx.rotate(lean + (mail.tilt || 0));
      ctx.drawImage(mailbox, -w / 2, -h, w, h);
      ctx.restore();
    }

    function drawCalm(t, dt) {
      const go = smooth(part(t, 0.3, 1.7));
      if (t < 1.8 && Math.random() < dt * 26) puff(spot.x + (Math.random() - 0.5) * small, spot.y + (Math.random() - 0.2) * small * 0.7, { r: small * 0.3, grow: small * 0.3, vy: -small * 0.25, fade: 0.75 });
      ctx.globalAlpha = 1 - go; drawHouse(spot.x, spot.y, small, small * ratio, {}); ctx.globalAlpha = 1;
      ctx.globalAlpha = smooth(part(t, 1.5, 2.2)); drawMail(0, 0); ctx.globalAlpha = 1;
    }

    function drawShow(t, dt) {
      const B = big(), home = { x: spot.x, y: spot.y }, mid = { x: W / 2, y: H * 0.5 };
      const rise = part(t, T.up, T.flex), gone = part(t, T.pop, T.pop + 0.9);
      ctx.globalAlpha = 0.62 * smooth(part(t, 0.3, 1.9)) * (1 - gone);
      ctx.fillStyle = '#05030c'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;

      if (t < T.pop) {
        const lift = back(rise);
        let x = mix(home.x, mid.x, lift), y = mix(home.y, mid.y, lift) - Math.sin(rise * Math.PI) * H * 0.08;
        let w = mix(small * (1 + 0.18 * part(t, 0, T.up)), B, lift), h = w * ratio;
        const pose = { tilt: Math.sin(rise * Math.PI * 2) * 0.16 };
        // Rumble: harder and harder until it tears loose.
        const rumble = t < T.up ? Math.pow(t / T.up, 1.4) : 0;
        x += Math.sin(t * 71) * small * 0.07 * rumble; y += Math.cos(t * 83) * small * 0.05 * rumble; pose.tilt += Math.sin(t * 47) * 0.07 * rumble;
        const floor = y + h * 0.46;

        if (t < T.flex) {
          if (Math.random() < dt * (14 + 40 * rumble)) puff(x + (Math.random() - 0.5) * w, floor, { r: w * 0.12, grow: w * 0.3, vx: (Math.random() - 0.5) * w * 0.7, vy: -w * 0.12, fade: 1.2 });
          if (Math.random() < dt * 14) puff(x - w * 0.17, y - h * 0.46, { r: w * 0.05, grow: w * 0.22, vy: -w * 0.7, vx: w * 0.1, fade: 1 });
          if (t > T.up - 0.1 && t < T.up + 0.4) for (let i = 0; i < 4; i++) bit(home.x + (Math.random() - 0.5) * small, home.y + small * 0.45, (Math.random() - 0.5) * 420, -180 - Math.random() * 380, 2 + Math.random() * 5, Math.random() < 0.5 ? '#4a3320' : '#2f4a26', 1100);
        }
        // Flex: left, right, both. It holds the pose and trembles.
        FLEXES.forEach((f, i) => {
          const k = t - f.t, hold = i === 2 ? 0.52 : 0.4;
          if (k < 0 || k > hold) return;
          const a = k < 0.1 ? back(k / 0.1) : 1 - smooth(part(k, hold - 0.12, hold));
          const shiver = 1 + Math.sin(t * 95) * 0.05;
          pose.l = f.l * a * shiver; pose.r = f.r * a * shiver;
          pose.tilt += (f.l - f.r) * -0.09 * a;
          h *= 1 - 0.07 * a; y += w * 0.03 * a;
          glow(x + (f.r - f.l) * w * 0.5, y, w * 0.55, '#ffb45e', 0.35 * a);
          if (k < 0.05) for (let n = 0; n < 5; n++) puff(x + (Math.random() < 0.5 ? -1 : 1) * w * 0.55, y + (Math.random() - 0.5) * h * 0.4, { r: w * 0.08, grow: w * 0.35, vx: (Math.random() - 0.5) * w * 1.6, vy: -w * 0.2, fade: 1.8 });
        });
        // Spin, faster and faster, twisting as it goes.
        if (t > T.spin) {
          const k = part(t, T.spin, T.pop);
          pose.angle = Math.PI * 2 * 11 * Math.pow(k, 2.1);
          pose.twist = 3.6 * smooth(part(t, T.spin + 0.9, T.pop));
          pose.tilt += Math.sin(t * 9) * 0.1 * (1 - k);
          y += Math.sin(t * 7) * H * 0.02;
          beams(x, y, Math.max(W, H) * 0.62, pose.angle, 0.3 * smooth(part(t, T.spin, T.spin + 0.8)));
          glow(x, y, w * 0.95, '#ffb45e', 0.3 + 0.3 * k);
          for (let n = 0; n < 3; n++) if (Math.random() < dt * (18 + 40 * k)) {
            const a = Math.random() * 6.28, d = w * (0.45 + Math.random() * 0.3), v = w * (1 + 2 * k);
            puff(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.5 + h * 0.2, { r: w * 0.09, grow: w * 0.2, vx: -Math.sin(a) * v, vy: Math.cos(a) * v * 0.4 - w * 0.2, fade: 1.3 });
            bit(x + Math.cos(a) * d * 0.7, y + Math.sin(a) * d * 0.5, -Math.sin(a) * v * 1.4, Math.cos(a) * v * 0.6, 1.5 + Math.random() * 3, WEIRD[(Math.random() * 5) | 0], -40);
          }
          const q = part(t, T.squeeze, T.pop);
          if (q > 0) { w *= 1 - 0.95 * q * q; h *= 1 + 0.45 * Math.sin(q * Math.PI * 0.6) - 0.75 * Math.pow(q, 6); }
        }
        drawHouse(x, y, w, h, pose);
      } else {
        if (!popped) {
          popped = true;
          for (let i = 0; i < 40; i++) {
            const a = Math.random() * 6.28, v = B * (0.8 + Math.random() * 2.2);
            puff(mid.x, mid.y, { r: B * (0.07 + Math.random() * 0.1), grow: B * 0.34, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.8, fade: 1.3 + Math.random() * 0.8 });
          }
          for (let i = 0; i < 90; i++) {
            const a = Math.random() * 6.28, v = 160 + Math.random() * 760;
            bit(mid.x, mid.y, Math.cos(a) * v, Math.sin(a) * v - 120, 1.5 + Math.random() * 3.6, WEIRD[i % 5], 420);
          }
        }
        const flash = 1 - part(t, T.pop, T.pop + 0.28);
        if (flash > 0) { ctx.globalAlpha = flash * 0.8; ctx.fillStyle = '#fff1d2'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
        if (t > T.drop) {
          const fall = part(t, T.drop, T.land), after = t - T.land;
          let k = 0, lean = (1 - fall) * 2.4;
          if (after > 0) {
            k = -Math.abs(Math.sin(after * 11)) * mail.w * 0.5 * Math.exp(-after * 7);
            lean = Math.sin(after * 22) * 0.34 * Math.exp(-after * 4.6);
            glow(mail.x, mail.y, mail.w * 3, '#ffcf73', 0.7 * Math.exp(-after * 3));
            if (!landed) { landed = true; for (let i = 0; i < 9; i++) puff(mail.x, mail.y + mail.w * 0.6, { r: mail.w * 0.3, grow: mail.w * 0.9, vx: (Math.random() - 0.5) * mail.w * 5, vy: -mail.w * 0.4, fade: 1.8 }); }
          }
          drawMail(k, lean, 1 - fall);
        }
      }
    }

    function drawBits(dt) {
      smoke.forEach(s => {
        s.life -= dt * s.fade; s.x += s.vx * dt; s.y += s.vy * dt; s.r += s.grow * dt; s.vx *= 1 - 1.6 * dt; s.vy *= 1 - 0.7 * dt; s.spin += s.turn * dt;
        if (s.life <= 0) return;
        ctx.save(); ctx.globalAlpha = Math.min(1, s.life * 1.3); ctx.translate(s.x, s.y); ctx.rotate(s.spin);
        ctx.drawImage(s.c, -s.r * 1.6, -s.r * 1.6, s.r * 3.2, s.r * 3.2); ctx.restore();
      });
      smoke = smoke.filter(s => s.life > 0);
      bits.forEach(b => {
        b.life -= dt * 0.85; b.vy += b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt;
        if (b.life <= 0) return;
        ctx.globalAlpha = Math.min(1, b.life * 1.6); ctx.fillStyle = b.color;
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 6.283); ctx.fill();
        if (b.g < 1000) { ctx.globalAlpha *= 0.25; ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 2.8, 0, 6.283); ctx.fill(); }
      });
      ctx.globalAlpha = 1;
      bits = bits.filter(b => b.life > 0);
    }

    function finish(how) {
      if (over) return;
      over = true;
      cancelAnimationFrame(raf);
      root.removeEventListener('resize', fitScreen);
      root.removeEventListener('keydown', block, true);
      canvas.remove();
      sound.stop(how === 'done' ? 1.5 : 0);
      resolve(how);
    }
    function frame(now) {
      if (over) return;
      if (!t0) { t0 = now; last = now; }
      const t = (now - t0) / 1000, dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      // The whole screen shakes with the big hits.
      if (!calm) {
        const hit = [T.up, ...FLEXES.map(f => f.t), T.pop, T.land].reduce((m, h) => (t >= h ? Math.max(m, Math.exp(-(t - h) * 9)) : m), 0);
        ctx.translate(Math.sin(t * 90) * 9 * hit, Math.cos(t * 77) * 7 * hit);
      }
      if (t >= length) { finish('done'); return; }
      if (calm) drawCalm(t, dt); else drawShow(t, dt);
      drawBits(dt);
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return { done, stop: () => finish('stopped') };
  }

  /* ── The sound ──────────────────────────────────────────── */
  function tone(c, out, o) {
    const osc = c.createOscillator(), g = c.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f, o.t);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, o.t + (o.glide || o.d));
    if (o.wob) {
      const l = c.createOscillator(), lg = c.createGain();
      l.frequency.setValueAtTime(o.wob, o.t); if (o.wob2) l.frequency.linearRampToValueAtTime(o.wob2, o.t + o.d);
      lg.gain.value = o.f * (o.wobBy || 0.04); l.connect(lg); lg.connect(osc.frequency); l.start(o.t); l.stop(o.t + o.d + 0.05);
    }
    g.gain.setValueAtTime(0.0001, o.t); g.gain.linearRampToValueAtTime(o.p, o.t + (o.a || 0.006));
    if (o.hold) g.gain.setValueAtTime(o.p, o.t + o.d * o.hold);
    g.gain.exponentialRampToValueAtTime(0.0001, o.t + o.d);
    let node = osc;
    if (o.bp || o.lp) { const f = c.createBiquadFilter(); f.type = o.bp ? 'bandpass' : 'lowpass'; f.frequency.value = o.bp || o.lp; f.Q.value = o.q || 0.8; osc.connect(f); node = f; }
    node.connect(g); g.connect(out); osc.start(o.t); osc.stop(o.t + o.d + 0.05);
  }
  function air(c, out, o) {
    const n = Math.ceil(c.sampleRate * o.d), b = c.createBuffer(1, n, c.sampleRate), x = b.getChannelData(0);
    for (let i = 0; i < n; i++) x[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = b; f.type = o.kind || 'bandpass'; f.Q.value = o.q || 0.8;
    f.frequency.setValueAtTime(o.f, o.t); f.frequency.exponentialRampToValueAtTime(o.f2 || o.f, o.t + o.d);
    g.gain.setValueAtTime(0.0001, o.t); g.gain.linearRampToValueAtTime(o.p, o.t + (o.a || o.d * 0.6)); g.gain.exponentialRampToValueAtTime(0.0001, o.t + o.d);
    s.connect(f); f.connect(g); g.connect(out); s.start(o.t);
  }

  function score(c, out, t0) {
    const at = t => t0 + t;
    // The ground shakes and the boards complain.
    air(c, out, { t: at(0), d: 2.0, f: 70, f2: 190, kind: 'lowpass', p: 0.9, a: 1.1 });
    [[0.2, 150, 210], [0.52, 230, 160], [0.82, 170, 290]].forEach(([t, f, f2]) => tone(c, out, { t: at(t), f, f2, d: 0.3, type: 'sawtooth', bp: 900, q: 7, p: 0.42 }));
    // Torn loose.
    air(c, out, { t: at(T.up), d: 0.9, f: 300, f2: 2600, p: 0.5, a: 0.05 });
    tone(c, out, { t: at(T.up), f: 130, f2: 38, d: 0.6, p: 0.7 });
    // Three flexes: a drum, a rubber boing, a strain.
    FLEXES.forEach((f, i) => {
      tone(c, out, { t: at(f.t), f: 120 + i * 14, f2: 46, d: 0.34, p: 0.8 });
      tone(c, out, { t: at(f.t), f: 95 + i * 22, f2: 330 + i * 90, glide: 0.12, d: 0.42, type: 'triangle', wob: 26, wobBy: 0.12, p: 0.34 });
      tone(c, out, { t: at(f.t + 0.08), f: 98 * Math.pow(2, i * 4 / 12), d: i === 2 ? 0.46 : 0.32, type: 'sawtooth', bp: 620, q: 2.4, wob: 31, wobBy: 0.05, hold: 0.7, p: 0.4 });
      [0, 4, 7].forEach(n => tone(c, out, { t: at(f.t), f: 261.6 * Math.pow(2, (n + i * 2) / 12), d: 0.3, type: 'sawtooth', lp: 1900, p: 0.09 }));
    });
    // The gramophone waltz, winding up until it cannot be a waltz any more.
    let t = T.spin, step = 0.21, n = 0;
    const tune = [659.3, 784, 698.5, 659.3, 587.3, 523.3, 587.3, 659.3, 784];
    while (t < T.pop - 0.04) {
      const up = Math.pow(2, (t - T.spin) * 5.2 / 12), beat = n % 3;
      if (beat === 0) tone(c, out, { t: at(t), f: (n % 6 ? 98 : 130.8) * up, d: step * 1.3, type: 'triangle', lp: 800, p: 0.42 });
      else [329.6, 392].forEach(f => tone(c, out, { t: at(t), f: f * up, d: step, type: 'triangle', bp: 1100, wob: 7, p: 0.15 }));
      tone(c, out, { t: at(t), f: tune[n % tune.length] * up, d: step * 1.1, type: 'sawtooth', bp: 1700, q: 0.8, wob: 6, wobBy: 0.02, p: 0.17 });
      n += 1; t += step; step = Math.max(0.055, step * 0.945);
    }
    // Spin: a siren that shakes faster and a rising wind.
    tone(c, out, { t: at(T.spin), f: 180, f2: 1500, d: T.pop - T.spin, a: 0.7, hold: 0.95, type: 'triangle', wob: 3, wob2: 24, wobBy: 0.6, p: 0.12 });
    air(c, out, { t: at(T.spin), d: T.pop - T.spin + 0.05, f: 260, f2: 3400, q: 1.4, p: 0.42, a: 2.6 });
    for (let i = 0; i < 26; i++) {
      const k = i / 26;
      tone(c, out, { t: at(4.5 + 2.05 * Math.sqrt(k)), f: [1046.5, 1174.7, 1396.9, 1568, 1864.7][(i * 3) % 5] * (1 + 0.5 * k), d: 0.35, p: 0.06 });
    }
    // Squeezed up a straw... and pop.
    tone(c, out, { t: at(T.squeeze), f: 380, f2: 3000, d: T.pop - T.squeeze, a: 0.1, hold: 0.95, p: 0.16 });
    tone(c, out, { t: at(T.pop), f: 210, f2: 32, d: 0.75, p: 1 });
    air(c, out, { t: at(T.pop), d: 0.22, f: 1400, f2: 300, p: 0.9, a: 0.004 });
    air(c, out, { t: at(T.pop + 0.02), d: 1.0, f: 6500, f2: 2400, kind: 'highpass', p: 0.13, a: 0.01 });
    // The mailbox: a falling whistle, a thud, a squeak, one small bell.
    tone(c, out, { t: at(T.drop - 0.06), f: 1700, f2: 480, d: T.land - T.drop + 0.06, p: 0.1, a: 0.04, hold: 0.8 });
    tone(c, out, { t: at(T.land), f: 170, f2: 58, d: 0.22, p: 0.8 });
    air(c, out, { t: at(T.land), d: 0.08, f: 900, f2: 500, p: 0.6, a: 0.003 });
    [[7.56, 900, 1250], [7.68, 1200, 880]].forEach(([s, f, f2]) => tone(c, out, { t: at(s), f, f2, d: 0.1, type: 'sawtooth', bp: 2000, q: 8, p: 0.22 }));
    [1, 2.76, 5.4].forEach((m, i) => tone(c, out, { t: at(7.78), f: 1318.5 * m, d: 1.5 - i * 0.4, p: 0.2 / (i + 1) }));
  }
  function calmScore(c, out, t0) {
    air(c, out, { t: t0 + 0.2, d: 1.6, f: 300, f2: 900, p: 0.12 });
    [261.6, 329.6, 392].forEach(f => tone(c, out, { t: t0 + 0.3, f, f2: f * 0.94, d: 1.8, a: 0.4, type: 'triangle', p: 0.07 }));
    tone(c, out, { t: t0 + 2.0, f: 1318.5, d: 0.8, p: 0.14 });
  }

  function wire(c) {
    const comp = c.createDynamicsCompressor(), g = c.createGain();
    comp.threshold.value = -16; comp.ratio.value = 5; g.gain.value = 0.62;
    g.connect(comp); comp.connect(c.destination);
    return g;
  }
  function startSound(build, length) {
    const none = { stop() {} };
    try {
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return none;
      const c = new AC(), out = wire(c);
      if (c.state === 'suspended' && c.resume) c.resume().catch(() => {});
      build(c, out, c.currentTime + 0.05);
      return { stop(tail) { setTimeout(() => { c.close().catch(() => {}); }, tail * 1000); } };
    } catch (_) { return none; }
  }
  // The same sound as samples, for checking levels.
  function renderSound(calm) {
    const c = new OfflineAudioContext(1, 44100 * 10, 44100);
    (calm ? calmScore : score)(c, wire(c), 0.05);
    return c.startRendering();
  }

  root.BoohaTalkHouseShow = Object.freeze({ play, renderSound, LENGTH, CALM_LENGTH, T });
})(window);
