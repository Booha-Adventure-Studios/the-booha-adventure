/* Small tasks in the place without color, for the memories that have no word search (js/grimmerglen-daydream.js
   starts them, `task` in js/grimmerglen-stories.js names them). Each one ends when all her words are caught.
     tiptoe   Chillicothe is asleep: hold to walk while he snores, let go when it is quiet
     knock    a daydream hides under a desk: the knocking is louder and quicker when Booha is close
     behind   Jamariko is in front of the words and never moves: walk, and they peek out behind her
     moved    the light goes out, only the bears' eyes are seen, and one bear is not as it was: which one?
     steam    everything is behind steam: Booha wipes it away where he goes, and finds the words
   T: ps the words, take(p, x, y, element) catches one, prop(...) a picture standing in the room, view() what is on
   the screen (room units), tick(fn) every frame, each(ms, fn) a clock that stops with the daydream. Nobody can lose. */
(function (root) {
  'use strict';
  const TASKS = {
    async tiptoe(T) {
      const { ps, walker, Sound, wait } = T, v = T.view(), X = f => v.l + (v.r - v.l) * f, Y = f => v.t + (v.b - v.t) * f, tall = (v.b - v.t) * .4, y = Y(.9);
      const he = T.prop('chilliSleep', X(.54), Y(.76), Math.min(tall, (v.r - v.l) * .3), { cls: 'nap' }), zzz = T.sign('Z z z', X(.3), Y(.3)), grace = { starter: 600, case: 460, deep: 340 }[T.level];
      T.say('Shh! Hold to tiptoe. Stop when it is quiet.', 'おさえている あいだ しのびあし。いびきが とまったら とまってね。');
      walker.x = X(.07); walker.y = y; walker.to = null; T.camera(false);
      const spots = ps.map((p, i) => ({ p, x: X(.2 + i * .155), y: y - (i % 2 ? 92 : 30) })); spots.forEach(s => { s.e = T.word(s.p, s.x, s.y); });
      let down = false, snoring = true, since = 0, woke = 0, busy = false, base = walker.x, end; const done = new Promise(r => { end = r; });
      T.press(on => { down = on; });
      const phase = on => { snoring = on; since = performance.now(); zzz.classList.toggle('off', !on); he.classList.toggle('still', !on); };
      const breathe = async () => {                  // he snores a while, snorts, and is quiet
        for (;;) {
          phase(true); for (let n = 0, many = 1 + (Math.random() < .6 ? 1 : 0) + (woke > 2 ? 1 : 0); n < many; n++) { Sound.play('snore', .9); await T.live(wait(2150)); }
          Sound.play('snort', .8); phase(false); await T.live(wait(1300 + Math.random() * 900)); while (busy) await T.live(wait(100));
        }
      };
      breathe().catch(() => {});
      const wake = async () => {
        busy = true; down = false; woke++; T.pose(he, 'chilliWake'); Sound.play('silly', .7); T.say('Oh no! He heard you.', 'あ！ おきちゃった。もういちど。'); const from = walker.x, t0 = performance.now();
        await T.live(new Promise(r => { const back = () => { const k = Math.min(1, (performance.now() - t0) / 700); walker.x = from + (base - from) * k; walker.y = y - Math.sin(k * Math.PI) * 70; if (k < 1) requestAnimationFrame(back); else r(); }; back(); }));
        await T.live(wait(700)); T.pose(he, 'chilliSleep'); T.say('Shh! Hold to tiptoe. Stop when it is quiet.', 'おさえている あいだ しのびあし。いびきが とまったら とまってね。'); busy = false;
      };
      T.tick(dt => {
        if (busy || !down || !spots.length) return;
        if (!snoring && performance.now() - since > grace + woke * 120) { wake().catch(() => {}); return; }
        walker.x += (v.r - v.l) / 520 * dt; walker.y = y + Math.sin(walker.x / 13) * 5;
        if (walker.x >= spots[0].x - 14) { const s = spots.shift(); base = s.x; T.take(s.p, s.x, s.y, s.e); if (!spots.length) end(); }
      });
      await T.live(done); T.tick(null); T.press(null); await T.live(wait(900)); he.remove(); zzz.remove();
    },

    async knock(T) {
      const { ps, walker, Sound, wait } = T, v = T.view(), DESKS = [[333, 583], [500, 726], [214, 726], [369, 821], [476, 330], [1000, 738], [1131, 631], [1345, 619], [1131, 845], [1095, 330]];
      const reachable = DESKS.filter(([, y]) => y > v.t + 70 && y < v.b - 40);
      const visible = reachable.filter(([x, y]) => x > v.l + 70 && x < v.r - 70 && y > v.t + 190 && y < v.b - 70);
      const desks = visible.length >= 2 ? visible : reachable.length >= 2 ? reachable : DESKS.map(([x]) => [x, (v.t + v.b) / 2]), rounds = [ps.slice(0, 2), ps.slice(2, 4), ps.slice(4)].filter(r => r.length); let last = null;
      T.say('Knock, knock! Which desk?', 'ノックの おとが おおきい ほうへ いこう。どの つくえかな？'); T.camera(visible.length < 2); walker.to = null;
      for (const words of rounds) {
        const far = desks.filter(d => d !== last && Math.hypot(d[0] - walker.x, d[1] - walker.y) > 260), [x, y] = last = T.pick(far.length ? far : desks.filter(d => d !== last)), t0 = performance.now();
        const dist = () => Math.hypot(x - walker.x, y - walker.y), near = () => Math.max(0, Math.min(1, 1 - (dist() - 80) / 700)); let next = 0, beat = 0, found; const here = new Promise(r => { found = r; });
        T.tick(dt => {
          const now = performance.now(), n = near(); beat = Math.max(0, beat - dt / 22); T.halo(.25 + n * .75, beat * n);
          if (now > next) { next = now + 1500 - n * 1050; beat = 1; Sound.play('knock', .12 + n * n * .88); if (n > .82 || now - t0 > 15000) T.spark(x, y, 5, .7); }
          if (dist() < 88) { T.tick(null); found(); }
        });
        await T.live(here); T.halo(0, 0); walker.to = null; Sound.play('appear', .6);
        const it = T.prop('goroguiA', x, y + 60, 190, { cls: 'up' }); T.spark(x, y, 40, 1.6); await T.live(wait(500));
        for (const p of words) { T.take(p, x, y - 130, T.word(p, x, y - 130)); await T.live(wait(450)); }
        it.classList.add('gone'); await T.live(wait(500)); it.remove();
      }
    },

    async behind(T) {
      const { ps, walker, wait } = T, v = T.view(), w = v.r - v.l, h = v.b - v.t, mid = v.l + w * .5, tall = Math.min(h * .6, w * .46), wide = tall * .48, y = v.b - h * .1;
      const she = T.prop('jamariko1', mid, v.b - h * .15, tall, { cls: 'front' });
      T.say('Jamariko never moves. Look behind her!', 'ジャマリコは うごかない。ブーハーが あるいて、うしろを のぞいてみよう。'); T.camera(false); walker.x = mid; walker.y = y; walker.to = null; T.floor(y);
      // Each word stands a little to one side of her back, so it comes out on that side only.
      const reach = w * .43, sides = T.shuffle([-1, 1, -1, 1, T.pick([-1, 1])]), deep = T.shuffle([0, .25, .5, .75, 1]), low = v.b - h * .15 - tall * .84, out = ps.map((p, i) => { const off = sides[i] * wide * .45, go = wide * (1.25 + deep[i] * .35) - wide * .45; return { p, off, k: go / (reach * .9), y: low + tall * .74 * (i + .5) / ps.length, e: T.word(p, mid, 0, true) }; });
      let end, t0 = performance.now(), swing = 0; const done = new Promise(r => { end = r; }), at = o => mid + o.off + (walker.x - mid) * o.k;
      const get = o => { if (!out.includes(o)) return; if (Math.abs(at(o) - mid) < wide * .85) { T.Sound.play('tok', .6); return; } out.splice(out.indexOf(o), 1); T.take(o.p, at(o), o.y, o.e); T.pose(she, 'jamariko2'); setTimeout(() => T.pose(she, 'jamariko1'), 900); t0 = performance.now(); if (!out.length) end(); };
      out.forEach(o => { o.e.onclick = ev => { ev.stopPropagation(); get(o); }; });
      T.tick(dt => {
        swing += dt / 60; const late = performance.now() - t0 > 12000; out.forEach((o, i) => { T.move(o.e, at(o), o.y + Math.sin(swing * 3 + i) * 5); if (Math.abs(at(o) - mid) >= wide * 1.02) { o.out = (o.out || 0) + dt; if (o.out > 100) get(o); } else o.out = 0; });
        if (late && !walker.to) { walker.to = [mid + (walker.x > mid ? -1 : 1) * reach, y]; t0 = performance.now() - 6000; }      // Booha goes to look by himself
      });
      await T.live(done); T.tick(null); T.floor(null); await T.live(wait(1000)); she.remove();
    },

    async moved(T) {
      const { ps, walker, wait, Sound } = T, v = T.view(), w = v.r - v.l, h = v.b - v.t, y = v.b - h * .16, tall = Math.min(h * .34, w * .22), rounds = [ps.slice(0, 2), ps.slice(2, 4), ps.slice(4)].filter(r => r.length);
      T.camera(false); T.press(() => {}); walker.to = null; walker.x = v.l + w * .5; walker.y = v.b - h * .06;
      const HUES = T.shuffle([0, 70, 150, 215, 290]), bears = HUES.map((hue, i) => { const e = T.prop('bear', v.l + w * (.14 + i * .18), y - (i % 2 ? h * .07 : 0), tall * (i % 2 ? .88 : 1), { cls: 'bear' }); e.firstChild.style.filter = `hue-rotate(${hue}deg)`; e.insertAdjacentHTML('beforeend', '<i style="left:32%;top:36%"></i><i style="left:68%;top:42%"></i>'); return e; });
      const ask = () => T.say('The light went out! Which bear moved?', 'でんきが きえた！ うごいたのは どの くま？'), soft = { starter: 1, case: .7, deep: .5 }[T.level]; let last = null;
      T.say('Look at the bears. Remember them!', 'くまを よく みて、おぼえてね。'); await T.live(wait(2600));
      for (const words of rounds) {
        const e = last = T.pick(bears.filter(b => b !== last)), i = e.firstChild, how = T.pick([`rotate(${22 * soft}deg)`, `rotate(${-22 * soft}deg)`, 'scaleX(-1)', `translateY(${-24 * soft}%)`, `scale(${1 + .34 * soft})`]);
        const was = e.dataset.t || ''; bears.forEach(b => b.classList.remove('yes')); T.dark(true); Sound.play('step', .5); await T.live(wait(750)); e.style.transition = 'transform .7s'; e.dataset.t = was === how ? 'rotate(9deg)' : how; e.style.transform = 'translate(-50%,-100%) ' + e.dataset.t; Sound.play('tok', .5); await T.live(wait(950)); T.dark(false); ask();
        let wrong = 0, ok; const right = new Promise(r => { ok = r; }), hint = () => { i.animate && i.animate([{ transform: 'none' }, { transform: 'rotate(6deg)' }, { transform: 'rotate(-6deg)' }, { transform: 'none' }], 500); }, late = setInterval(hint, 9000);
        bears.forEach(b => { b.style.pointerEvents = 'auto'; b.onclick = ev => { ev.stopPropagation(); if (b === e) { ok(); return; } wrong++; Sound.play('tok', .7); b.firstChild.animate && b.firstChild.animate([{ transform: 'translateX(-4%)' }, { transform: 'translateX(4%)' }], { duration: 90, iterations: 4, direction: 'alternate' }); if (wrong > 1) hint(); }; });
        try { await T.live(right); } finally { clearInterval(late); } bears.forEach(b => { b.style.pointerEvents = ''; b.onclick = null; }); Sound.play('appear', .6); T.spark(e._x, e._y - tall * .5, 40, 1.5); e.classList.add('yes');
        for (const p of words) { const q = e._y - tall * 1.05; T.take(p, e._x, q, T.word(p, e._x, q)); await T.live(wait(450)); }
        await T.live(wait(900));
      }
      T.press(null); bears.forEach(b => b.classList.add('gone')); await T.live(wait(500)); bears.forEach(b => b.remove());
    },

    async steam(T) {
      const { ps, walker, Sound, wait } = T, v = T.view(), w = v.r - v.l, h = v.b - v.t, back = { starter: 0, case: .0016, deep: .003 }[T.level];
      T.camera(false); walker.to = null; T.say('So much steam! Wipe it away.', 'ゆげで みえない！ ゆびで なぞって、ふいてね。');
      const S = 1 / 4, mist = T.canvas(v, S), c = mist.getContext('2d', { willReadFrequently: true }), cup = T.prop('cup', v.l + w * .5, v.b - h * .02, h * .3, { cls: 'front' });
      const puff = (x, y, r, a) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(255,250,253,${a})`); g.addColorStop(1, 'rgba(255,244,250,0)'); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); };
      const fill = a => { c.fillStyle = `rgba(250,240,247,${a})`; c.fillRect(0, 0, mist.width, mist.height); }; fill(.97); for (let i = 0; i < 46; i++) puff(Math.random() * mist.width, Math.random() * mist.height, 14 + Math.random() * 34, .5);
      const cols = T.shuffle([.13, .32, .5, .69, .87]), spots = ps.map((p, i) => { const x = v.l + w * Math.max(130 / w, Math.min(1 - 130 / w, cols[i])), y = v.t + h * (cols[i] === .5 ? .34 + Math.random() * .12 : .34 + Math.random() * .4); return { p, x, y, e: T.word(p, x, y, true) }; });
      let end, t = 0, sound = 0, since = performance.now(); const done = new Promise(r => { end = r; }), wipe = (x, y, r) => { c.globalCompositeOperation = 'destination-out'; const X = (x - v.l) * S, Y = (y - v.t) * S, g = c.createRadialGradient(X, Y, 0, X, Y, r * S); g.addColorStop(0, 'rgba(0,0,0,.9)'); g.addColorStop(.6, 'rgba(0,0,0,.6)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(X - r * S, Y - r * S, r * 2 * S, r * 2 * S); c.globalCompositeOperation = 'source-over'; };
      const seen = s => { const a = Math.max(0, Math.round((s.x - 46 - v.l) * S)), b = Math.max(0, Math.round((s.y - 16 - v.t) * S)), d = c.getImageData(a, b, Math.round(92 * S), Math.round(32 * S)).data; let sum = 0; for (let i = 3; i < d.length; i += 4) sum += d[i]; return sum / (d.length / 4) < 75; };
      T.drag(true); let px = walker.x, py = walker.y;
      T.tick(dt => {
        t += dt; const far = Math.hypot(walker.x - px, walker.y - py); if (far > 1) { const n = Math.ceil(far / 22); for (let i = 1; i <= n; i++) wipe(px + (walker.x - px) * i / n, py + (walker.y - py) * i / n, 92); if (performance.now() > sound) { sound = performance.now() + 230; Sound.play('wipe', .5); } px = walker.x; py = walker.y; }
        if (back && t % 6 < dt) fill(back * 6); if (t % 9 < dt) puff((w * .5 + (Math.random() - .5) * 70) * S, (h * .7 - Math.random() * 60) * S, 16, .25);
        if (performance.now() - since > 11000 && spots.length) { since = performance.now() - 9500; wipe(spots[0].x + (Math.random() - .5) * 120, spots[0].y + (Math.random() - .5) * 60, 34); T.spark(spots[0].x, spots[0].y, 5, .6); }      // a small hole in the steam shows where
        if (t % 5 < dt) spots.slice().forEach(s => { if (seen(s)) { spots.splice(spots.indexOf(s), 1); since = performance.now(); T.take(s.p, s.x, s.y, s.e); if (!spots.length) end(); } });
      });
      await T.live(done); T.drag(false); T.tick(null); mist.classList.add('gone'); cup.classList.add('gone'); await T.live(wait(700)); mist.remove(); cup.remove();
    },
  };
  root.GrimmerglenTasks = Object.freeze(TASKS);
})(typeof window !== 'undefined' ? window : globalThis);
