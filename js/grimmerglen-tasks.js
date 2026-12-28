/* Small tasks in the place without color, for the memories that have no word search (js/grimmerglen-daydream.js
   starts them, `task` in js/grimmerglen-stories.js names them). Each one ends when all her words are caught.
     tiptoe   Chillicothe is asleep: hold to walk while he snores, let go when it is quiet
     knock    a daydream hides under a desk: the knocking is louder and quicker when Booha is close
     behind   Jamariko is in front of the words and never moves: walk, and they peek out behind her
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
      const desks = DESKS.filter(([x, y]) => x > v.l + 70 && x < v.r - 70 && y > v.t + 190 && y < v.b - 70), rounds = [ps.slice(0, 2), ps.slice(2, 4), ps.slice(4)].filter(r => r.length); let last = null;
      T.say('Knock, knock! Which desk?', 'ノックの おとが おおきい ほうへ いこう。どの つくえかな？'); T.camera(false); walker.to = null;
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
  };
  root.GrimmerglenTasks = Object.freeze(TASKS);
})(typeof window !== 'undefined' ? window : globalThis);
