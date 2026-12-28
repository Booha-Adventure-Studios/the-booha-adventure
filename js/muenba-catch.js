/* Catching a ghost by listening. Booha has touched her; the lantern goes out, and:
     1. find her again in the dark, by ear. The other ghost screams.
     2. each line: hear it, watch the light, say it and tap the strong words on the beat;
        then it comes again with a word missing, and the right one is caught as it falls.
     3. her question is answered the same way, and the whole song is played.
   Sound: js/muenba-catch-sound.js. Stories: js/muenba-stories.js. Saving, orbs and the
   world: js/muenba.js.

   It is not a guessing game. A wrong word, a wrong answer or tapping at random is a guess.
   After one, she says the whole line again, so the next try is an informed one. Two in a
   row break the song and she slips away. Being late or missing a beat is never a guess.
   Without sound (no network) the words are written instead, and she can still be caught.

     MuenbaCatch.has(ghostId, level)      is there a story for her at this level?
     MuenbaCatch.prepare(ghostId, level)  fetch the voices early
     MuenbaCatch.play({ ghost, level, bg, jerkImg, screamImg, scream })
       leave() is called by the Stop button
                                          -> { how: 'caught' | 'lost' | 'left' | 'broken', accuracy }
     MuenbaCatch.angry(boohaImg)          "No guessing!" before Booha is put out of Muenba
     MuenbaCatch.stop() */
(function (root) {
  'use strict';
  const Sound = root.MuenbaCatchSound, STORIES = root.MuenbaStories, document = root.document;
  if (!Sound || !STORIES || !document || !document.head) return;
  const B = Sound.B, sleep = ms => new Promise(r => setTimeout(r, ms));
  const calm = !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mixv = (a, b, t) => a + (b - a) * t;
  const { addEventListener, removeEventListener } = { addEventListener: root.addEventListener.bind(root), removeEventListener: root.removeEventListener.bind(root) };
  const requestAnimationFrame = root.requestAnimationFrame.bind(root);

  const box = document.createElement('div');
  box.id = 'muenba-catch'; box.hidden = true;
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Catch the ghost by listening');
  const PART = { view: 0, lamps: 0, deep: 0, jerk: 0, tink: 0, dark: 0, sparks: 0, line: 0, rings: 0, light: 0, lanes: 0, ask: 0, pips: 0, scare: 0, back: 0, wait: 0 };
  box.innerHTML = `
    <div class="mc-view" data-p="view"><img class="mc-bg" alt=""><div data-p="lamps"></div><div class="mc-fog mc-b"></div><div class="mc-fog"></div></div>
    <div class="mc-shade"></div><div class="mc-deep" data-p="deep"></div>
    <div class="mc-layer"><div class="mc-ghost mc-jerk" data-p="jerk"><img alt=""></div><div class="mc-ghost mc-tink" data-p="tink"><img alt=""></div></div>
    <canvas class="mc-dark" data-p="dark"></canvas><canvas class="mc-sparks" data-p="sparks"></canvas>
    <div class="mc-hud"><div class="mc-line" data-p="line"></div><div data-p="rings"></div><div class="mc-light" data-p="light"></div><div class="mc-lanes" data-p="lanes"></div><div class="mc-ask" data-p="ask" role="status"><b></b><span lang="ja"></span></div><div class="mc-pips" data-p="pips" aria-hidden="true"></div></div>
    <div class="mc-scare" data-p="scare"><img alt=""></div>
    <button class="mc-back" data-p="back" type="button">Stop<small lang="ja">やめる</small></button>
    <div class="mc-card" data-p="wait"><div><b>Tap to go on</b><span lang="ja">タップして つづける</span></div></div>`;
  box.querySelectorAll('[data-p]').forEach(el => { PART[el.dataset.p] = el; });
  const $ = id => PART[id];
  const GOOD = .2, PERFECT = .09;                // seconds either side of the beat
  const TWO = 2;                                 // guesses in a row
  const view = $('view'), tink = $('tink'), jerk = $('jerk'), line = $('line'), light = $('light'), lanes = $('lanes'), deep = $('deep'), dark = $('dark'), sparks = $('sparks');
  const PIC = [1448, 1086], LAMPS = [[290, 542], [1252, 535], [951, 349], [595, 276], [767, 149]].map(p => [p[0] / 1536, p[1] / 1024]);
  let W = 1, H = 1, run = 0, frame = null, press = null, bias = 0, clockNow = 0, on = false, guesses = 0;
  const stats = { hits: 0, notes: 0 };

  /* ── picture ── */
  function spot(u, v) { const k = Math.max(W / PIC[0], H / PIC[1]); return [W / 2 + (u - .5) * PIC[0] * k, H / 2 + (v - .5) * PIC[1] * k]; }
  $('lamps').innerHTML = LAMPS.map((_, i) => `<div class="mc-lamp"><i style="--k:${i < 2 ? 1 : .42}"></i></div>`).join('');
  const lamps = [...box.querySelectorAll('.mc-lamp')], glows = lamps.map(l => l.firstChild);
  const dc = dark.getContext('2d'), sc = sparks.getContext('2d'); let dots = [];
  function fit() {
    if (!on) return; W = box.clientWidth || root.innerWidth; H = box.clientHeight || root.innerHeight; dark.width = Math.ceil(W / 3); dark.height = Math.ceil(H / 3); const d = Math.min(1.5, root.devicePixelRatio || 1); sparks.width = W * d; sparks.height = H * d; sc.setTransform(d, 0, 0, d, 0, 0);
    lamps.forEach((l, i) => { const [x, y] = spot(...LAMPS[i]); l.style.left = x + 'px'; l.style.top = y + 'px'; });
    if (laid) place();
  }
  const her = { x: .5, y: .33, k: 1, a: 0, tx: .5, ty: .33, tk: 1, ta: 0, hop: 0, lean: 0 };
  function pose(x, y, k, a) { Object.assign(her, { tx: x, ty: y, tk: k, ta: a }); }
  function burst(x, y, n, big) { for (let i = 0; i < n && !calm; i++) { const a = Math.random() * 6.3, v = (.4 + Math.random()) * (big ? 7 : 4); dots.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2, life: 1, r: 1.5 + Math.random() * 3 }); } if (dots.length > 160) dots.splice(0, dots.length - 160); }
  function beatPulse(beat) { const p = ((beat % 1) + 1) % 1; return Math.exp(-p * 4.5); }
  let lastDraw = 0, darkOn = false;
  const lamp = { x: .5, y: .8, tx: .5, ty: .8, r: .2 };
  function draw(now) {
    if (!on) return;
    requestAnimationFrame(draw);
    const dt = Math.min(50, now - lastDraw); lastDraw = now;
    if (frame) frame(now);
    const beat = clockNow / B, pulse = calm ? .3 : beatPulse(beat), ease = 1 - Math.pow(.0025, dt / 1000);
    glows.forEach((g, i) => { g.style.opacity = (.3 + pulse * (i < 2 ? .62 : .3)).toFixed(3); g.style.transform = `scale(${((i < 2 ? 1 : .42) * (.9 + pulse * .26)).toFixed(3)})`; });
    for (const k of ['x', 'y', 'k', 'a']) her[k] = mixv(her[k], her['t' + k], ease);
    her.hop *= Math.pow(.004, dt / 1000);
    const h = tink.offsetHeight, w = tink.offsetWidth, sway = calm ? 0 : Math.sin(beat * Math.PI / 2) * .03, sq = calm ? 0 : pulse * .035 + her.hop * .1;
    tink.style.opacity = her.a.toFixed(3);
    tink.style.transform = `translate(${her.x * W - w / 2}px,${her.y * H - h / 2 - her.hop * H * .05 + Math.sin(now / 900) * H * .008}px) scale(${her.k * (1 + sq)},${her.k * (1 - sq + her.hop * .12)}) rotate(${sway + her.lean}rad)`;
    if (darkOn) {
      const w3 = dark.width, h3 = dark.height, x = lamp.x * w3, y = lamp.y * h3, r = lamp.r * Math.max(w3, h3) * (1 + pulse * .05), g = dc.createRadialGradient(x, y, r * .12, x, y, r);
      g.addColorStop(0, 'rgba(255,190,96,.1)'); g.addColorStop(.35, 'rgba(24,16,8,.3)'); g.addColorStop(.75, 'rgba(3,5,8,.84)'); g.addColorStop(1, 'rgba(2,4,7,.95)');
      dc.clearRect(0, 0, w3, h3); dc.fillStyle = g; dc.fillRect(0, 0, w3, h3);
    }
    if (dots.length || sc.dirty) {
      sc.clearRect(0, 0, W, H); sc.dirty = dots.length > 0; sc.globalCompositeOperation = 'lighter';
      dots = dots.filter(p => (p.life -= dt / 800) > 0);
      dots.forEach(p => { p.x += p.vx * dt / 16; p.y += p.vy * dt / 16; p.vy += .12 * dt / 16; sc.fillStyle = `rgba(255,${190 + p.life * 50 | 0},${110 * p.life + 40 | 0},${p.life})`; sc.beginPath(); sc.arc(p.x, p.y, p.r * (.5 + p.life), 0, 7); sc.fill(); });
    }
  }

  /* ── words on the screen ── */
  let laid = null;
  function ask(en, jp) { $('ask').classList.toggle('on', !!en); if (en) { $('ask').firstChild.textContent = en; $('ask').lastChild.textContent = jp || ''; } }
  function lay(l, o = {}) {           // write one line, find where its strong words stand
    if (!l) { laid = null; line.className = 'mc-line'; $('rings').textContent = ''; light.style.opacity = 0; return null; }
    line.textContent = ''; $('rings').textContent = ''; line.className = 'mc-line' + (l.t.length > 38 ? ' long' : '') + (o.top ? ' top' : '');
    const words = l.t.split(' ').map((raw, i) => { const s = document.createElement('span'); s.className = 'mc-w' + (raw[0] === '*' ? ' strong' : ''); s.textContent = raw.replace('*', ''); if (o.gap === i) { s.classList.add('gap'); } line.append(s, ' '); return s; });
    const strong = words.filter(s => s.classList.contains('strong')), rings = strong.map(() => { const r = document.createElement('div'); r.className = 'mc-ring'; $('rings').append(r); return r; });
    laid = { l, words, strong, rings, at: [] }; place(); requestAnimationFrame(() => { line.classList.add('on'); place(); }); return laid;
  }
  function place() {
    if (!laid) return;
    // One line whenever it fits: shrink the letters, down to 21 px, before letting it break.
    line.style.fontSize = ''; line.style.whiteSpace = 'nowrap'; const size = parseFloat(root.getComputedStyle(line).fontSize), need = laid.words.reduce((n, w) => n + w.offsetWidth + size * .56, 0), fits = size * Math.min(1, line.clientWidth / need);
    line.style.fontSize = Math.max(21, fits) + 'px'; line.style.whiteSpace = fits < 21 ? '' : 'nowrap';
    laid.at = laid.strong.map(s => { let x = s.offsetLeft + line.offsetLeft + s.offsetWidth / 2, y = s.offsetTop + line.offsetTop + s.offsetHeight / 2; return { x, y, w: s.offsetWidth, h: s.offsetHeight * .8 }; });
  }
  line.addEventListener('transitionend', e => { if (e.target === line) place(); });
  // The little light jumps from strong word to strong word and lands on the beat.
  function jump(b, beats, last) {
    const n = beats.length, at = laid.at; if (b < beats[0] - 1.4 || b > beats[n - 1] + .9) { light.style.opacity = 0; return; }
    let x, y, i = 0; while (i < n && beats[i] <= b) i++;
    if (i === 0) { const u = clamp((b - beats[0] + 1.4) / 1.4, 0, 1); x = mixv(at[0].x - W * .22, at[0].x, u); y = at[0].y - at[0].h * .75 - Math.sin(u * Math.PI) * H * .12; }
    else if (i === n) { const u = clamp(b - beats[n - 1], 0, 1); x = at[n - 1].x + u * W * .1; y = at[n - 1].y - at[n - 1].h * .75 - u * H * .1; }
    else { const u = (b - beats[i - 1]) / (beats[i] - beats[i - 1]), p = at[i - 1], q = at[i]; x = mixv(p.x, q.x, u); y = mixv(p.y - p.h * .75, q.y - q.h * .75, u) - Math.sin(u * Math.PI) * Math.min(H * .15, H * .05 + Math.abs(q.x - p.x) * .3); }
    light.style.opacity = i === n ? 1 - clamp(b - beats[n - 1], 0, 1) : 1; light.style.transform = `translate(${x}px,${y}px)`;
  }
  function ringsAt(b, beats, done) {
    laid.rings.forEach((r, j) => { const d = beats[j] - b, p = laid.at[j]; if (d > 1.5 || d < -.12 || (done && done[j])) { r.style.opacity = 0; return; } const k = 1 + Math.max(0, d) * .75, w = (p.w + 22) * k, h = (p.h + 6) * k; r.style.opacity = clamp((1.5 - d) * 1.6, 0, 1); r.style.width = w + 'px'; r.style.height = h + 'px'; r.style.transform = `translate(${p.x - w / 2}px,${p.y - h / 2}px)`; });
  }

  /* ── playing one piece of the song ── */
  let cut = null;
  function halt() { if (cut) cut(); }
  document.addEventListener('visibilitychange', () => { if (document.hidden) halt(); });
  // o: { at, frame(t), tap(t, x, lane), reset() }. Plays it to its end; if a call or another app cuts it off, waits for a tap and starts it again.
  async function perform(take, o) {
    const mine = run; let late, was = null; const said = $('ask'), slow = setTimeout(() => { if (mine === run) { was = [said.classList.contains('on') && said.firstChild.textContent, said.lastChild.textContent]; ask('The band is tuning…', 'ちょっと まってね…'); } }, 700); await Promise.race([take.ready, new Promise((_, no) => { late = setTimeout(() => no(new Error('the song took too long to make')), 25000); })]).finally(() => { clearTimeout(late); clearTimeout(slow); }); if (mine !== run) throw 'over'; if (was) ask(...was);
    for (;;) {
      if (mine !== run) throw 'over';
      if (document.hidden) { await tapToGo(mine); }
      if (o.reset) o.reset();
      const ended = await new Promise(done => {
        const h = Sound.begin(take, o.at || 0), born = performance.now(); let off = null, prev = -9, moved = born, fake = false, over = false;
        const time = now => { if (fake) return (now - born) / 1000 + (o.at || 0); return off === null ? (o.at || 0) - .05 : now / 1000 + off; };
        const finish = r => { if (over) return; over = true; frame = null; press = null; cut = null; h.stop(); done(r); };
        cut = () => finish(false);
        press = (x, y, lane, at) => { if (o.tap) o.tap(time(at) - bias, x, lane); };
        frame = now => {
          const raw = h.raw();
          if (raw >= 0 && raw !== prev) { prev = raw; moved = now; const want = raw - now / 1000; off = off === null || Math.abs(want - off) > .08 ? want : off + (want - off) * .12; }
          else if (!fake && now - moved > 1200) { if (off === null) fake = true; else { finish(false); return; } }       // never started: go on without sound. Stopped halfway: wait.
          const t = time(now); clockNow = t; if (o.frame) o.frame(t); if (t >= take.dur) finish(true);
        };
      });
      if (mine !== run) throw 'over';
      if (ended) return;
      await tapToGo(mine);
    }
  }
  let endWait = null;
  async function tapToGo(mine) { $('wait').classList.add('on'); await new Promise((r, stop) => { $('wait').onclick = r; endWait = () => stop('over'); }); endWait = null; $('wait').classList.remove('on'); if (mine !== run) throw 'over'; await Sound.awake(); }
  const guard = async (p, mine) => { await p; if (mine !== run) throw 'over'; };

  /* ── guessing ── */
  function guessed() { guesses += 1; if (guesses >= TWO) throw 'lost'; }
  const sure = () => { guesses = 0; };

  /* ── 1. find her by ear ── */
  async function hunt(story, mine) {
    let places = [[.17, .66], [.33, .37], [.68, .36], [.84, .68], [.5, .3], [.24, .5], [.76, .5]].map(p => { const [x, y] = spot(...p); return { x: x / W, y: y / H }; }).filter(p => p.x > .08 && p.x < .92 && p.y > .16 && p.y < .85);
    if (places.length < 4) places = [[.22, .64], [.78, .3], [.24, .32], [.78, .66], [.5, .27]].map(([x, y]) => ({ x, y }));      // an upright phone sees only the middle of the picture
    places.sort(() => Math.random() - .5); const a = places[0], far = places.slice(1).sort((p, q) => Math.hypot((q.x - a.x) * W, (q.y - a.y) * H) - Math.hypot((p.x - a.x) * W, (p.y - a.y) * H)), bad = far[0];
    darkOn = true; dark.style.opacity = 1; deep.style.opacity = 0; Object.assign(lamp, { x: .5, y: .86, tx: .5, ty: .86, r: .25 });
    Object.assign(her, { x: a.x, y: a.y, k: .3, a: 0 }); pose(a.x, a.y, .3, 0);
    ask(...story.ask); await guard(Sound.say(story.hunt), mine);
    ask(...story.move);
    const size = () => Math.min(W, H), dist = p => Math.hypot((lamp.x - p.x) * W, (lamp.y - p.y) * H) / size();
    await new Promise((found, stop) => {
      let ring = 0, breath = 1.2, near = 0, close = 0, scared = false, last = performance.now(), n = 0, born = last;
      const move = e => { if (e.target.closest && e.target.closest('button')) return; lamp.tx = clamp(e.clientX / W, 0, 1); lamp.ty = clamp(e.clientY / H, 0, 1); };
      const key = e => { const d = { ArrowLeft: [-.07, 0], ArrowRight: [.07, 0], ArrowUp: [0, -.07], ArrowDown: [0, .07] }[e.key]; if (d) { e.preventDefault(); lamp.tx = clamp(lamp.tx + d[0], 0, 1); lamp.ty = clamp(lamp.ty + d[1], 0, 1); } };
      const off = () => { removeEventListener('pointermove', move); removeEventListener('pointerdown', move); removeEventListener('keydown', key); frame = null; endHunt = null; }; endHunt = () => { off(); stop('over'); };
      addEventListener('pointermove', move); addEventListener('pointerdown', move); addEventListener('keydown', key);
      frame = now => {
        const dt = Math.min(.1, (now - last) / 1000); last = now; if (mine !== run) { off(); stop('over'); return; } if (document.hidden) return;
        clockNow = (now - born) / 1000; const e = 1 - Math.pow(.004, dt); lamp.x = mixv(lamp.x, lamp.tx, e); lamp.y = mixv(lamp.y, lamp.ty, e);
        const d = dist(a), q = dist(bad);
        her.ta = d < .34 ? clamp((.34 - d) * 5, 0, 1) : 0; const jh = jerk.offsetHeight, jw = jerk.offsetWidth; where.bad = bad; where.her = a; jerk.style.opacity = scared ? 0 : clamp((.2 - q) * 5, 0, .8); jerk.style.transform = `translate(${bad.x * W - jw / 2}px,${bad.y * H - jh / 2}px)`;
        if ((ring -= dt) <= 0) { const [note, rest] = story.hear[n++ % story.hear.length]; ring = rest; Sound.play(note, clamp(Math.pow(1.08 - d, 2.4), .04, 1), clamp((a.x - lamp.x) * 2, -.8, .8)); }
        if (!scared && (breath -= dt) <= 0) { breath = 1.9; if (q < .5) Sound.play('breath', clamp((.55 - q) * 2.2, .05, 1), clamp((bad.x - lamp.x) * 2, -.8, .8)); }
        near = d < .16 ? near + dt : 0; close = !scared && q < .13 ? close + dt : 0;
        if (close > 1.5) { scared = true; scream(story); }
        if (near > .65) { off(); found(); }
      };
    });
    jerk.style.opacity = 0; Sound.play('boom', .9); her.a = 1; her.ta = 1; ask('', '');
    burst(a.x * W, a.y * H, 26, true); view.style.transform = 'scale(1.1)'; dark.style.opacity = 0; pose(.5, .395, 1, 1); await guard(sleep(1100), mine); darkOn = false;
    ask(`You found ${who}!`, `${story.jp}を みつけた！`); her.hop = 1; await guard(Sound.say('found'), mine); await guard(sleep(250), mine);
  }
  function scream(story) {
    const s = $('scare'); if (screamer) screamer(); s.classList.add('on'); setTimeout(() => s.classList.remove('on'), 850);
    ask('Not that one!', 'その ゴーストは ちがう！'); setTimeout(() => { if (on && $('ask').firstChild.textContent === 'Not that one!') ask(...story.ask); }, 2200);
  }

  /* ── 2. hear it, see it, tap it ── */
  async function learn(d, l, i, take, mine) {
    const silent = !Sound.heard(`${d.file}-${i + 1}-say`);      // no recording: read it
    for (let go = 0; go < 3; go++) {
      const nb = l.beats.length, T = take.tap; let done, extra, hits, shown;
      const watchWords = l.w.map(w => (take.watch * B - l.lead + w[0]) / B - take.watch), ends = l.w.map(w => (take.watch * B - l.lead + w[1]) / B - take.watch), L = lay(l);
      line.classList.remove('on');
      await perform(take, {
        at: go ? Math.max(0, take.again) : 0,
        reset() { done = Array(nb).fill(0); extra = 0; hits = 0; shown = ''; L.words.forEach(s => s.classList.remove('hit', 'miss', 'said', 'now')); },
        frame(t) {
          const b = t / B, part = !go && b < take.watch - .8 ? 'hear' : b < T - 1 ? 'watch' : 'tap';
          if (part !== shown) {
            shown = part;
            if (part === 'hear') { ask(silent ? 'Read' : 'Listen', silent ? 'よんで' : 'きいて'); deep.style.opacity = 1; line.style.opacity = silent ? 1 : 0; L.words.forEach(s => s.classList.toggle('said', silent)); pose(.5, silent ? .395 : .46, silent ? 1 : 1.14, 1); }
            if (part === 'watch') { ask('Watch the light', 'ひかりを みて'); deep.style.opacity = .35; line.style.opacity = ''; line.classList.add('on'); place(); pose(.5, .395, 1, 1); }
            if (part === 'tap') { ask('Say it and tap!', 'いいながら タップ！'); deep.style.opacity = .1; L.words.forEach(s => { s.classList.remove('now'); s.classList.add('said'); }); }
          }
          if (part === 'hear') { L.rings.forEach(r => { r.style.opacity = 0; }); light.style.opacity = 0; }
          if (part === 'watch') { const q = b - take.watch; L.words.forEach((s, n) => { const on = q >= watchWords[n]; s.classList.toggle('said', on); s.classList.toggle('now', on && q < ends[n]); }); jump(q, l.beats); ringsAt(q, l.beats, { 0: 1, 1: 1, 2: 1, 3: 1, 4: 1, 5: 1 }); }
          if (part === 'tap') { const q = b - T; jump(q, l.beats); ringsAt(q, l.beats, done); l.beats.forEach((x, j) => { if (!done[j] && (q - x) * B - bias > GOOD) { done[j] = -1; L.strong[j].classList.add('miss'); } }); }
        },
        tap(t, x) {
          const q = t - T * B; if (q < -.5) return;
          const j = l.beats.findIndex((bt, n) => !done[n] && Math.abs(q - bt * B) <= GOOD);
          if (j < 0) { extra++; Sound.play('tok', .6); return; }
          done[j] = 1; hits++; const e = q - l.beats[j] * B; if (!extra) bias = clamp(bias + e * .12, -.05, .12);
          Sound.play('b' + take.pitches[j], 1); L.strong[j].classList.add('hit'); her.hop = Math.min(1.2, .5 + (Math.abs(e) < PERFECT ? .5 : .1)); burst(L.at[j].x, L.at[j].y, Math.abs(e) < PERFECT ? 16 : 7);
        },
      });
      if (!go) { stats.notes += nb; stats.hits += Math.max(0, hits - Math.max(0, extra - 1)); }
      const mash = extra > nb;
      if (!mash && hits >= Math.ceil(nb * .6)) { sure(); return; }
      lay(null); her.lean = -.12; if (mash) guessed(); ask(mash ? 'Too many taps' : 'Once more', mash ? 'タップしすぎ！' : 'もう いっかい'); await guard(Sound.say('again'), mine); her.lean = 0;
    }
  }

  /* ── 3. words fall; catch the right one on the beat ── */
  function deal(texts, right) {
    const order = [0, 1, 2].sort(() => Math.random() - .5); lanes.textContent = '';
    const boxes = order.map((_, i) => { const c = document.createElement('div'); c.className = 'mc-catch'; c.style.left = (1.2 + i * 33.3) + '%'; c.innerHTML = `<kbd>${i + 1}</kbd>`; lanes.append(c); return c; });
    const slips = order.map((k, i) => { const s = document.createElement('div'); s.className = 'mc-slip' + (texts[k].length > 11 ? ' long' : ''); s.style.left = (2.2 + i * 33.3) + '%'; s.textContent = texts[k]; s.style.transform = 'translateY(-60vh)'; lanes.append(s); return s; });
    lanes.classList.add('on'); return { boxes, slips, right: order.indexOf(right) };
  }
  // While papers fall she stands beside them, not behind. An upright screen has no beside: she fades.
  function aside() { const left = W * .595 - Math.min(W * .76, H * 1.35) / 2; if (W > H) pose(Math.max(.1, (left - H * .16) / W), .6, 1.05, .95); else pose(.5, .5, .85, .25); }

  async function catchWord(take, texts, o, mine) {
    for (let go = 0; ; go++) {
      const L = o.begin(go), D = deal(texts, 0); let answer, early, said;
      await perform(take, {
        reset() { answer = null; early = 0; said = false; D.boxes.forEach(b => b.classList.remove('good', 'no', 'beat')); D.slips.forEach(s => { s.classList.remove('gone'); s.style.opacity = 0; }); },
        frame(t) {
          const goal = D.boxes[0].offsetTop + (D.boxes[0].offsetHeight - D.slips[0].offsetHeight) / 2, u = (t - take.target) / take.fall + 1;
          D.slips.forEach((s, i) => { if (answer !== null) return; const top = Math.min(goal - s.offsetHeight * 2, line.offsetTop + line.offsetHeight + H * .015), y = u <= 1 ? mixv(top, goal, Math.max(0, u)) : goal + (u - 1) * H * 1.2; s.style.transform = `translateY(${y}px) rotate(${((i - 1) * 1.4 + (calm ? 0 : Math.sin(t * 1.7 + i * 2) * 1.6)).toFixed(2)}deg)`; s.style.opacity = u < 1 ? clamp((u + .06) * 9, 0, 1) : clamp(1.25 - (u - 1) * 6, 0, 1); });
          D.boxes.forEach(b => b.classList.toggle('beat', answer === null && Math.abs(t - take.target) < .16));
          if (o.frame) o.frame(t, L);
          if (answer === null && t - bias > take.target + .34) { answer = -1; D.slips.forEach(s => s.classList.add('gone')); }
        },
        tap(t, x, lane) {
          if (answer !== null) return;
          const r = lanes.getBoundingClientRect(), k = lane >= 0 ? lane : clamp(Math.floor((x - r.left) / r.width * 3), 0, 2);
          if (t < take.target - .34) { early++; Sound.play('tok', .6); if (early > 5) { answer = -2; D.slips.forEach(s => s.classList.add('gone')); } return; }
          answer = k; D.slips.forEach((s, i) => { if (i !== k) s.classList.add('gone'); });
          if (k === D.right) { D.boxes[k].classList.add('good'); const b = D.boxes[k].getBoundingClientRect(); burst(b.left + b.width / 2, b.top + b.height / 2, 30, true); her.hop = 1.2; o.caught(L); Sound.play('right', .8); }
          else { D.boxes[k].classList.add('no'); Sound.play('bad', .8); her.lean = .14; }
        },
      });
      lanes.classList.remove('on'); if (answer === D.right) { sure(); return; }
      if (answer !== -1) guessed();
      her.lean = -.1;
      if (answer === -2) { ask('Too many taps', 'タップしすぎ！'); await guard(Sound.say('again'), mine); }
      else if (answer === -1) { ask('Too late!', 'おそい！'); await guard(sleep(700), mine); }
      else {                              // the whole line once more: now it can be known, not guessed
        ask('Not that word', 'ちがう ことばだよ'); await guard(Sound.say('wrong'), mine); her.lean = 0;
        ask('Listen again. Do not guess.', 'よく きいて。あてずっぽうは だめ'); lay(null); deep.style.opacity = 1; pose(.5, .46, 1.14, 1); o.again(); await guard(Sound.say(o.clip), mine); await guard(sleep(350), mine);
      }
      her.lean = 0;
    }
  }
  function fillGap(d, l, i, take, mine) {
    Sound.word(d, l, i);
    const clip = `${d.file}-${i + 1}-say`;
    return catchWord(take, l.gap.slice(1), {
      begin() { ask('Catch the missing word', 'たりない ことばを つかまえて'); deep.style.opacity = .3; aside(); const L = lay(l, { top: true, gap: l.gap[0] }); L.words.forEach(s => s.classList.add('said')); return L; },
      frame(t, L) { const c = t - take.start * B + l.lead; L.words.forEach((s, n) => { if (n !== l.gap[0]) s.classList.toggle('now', c >= l.w[n][0] && c < l.w[n][1]); }); },
      caught(L) { Sound.play('word', 1.6); const g = L.words[l.gap[0]]; g.classList.remove('gap'); g.classList.add('hit'); },
      clip, again() { if (!Sound.heard(clip)) lay(l).words.forEach(s => s.classList.add('said')); },
    }, mine);
  }
  function question(d, take, mine) {
    const clip = `${d.file}-${d.key + 1}-say`;
    return catchWord(take, d.a, {
      begin() { deep.style.opacity = .6; aside(); ask('One question', 'しつもん'); const L = lay({ t: d.q }, { top: true }); L.words.forEach(s => s.classList.add('said')); return L; },
      caught() { lay(null); },
      clip, again() { if (!Sound.heard(clip)) lay(d.lines[d.key]).words.forEach(s => s.classList.add('said')); },
    }, mine);
  }

  /* ── 4. the whole song ── */
  // It cannot be lost, but someone has to play: with almost no taps it comes again.
  const ENOUGH = [.3, .2, .1];
  async function song(d, take, mine) {
    let done, now, L; stats.notes += take.notes.length; let hits = 0, extra = 0;
    for (let go = 0; ; go++) {
    await perform(take, {
      reset() { done = take.notes.map(() => 0); now = -1; hits = extra = 0; ask('The whole song!', 'ぜんぶ つなげて！'); deep.style.opacity = 0; pose(.5, .395, 1, 1); },
      frame(t) {
        const b = t / B, i = b < 11.2 ? 0 : b < 19.2 ? 1 : 2;
        if (b > take.final - .4 + (take.notes[take.notes.length - 1].beat >= take.final ? 1 : 0)) { if (L) { lay(null); L = null; ask('', ''); } if (!calm && Math.random() < .4) burst(W * (.2 + Math.random() * .6), H * (.2 + Math.random() * .4), 4, true); her.hop = Math.max(her.hop, beatPulse(b)); return; }
        if (i !== now) { now = i; L = lay(d.lines[i]); L.words.forEach(s => s.classList.add('said')); if (i) ask('', ''); }
        const q = b - take.starts[i], l = d.lines[i], first = take.notes.findIndex(n => n.line === i), part = done.slice(first, first + l.beats.length); jump(q, l.beats); ringsAt(q, l.beats, part);
        take.notes.forEach((n, k) => { if (!done[k] && (b - n.beat) * B - bias > GOOD) { done[k] = -1; if (n.line === i) L.strong[n.j].classList.add('miss'); } });
        const c = q * B + l.lead; L.words.forEach((s, n) => s.classList.toggle('now', c >= l.w[n][0] && c < l.w[n][1]));
        her.lean = calm ? 0 : Math.sin(b * Math.PI) * .07;
      },
      tap(t) {
        const k = take.notes.findIndex((n, j) => !done[j] && Math.abs(t - n.beat * B) <= GOOD); if (k < 0) { if (t > 2 * B && t < (take.final - 1) * B) { extra++; Sound.play('tok', .4); } return; }
        const n = take.notes[k], e = t - n.beat * B; done[k] = 1; hits++; if (!extra) bias = clamp(bias + e * .1, -.05, .12); Sound.play('b' + n.m, 1); her.hop = 1;
        if (L && n.line === now) { L.strong[n.j].classList.add('hit'); burst(L.at[n.j].x, L.at[n.j].y, 14, Math.abs(e) < PERFECT); }
      },
    });
    her.lean = 0;
    const score = Math.max(0, hits - Math.floor(extra / 2));
    if (score >= Math.max(1, take.notes.length * ENOUGH[Math.min(go, 2)])) { stats.hits += score; return; }
    lay(null); ask('Tap with the song! Once more.', 'うたに あわせて タップ！ もういちど！'); await guard(sleep(2600), mine);
    }
  }

  /* ── the evening from start to end ── */
  const where = { bad: null, her: null };
  let endHunt = null;
  // The pieces of music in the making or ready for this song. They are big: none may stay behind.
  let takes = [];
  function dropTakes() { takes.forEach(t => t.drop()); takes = []; }
  let who = '', screamer = null, opener = null, leave = null;
  function show(yes) {
    if (yes === on) return;
    on = yes; box.hidden = !yes; document.documentElement.classList.toggle('muenba-catching', yes);
    if (yes) { if (!box.isConnected) document.body.appendChild(box); opener = document.activeElement; fit(); lastDraw = performance.now(); requestAnimationFrame(draw); }
    else if (opener && opener.focus && document.contains(opener)) { try { opener.focus({ preventScroll: true }); } catch (_) {} opener = null; }
  }
  function tidy() {
    dropTakes(); if (endWait) { endWait(); endWait = null; } if (endHunt) endHunt(); halt(); where.bad = where.her = null; Sound.hush(); frame = null; press = null; lay(null); ask('', ''); lanes.classList.remove('on'); $('wait').classList.remove('on'); $('scare').classList.remove('on'); $('pips').innerHTML = '';
    darkOn = false; dark.style.opacity = 0; deep.style.opacity = 0; jerk.style.opacity = 0; her.lean = 0; her.a = 0; pose(.5, .33, 1, 0); view.style.transform = ''; dots = [];
  }
  function stop() { if (!on) return; run++; tidy(); show(false); }

  const has = (id, level) => !!(STORIES[id] && STORIES[id][level] && STORIES[id][level].lines);
  function prepare(id, level) { if (has(id, level)) Sound.load(STORIES[id], STORIES[id][level]).catch(() => {}); }

  async function play(o) {
    if (!has(o.ghost.id, o.level)) return { how: 'broken' };
    const mine = ++run, story = STORIES[o.ghost.id], d = story[o.level]; tidy();
    Object.assign(stats, { hits: 0, notes: 0 }); guesses = 0; who = o.ghost.name; screamer = o.scream || null; leave = o.leave || stop;
    if (root.MuenbaRhythm) bias = Math.max(bias, Math.min(.12, root.MuenbaRhythm.delay() / 1000));      // what the rhythm rounds learned about this speaker
    const pic = (el, src) => { el.src = src || ''; };
    pic(view.querySelector('.mc-bg'), o.bg); pic(tink.firstChild, o.ghost.img); tink.firstChild.alt = who; pic(jerk.firstChild, o.jerkImg); pic($('scare').firstChild, o.screamImg);
    show(true); darkOn = true; dark.style.opacity = 1; Object.assign(lamp, { x: .5, y: .86, tx: .5, ty: .86, r: .16 });
    let how = 'left';
    try {
      ask('The lantern is going out…', 'ランタンが きえそう…');
      const waking = Sound.awake(), loading = Sound.load(story, d);
      await Promise.all([waking, Promise.race([loading, sleep(8000)]), sleep(900)]); if (mine !== run) throw 'over';
      $('pips').innerHTML = '<i></i>'.repeat(5);
      const pip = n => $('pips').children[n].classList.add('on'), make = t => { if (mine === run) takes.push(t); else t.drop(); return t; };
      let next = make(Sound.lineTake(d, d.lines[0], 0)); await hunt(story, mine);
      for (let i = 0; i < 3; i++) {
        const a = next, gap = a.ready.then(() => { if (mine !== run) throw 'over'; return make(Sound.gapTake(d, d.lines[i], i)); });
        gap.catch(() => {});
        await learn(d, d.lines[i], i, a, mine); lay(null); a.drop(); const g = await gap; if (mine !== run) throw 'over';
        next = make(i < 2 ? Sound.lineTake(d, d.lines[i + 1], i + 1) : Sound.questionTake(d));
        await fillGap(d, d.lines[i], i, g, mine); g.drop(); pip(i); await guard(sleep(250), mine); lay(null);
      }
      const whole = make(Sound.songTake(d)); await question(d, next, mine); pip(3); next.drop();
      deep.style.opacity = .2; pose(.5, .395, 1, 1); ask('', ''); const R = lay({ t: d.r }); R.words.forEach(s => s.classList.add('said', 'hit')); her.hop = 1; await guard(Sound.say(`${d.file}-reveal`), mine); await guard(sleep(500), mine); lay(null);
      await song(d, whole, mine); pip(4); ask(...story.end); await guard(Sound.say('thanks'), mine);
      burst(her.x * W, her.y * H, 50, true); Sound.play('right', .8); pose(.5, -.1, .5, 0); await guard(sleep(900), mine);
      how = 'caught';
    } catch (e) {
      if (e === 'lost' && mine === run) {
        how = 'lost';
        try {
          lanes.classList.remove('on'); lay(null); Sound.hush(); Sound.play('bad', .9); her.lean = .2; deep.style.opacity = .2; darkOn = true; Object.assign(lamp, { x: .5, y: .4, tx: .5, ty: .4, r: .4 }); dark.style.opacity = 1;
          ask('The song is broken', 'うたが こわれちゃった'); await guard(sleep(1300), mine);
          pose(her.x < .5 ? 1.2 : -.2, .2, .5, 0); lamp.r = .16; ask(`${who} slipped away. No guessing!`, `${story.jp}は にげちゃった。よく きいてね！`); Sound.play('drip', 1); await guard(sleep(2600), mine);
        } catch (_) { how = 'left'; }
      } else if (e !== 'over' && e !== 'lost') { console.error('[Muenba] The song stopped:', e); how = 'broken'; }
    } finally { if (mine === run) dropTakes(); }
    if (mine !== run) return { how: 'left' };
    const accuracy = Math.round(100 * clamp(stats.hits / Math.max(1, stats.notes), 0, 1));
    stop();
    return { how, accuracy };
  }

  /* Guessed the song away twice: out. */
  async function angry(img) {
    const mine = ++run; tidy(); show(true);
    const s = $('scare'), pic = s.firstChild, was = pic.src;
    pic.src = img || ''; s.classList.add('on', 'mc-out'); s.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 400 400" aria-hidden="true"><path d="M126 97 178 124M244 97 192 124" stroke="#2a1405" stroke-width="13" stroke-linecap="round"/></svg><p><b>Booha is angry!</b><span lang="ja">ブーハーが おこった！</span><b>No guessing in Muenba.</b><span lang="ja">あてずっぽうは だめ。また きてね。</span></p>');
    Sound.play('boom', 1); await sleep(3600);
    s.classList.remove('on', 'mc-out'); s.querySelectorAll('svg,p').forEach(x => x.remove()); pic.src = was; if (mine === run) stop();
  }

  const at = e => (root.MuenbaRhythm ? root.MuenbaRhythm.tapTime(e) : performance.now());
  box.addEventListener('pointerdown', e => { if (e.target.closest('button,.mc-card')) return; e.preventDefault(); if (press) press(e.clientX, e.clientY, -1, at(e)); });
  addEventListener('keydown', e => { if (!on || e.repeat || !press || e.target.closest('button')) return; const k = '123'.indexOf(e.key), a = 'asd'.indexOf(e.key.toLowerCase()); if (e.key === ' ' || e.key === 'Enter' || k >= 0 || a >= 0) { e.preventDefault(); press(W / 2, 0, k >= 0 ? k : a >= 0 ? a : 1, at(e)); } });
  $('back').addEventListener('click', () => { if (leave) leave(); });
  addEventListener('resize', fit); if (document.fonts) document.fonts.ready.then(place);

  const style = document.createElement('style');
  style.id = 'muenba-catch-style';
  style.textContent = `
@font-face{font-family:'Muenba Title';font-weight:900;font-display:swap;src:url('assets/fonts/cinzel-900.woff2') format('woff2')}
#muenba-catch{--gold:#ffd27a;--ink:#17130f;--u:min(1vw,1.45vh);--read:Andika,Futura,'Century Gothic','Hiragino Maru Gothic ProN','Hiragino Kaku Gothic ProN','Noto Sans JP',sans-serif;position:fixed;top:0;right:0;bottom:0;left:0;z-index:220;overflow:hidden;background:#030506;color:#f4ecd8;font:17px/1.4 var(--read);touch-action:none;overscroll-behavior:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}
#muenba-catch[hidden]{display:none}#muenba-catch *{box-sizing:border-box}
.mc-view,.mc-shade,.mc-deep,.mc-layer,.mc-dark,.mc-sparks,.mc-hud,.mc-scare,.mc-card{position:absolute;top:0;right:0;bottom:0;left:0}
.mc-view{transform-origin:50% 45%;transition:transform 1.6s cubic-bezier(.3,0,.2,1)}
.mc-bg{position:absolute;top:0;left:0;width:100%;height:100%;object-fit:cover;filter:brightness(.8) saturate(.8)}
.mc-lamp{position:absolute;width:0;height:0}.mc-lamp i{position:absolute;left:-15vmin;top:-15vmin;width:30vmin;height:30vmin;border-radius:50%;background:radial-gradient(circle,rgba(255,196,96,.95) 0,rgba(255,158,60,.42) 16%,rgba(255,130,40,.14) 42%,transparent 68%);will-change:transform,opacity;opacity:.5}
.mc-fog{position:absolute;left:-30%;width:160%;height:46%;bottom:-6%;background:radial-gradient(ellipse 34% 50% at 22% 60%,rgba(170,196,190,.2),transparent 70%),radial-gradient(ellipse 40% 44% at 62% 70%,rgba(150,180,180,.17),transparent 70%),radial-gradient(ellipse 30% 40% at 90% 50%,rgba(160,190,190,.13),transparent 70%);animation:mcDrift 26s ease-in-out infinite alternate}
.mc-fog.mc-b{bottom:18%;height:34%;opacity:.7;animation-duration:38s;animation-direction:alternate-reverse}
@keyframes mcDrift{from{transform:translateX(-9%)}to{transform:translateX(9%)}}
.mc-dark,.mc-sparks{width:100%;height:100%;pointer-events:none}.mc-dark{opacity:0;transition:opacity 1s}
.mc-shade{background:radial-gradient(ellipse 60% 62% at 50% 44%,transparent 30%,rgba(2,4,6,.72) 78%,rgba(2,4,6,.93));pointer-events:none}
.mc-deep{background:rgba(2,4,7,.72);opacity:0;transition:opacity .7s;pointer-events:none}
.mc-layer,.mc-hud{pointer-events:none}
.mc-ghost{position:absolute;left:0;top:0;opacity:0;will-change:transform,opacity}.mc-ghost img{position:relative;display:block;height:100%;width:auto;filter:drop-shadow(0 0 3vmin rgba(190,225,230,.55))}
.mc-tink{height:43vh}.mc-tink::before{content:'';position:absolute;top:-30%;right:-30%;bottom:-30%;left:-30%;background:radial-gradient(circle,rgba(190,228,232,.34),transparent 62%)}.mc-jerk{height:20vh}
.mc-scare{display:none;place-items:center;overflow:hidden;background:#1a0204;z-index:30}.mc-scare.on{display:grid}.mc-scare.on img{height:135vh;filter:contrast(1.1);animation:mcShake .09s linear infinite}
.mc-scare.mc-out{align-content:center;gap:2vh;background:radial-gradient(circle at 50% 38%,#5d1010,#170203 72%)}.mc-scare.mc-out img,.mc-scare.mc-out svg{grid-row:1;grid-column:1;width:42vh;height:42vh;animation:mcShake .16s linear 9}.mc-scare.mc-out img{filter:hue-rotate(-22deg) saturate(1.3)}.mc-scare.mc-out svg{position:relative;z-index:1}
.mc-scare p{margin:0;padding:0 5vw;text-align:center}.mc-scare p b{display:block;font:900 clamp(24px,calc(var(--u)*4.6),58px)/1.15 'Muenba Title',Georgia,serif;color:var(--gold)}.mc-scare p b+span{display:block;margin-bottom:.7em;font-size:clamp(16px,calc(var(--u)*2),25px)}
@keyframes mcShake{0%{transform:translate(1.4vmin,-1vmin)}50%{transform:translate(-1.4vmin,1vmin)}100%{transform:translate(.8vmin,1.2vmin)}}
.mc-ask{position:absolute;left:8vw;right:8vw;top:calc(env(safe-area-inset-top,0px) + 2.6vh);text-align:center;opacity:0;transition:opacity .35s;text-shadow:0 2px 10px #000,0 0 22px #000}.mc-ask.on{opacity:1}
.mc-ask b{display:block;font:900 clamp(20px,calc(var(--u)*3.6),46px)/1.15 'Muenba Title',Georgia,serif;color:var(--gold);letter-spacing:.02em}.mc-ask span{font-size:clamp(14px,calc(var(--u)*1.7),21px)}
.mc-line{position:absolute;left:4vw;right:4vw;top:65vh;text-align:center;font-weight:700;font-size:clamp(24px,calc(var(--u)*5),62px);line-height:1.75;opacity:0;transition:opacity .3s,top .5s;text-shadow:0 3px 12px #000,0 0 30px #000}
.mc-line.on{opacity:1}.mc-line.top{top:14.5vh;line-height:1.45}.mc-line.long{font-size:clamp(21px,calc(var(--u)*4),50px)}
.mc-w{display:inline-block;margin:0 .14em;color:#b9c4c0;transition:color .15s,transform .15s,opacity .25s;opacity:.3}
.mc-w.said{opacity:1}.mc-w.strong.said{color:#fff}.mc-w.now{color:#fff;opacity:1}.mc-w.strong{font-size:1.12em}
.mc-w.strong.now{color:var(--gold);transform:scale(1.14)}
.mc-w.hit,.mc-w.strong.said.hit{color:var(--gold);opacity:1;text-shadow:0 0 22px rgba(255,190,80,.9),0 3px 10px #000}.mc-w.miss,.mc-w.strong.said.miss{color:#6d8390;opacity:.8}
.mc-w.gap,.mc-w.gap.strong.said,.mc-w.gap.strong.now{color:transparent;transform:none;border-bottom:.09em solid var(--gold);min-width:2.6em;opacity:1;text-shadow:none}
.mc-ring{position:absolute;left:0;top:0;border:max(3px,.5vmin) solid var(--gold);border-radius:999px;opacity:0;box-shadow:0 0 14px rgba(255,190,90,.6),inset 0 0 14px rgba(255,190,90,.3)}
.mc-light{position:absolute;left:0;top:0;width:0;height:0;opacity:0}.mc-light::before{content:'';position:absolute;left:-5vmin;top:-5vmin;width:10vmin;height:10vmin;background:radial-gradient(circle,#fffbe8 0,#ffe39a 12%,rgba(255,196,92,.6) 26%,rgba(255,170,60,.18) 50%,transparent 70%)}
.mc-lanes{position:absolute;left:50%;bottom:0;top:0;width:min(96vw,150vh);transform:translateX(-50%);display:none}.mc-lanes.on{display:block}
.mc-catch{position:absolute;bottom:calc(env(safe-area-inset-bottom,0px) + 4.5vh);width:31%;height:15vh;border-radius:2vmin;border:max(2px,.4vmin) solid rgba(255,210,122,.6);background:rgba(255,196,96,.08);box-shadow:0 0 24px rgba(255,180,80,.14);display:grid;place-items:end center;padding-bottom:.6vh}
.mc-catch kbd{font:600 14px var(--read);opacity:.5}.mc-catch.beat{background:rgba(255,196,96,.24)}.mc-catch.good{background:rgba(255,205,110,.65)}.mc-catch.no{background:rgba(170,40,40,.5);border-color:#d66}
.mc-slip{position:absolute;width:29%;left:0;top:0;height:13vh;display:grid;place-items:center;text-align:center;background:linear-gradient(175deg,#f6eedb,#ddd0b0);color:var(--ink);font-weight:700;font-size:clamp(20px,calc(var(--u)*3.7),46px);line-height:1.12;padding:0 .5em;box-shadow:0 1.2vmin 3vmin rgba(0,0,0,.7),0 0 34px rgba(255,214,140,.25);clip-path:polygon(0 3%,3% 0,30% 2%,62% 0,97% 2%,100% 6%,99% 50%,100% 96%,96% 100%,60% 98%,28% 100%,2% 98%,1% 52%);will-change:transform}
.mc-slip.long{font-size:clamp(16px,calc(var(--u)*2.6),32px)}.mc-slip.gone{opacity:0!important;transition:opacity .3s}
.mc-pips{position:absolute;right:calc(env(safe-area-inset-right,0px) + 16px);top:calc(env(safe-area-inset-top,0px) + 14px);display:flex}.mc-pips i{width:16px;height:16px;margin-left:8px;border-radius:50%;border:2px solid rgba(255,210,122,.6)}.mc-pips i.on{background:var(--gold);box-shadow:0 0 14px var(--gold)}
.mc-back{position:absolute;left:calc(env(safe-area-inset-left,0px) + 12px);top:calc(env(safe-area-inset-top,0px) + 10px);z-index:12;min-height:44px;padding:3px 16px;border:1px solid rgba(255,226,170,.4);border-radius:22px;background:rgba(6,9,11,.6);color:inherit;font:700 15px/1.15 var(--read);cursor:pointer;touch-action:manipulation}.mc-back small{display:block;font-weight:400;font-size:11px}
.mc-back:focus-visible{outline:3px solid var(--gold);outline-offset:3px}
.mc-card{z-index:20;display:none;place-items:center;text-align:center;padding:3vh 5vw;background:rgba(2,4,6,.8);cursor:pointer}.mc-card.on{display:grid}.mc-card b{display:block;font:900 clamp(34px,calc(var(--u)*7),90px)/1.1 'Muenba Title',Georgia,serif;color:#fdf3dc}
@media(orientation:landscape){.mc-lanes{left:59.5%;width:min(76vw,135vh)}}
@media(max-height:460px){.mc-tink{height:44vh}.mc-line{top:64vh}.mc-ask{top:calc(env(safe-area-inset-top,0px) + 1vh)}}
@media(orientation:portrait) and (max-width:600px){.mc-ask{left:4vw;right:4vw;top:calc(env(safe-area-inset-top,0px) + 62px)}.mc-line.top{top:calc(env(safe-area-inset-top,0px) + 142px)}.mc-slip{font-size:18px;padding:0 .1em}.mc-slip.long{font-size:15px;padding:0 .3em}}
@media(prefers-reduced-motion:reduce){.mc-fog,.mc-scare.on img,.mc-scare.mc-out svg{animation:none}.mc-view{transition:none}}`;
  document.head.appendChild(style);

  root.MuenbaCatch = Object.freeze({ has, prepare, play, stop, angry, state: () => ({ on, guesses, time: clockNow, bias, her, lamp, where }) });
})(typeof window !== 'undefined' ? window : globalThis);
