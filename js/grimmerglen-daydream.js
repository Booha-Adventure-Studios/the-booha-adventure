/* A daydream of Marietta's, played over the garden: she remembers a place out loud and loses words, Booha
   walks to the one place without color, the player brings the words back, and each word appears.
   Her lines: js/grimmerglen-stories.js. What each word does: js/grimmerglen-acts.js. Small tasks: js/grimmerglen-tasks.js. Sound: js/grimmerglen-sound.js. Look: theme/grimmerglen-daydream.css.
     GrimmerglenDaydream.has(type)
       .play({ type, tier: 'start'|'case'|'deep', from: steps already done (0 to 2), tune() -> the garden's music now, rooms, booha, dance,
               onStep() when a step is done, kept() -> are all three saved?, count() -> [daydreams back, all of them], finale: only the last dance,
               canMake() -> is the Daydream maker open?, maker: { room, saved, keep } plays only the maker (js/grimmerglen-maker.js), welcome: only her welcome }) -> 'done' | 'left' | 'make' (now open the maker) | 'failed' (the pictures did not come)
   Starter taps the lost words and types two short ones it can see; Case types them; Deep types them and hears no words first.
   Without her voice (offline) every line stands on the screen long enough to read.
   No button can cut her off: while she speaks, and during the dance, the buttons wait. */
(function (root) {
  'use strict';
  const STORIES = root.GrimmerglenStories, HOME = 'assets/img/grimmerglen/', GARDEN = 9;      // rooms 01 to 09 are the walk
  const wait = ms => new Promise(r => setTimeout(r, ms)), pickOne = a => a[Math.floor(Math.random() * a.length)];
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const has = type => !!(STORIES && STORIES.MEMORIES[type] && root.GrimmerglenActs && root.GrimmerglenActs[type] && root.GrimmerglenTasks && root.GrimmerglenSound && root.BoohaKeys);
  /* What she tells after a daydream, once: before and now are how many are back. A practice, or a step that was not saved, changes nothing, so she says nothing. */
  const news = (before, now, all, canMake) => (now <= before ? '' : now >= all ? 'finale' : now === 4 ? 'half' : now === 2 && canMake ? 'make-open' : '');
  let met = false, open = null; const NONE = { transform: 'none' };

  /* Pictures. The ones listed under TRIM have wide empty edges: cut once, in memory. */
  const M_ = name => `${HOME}marietta/marietta_${name}.webp`, THING = name => `${HOME}collectibles/${name}.webp`, svg = (w, h, body) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`);
  const FILES = { m1: M_('idle'), m3: M_('laugh'), m5: M_('lost'), mtalk: M_('talk'), mblink: M_('blink'), mwa: M_('walk_a'), mwb: M_('walk_b'), mda: M_('dance_a'), mdb: M_('dance_b'), mdc: M_('dance_c'), mdd: M_('dance_d'), shoe: HOME + 'friends/shoe.webp', chilliSleep: HOME + 'friends/chillicothe_sleep.webp', chilliWake: HOME + 'friends/chillicothe_wake.webp', utsuroba: 'assets/img/utsuroba/room_05.webp',
    // light in the shape of a door, and an empty page
    door: svg(300, 480, '<defs><radialGradient id="a" cx=".5" cy=".62" r=".7"><stop offset="0" stop-color="#fffdf2"/><stop offset=".45" stop-color="#ffe9a8"/><stop offset="1" stop-color="#ff9fc2"/></radialGradient><filter id="b" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="13"/></filter></defs><path d="M50 450V160a100 100 0 0 1 200 0v290z" fill="#ffd9ea" filter="url(#b)"/><path d="M62 448V162a88 88 0 0 1 176 0v286z" fill="url(#a)" stroke="#fff7dd" stroke-width="7"/><circle cx="212" cy="300" r="8" fill="#d9799f"/>'),
    window: svg(320, 380, '<defs><linearGradient id="n" x2="0" y2="1"><stop offset="0" stop-color="#2b2166"/><stop offset="1" stop-color="#7a4b9c"/></linearGradient></defs><rect x="10" y="10" width="300" height="360" rx="26" fill="#f6d9ea"/><rect x="32" y="32" width="256" height="316" rx="12" fill="url(#n)"/><circle cx="222" cy="98" r="30" fill="#fff3c9"/><circle cx="90" cy="86" r="4" fill="#fff"/><circle cx="130" cy="150" r="3" fill="#fff"/><circle cx="76" cy="214" r="3" fill="#fff"/><circle cx="250" cy="196" r="4" fill="#fff"/><path d="M160 32v316M32 190h256" stroke="#f6d9ea" stroke-width="12"/>'),
    shutter: svg(320, 380, '<rect x="24" y="24" width="272" height="332" rx="14" fill="#d9a5c9"/><path d="M44 60h232M44 100h232M44 140h232M44 180h232M44 220h232M44 260h232M44 300h232M44 334h232" stroke="#b77aa6" stroke-width="9" stroke-linecap="round"/>'),
    button: svg(100, 100, '<circle cx="50" cy="50" r="44" fill="#8a5bb0" stroke="#5e3a80" stroke-width="6"/><circle cx="38" cy="38" r="7" fill="#3d2358"/><circle cx="62" cy="38" r="7" fill="#3d2358"/><circle cx="38" cy="62" r="7" fill="#3d2358"/><circle cx="62" cy="62" r="7" fill="#3d2358"/>'),
    cookie: svg(240, 130, '<ellipse cx="120" cy="96" rx="112" ry="28" fill="#fffafd" stroke="#e6bfd6" stroke-width="5"/><ellipse cx="120" cy="70" rx="62" ry="40" fill="#d99a55"/><ellipse cx="120" cy="62" rx="60" ry="37" fill="#eab56f"/><circle cx="98" cy="52" r="8" fill="#6b3b22"/><circle cx="132" cy="44" r="7" fill="#6b3b22"/><circle cx="150" cy="68" r="8" fill="#6b3b22"/><circle cx="114" cy="76" r="8" fill="#6b3b22"/><circle cx="82" cy="70" r="6" fill="#6b3b22"/>'),
    cloud: svg(300, 170, '<g fill="#fff"><circle cx="90" cy="105" r="48"/><circle cx="145" cy="72" r="58"/><circle cx="208" cy="100" r="50"/><rect x="60" y="98" width="190" height="56" rx="28"/></g>'),
    clock: svg(200, 200, '<circle cx="100" cy="100" r="88" fill="#fffaf0" stroke="#b98a5e" stroke-width="16"/><path d="M100 100V48M100 100l36 22" stroke="#6b4a5e" stroke-width="10" stroke-linecap="round"/><circle cx="100" cy="100" r="9" fill="#c4467f"/>'),
    flag: svg(170, 200, '<path d="M12 16h146l-73 172z" fill="#a5dcd6" stroke="#fff" stroke-width="8" stroke-linejoin="round"/><path d="M34 66h102l-21 50H55z" fill="#ffc0dc"/>'),
    letter: svg(240, 160, '<rect x="8" y="8" width="224" height="144" rx="14" fill="#fffaf4" stroke="#e8a9c6" stroke-width="7"/><path d="M14 18l106 78 106-78" fill="none" stroke="#e8a9c6" stroke-width="7"/><path d="M120 116c-26-18-32-30-22-40 9-8 18-3 22 6 4-9 13-14 22-6 10 10 4 22-22 40z" fill="#e0558f"/>'),
    flower: svg(200, 200, '<g fill="#ffb3d4" stroke="#f08ab8" stroke-width="4"><circle cx="100" cy="50" r="38"/><circle cx="148" cy="85" r="38"/><circle cx="130" cy="140" r="38"/><circle cx="70" cy="140" r="38"/><circle cx="52" cy="85" r="38"/></g><circle cx="100" cy="102" r="28" fill="#ffe08a"/>'),
    star: svg(200, 200, '<path d="M100 14l26 56 60 7-45 41 12 60-53-30-53 30 12-60-45-41 60-7z" fill="#ffe48f" stroke="#f5b95c" stroke-width="7" stroke-linejoin="round"/>'),
    candy: svg(260, 140, '<path d="M78 70L14 26v88zM182 70l64-44v88z" fill="#ffd1e4" stroke="#ef8fba" stroke-width="6" stroke-linejoin="round"/><circle cx="130" cy="70" r="54" fill="#ff9fc8" stroke="#ef8fba" stroke-width="6"/><path d="M96 40q34 30 4 66M130 18q34 48 0 104M164 34q10 40-6 74" stroke="#fff" stroke-width="9" fill="none" stroke-linecap="round"/>'),
    page: svg(150, 200, '<path d="M8 12q66-14 132 2l4 172q-70 12-138 2z" fill="#fffdf6" stroke="#e8d9c4" stroke-width="3"/><path d="M28 50q46-6 92 1M28 78q46-6 92 1M28 106q46-6 92 1" stroke="#efe4d4" stroke-width="3" fill="none"/>') };
  const TRIM = { ticket: THING('ticket'), pillow: THING('pillow'), bear: THING('teddy_bear'), ball: THING('ball'), cup: THING('to_go_coffee_cup'), book: THING('book'), banner: THING('banner'), backpack: THING('backpack'), teddy1: THING('teddy_bear'), teddy2: THING('teddy_bear'), teddyA: THING('teddy_bear'), teddyB: THING('teddy_bear') };
  const FACES = { uhibon: 'wanderers/uhibon', columbus: 'wanderers/columbus', october: 'wanderers/october_moriyama', jamariko: 'wanderers/jamariko', chillicothe: 'wanderers/chillicothe', takachika: 'wanderers/takachika_green', bryan: 'drifters/bryan_harper' }, DANCERS = ['uhibon', 'columbus', 'october', 'jamariko', 'chillicothe', 'gorogui', 'takachika'];
  DANCERS.forEach(who => { FILES[who + 'A'] = `${HOME}friends/${who}_dance_a.webp`; FILES[who + 'B'] = `${HOME}friends/${who}_dance_b.webp`; }); ['1', '2'].forEach(n => { FILES['gorogui' + n] = `${HOME}friends/gorogui_dance_${n === '1' ? 'a' : 'b'}.webp`; }); Object.keys(FACES).forEach(who => { TRIM[who + '1'] = `assets/img/${FACES[who]}-1.webp`; TRIM[who + '2'] = `assets/img/${FACES[who]}-2.webp`; });
  const cut = {}; for (let i = 1; i <= GARDEN; i++) FILES['room_0' + i] = `${HOME}room_0${i}.webp`; for (let i = 2; i <= 15; i++) { const n = String(i).padStart(2, '0'); FILES['room_' + n] = `${HOME}room_${n}.webp`; FILES['p_' + n] = `${HOME}places/${n}.webp`; }
  const pic = name => cut[name] || FILES[name] || TRIM[name];
  const fetched = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('no picture ' + src)); i.src = src; });
  async function trim(name, src) {
    if (cut[name]) return; const i = await fetched(src), k = Math.min(1, 480 / i.naturalHeight), w = Math.round(i.naturalWidth * k), h = Math.round(i.naturalHeight * k), c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
    c.width = w; c.height = h; x.drawImage(i, 0, 0, w, h); const d = x.getImageData(0, 0, w, h).data; let l = w, t = h, r = 0, b = 0;
    for (let p = 3, n = 0; p < d.length; p += 4, n++) if (d[p] > 60) { const px = n % w, py = (n - px) / w; if (px < l) l = px; if (px > r) r = px; if (py < t) t = py; if (py > b) b = py; }
    if (r <= l) return; const out = document.createElement('canvas'); out.width = r - l + 1; out.height = b - t + 1; out.getContext('2d').drawImage(c, -l, -t); cut[name] = out.toDataURL('image/png');
  }

  const PAGE = `<div class="view"><img data-id="pale" alt=""><img data-id="bright" alt=""></div><div data-id="eve" class="fill"></div>
    <div data-id="walk" class="fill" hidden></div><div data-id="boo"><img alt="Booha"></div><div data-id="want"></div><div data-id="night" class="fill"></div>
    <canvas data-id="fx" class="fill"></canvas><div data-id="stage" class="fill"></div><div data-id="cap" role="status"></div><div data-id="words"></div>
    <button data-id="back" class="side" type="button">Back<small lang="ja">もどる</small></button><button data-id="ear" class="side" type="button" hidden>Listen again<small lang="ja">もういちど</small></button><button data-id="hint" class="hint" type="button" hidden></button>
    <div data-id="keys"></div><div data-id="end" class="card fill"><div class="panel"><p class="big" data-id="said"></p><p lang="ja" data-id="said-ja"></p><div class="row"><button data-id="done" type="button">Back to the garden<small lang="ja">もどる</small></button><button data-id="make" type="button" hidden>Make a daydream<small lang="ja">おひるのゆめを つくる</small></button></div></div></div>
    <div data-id="veil" class="fill"><p>One moment…<small lang="ja">ちょっと まってね</small></p></div>`;

  function play(o) {
    if (open || !has(o.type)) return Promise.resolve('failed');
    open = new Promise(finish => {
      let cleanup = () => {};
      try { stagePlay(o, finish, fn => { cleanup = fn; }); }
      catch (error) { console.error('[grimmerglen] daydream setup failed:', error); cleanup(); finish('failed'); }
    }).finally(() => { open = null; }); return open;
  }

  function stagePlay(o, finish, registerCleanup) {
  const Sound = root.GrimmerglenSound, BoohaKeys = root.BoohaKeys, memory = o.type, M = STORIES.MEMORIES[memory], level = o.tier === 'start' ? 'starter' : o.tier, D = M[level], LINES = STORIES.LINES, V = part => `${M.folder}/${level}-${part}`;
  const from = Math.max(0, Math.min(2, o.from || 0)), search = !!M.search && level !== 'deep' && !from, task = !from && M.task && root.GrimmerglenTasks[M.task];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const el = document.createElement('div'); el.id = 'grimmerglen-daydream'; el.innerHTML = PAGE; document.body.appendChild(el);
  const heard = [];
  registerCleanup(() => { heard.forEach(([type, fn]) => root.removeEventListener(type, fn)); el.remove(); });
  const parts = {}; el.querySelectorAll('[data-id]').forEach(e => { parts[e.dataset.id] = e; }); parts.view = el.querySelector('.view'); parts.room = el; const $ = id => parts[id];
  TRIM.booha = o.booha; o.dance.forEach((src, i) => { TRIM['bd' + (i + 1)] = src; });
  const before = o.count()[0], listen = (type, fn) => { root.addEventListener(type, fn); heard.push([type, fn]); };
  const WAYS = {}; for (let i = 1; i <= GARDEN; i++) { const id = 'room_0' + i; WAYS[id] = {}; o.rooms[id].exits.forEach(e => { if (Number(e.to.slice(-2)) <= GARDEN) WAYS[id][e.dir] = [e.to, e.x, e.y]; }); }
  let over = false, busyShow = false;
  let turn = 0;                                   // goes up when he leaves: everything older stops quietly
  let cancel; const cancelled = new Promise(resolve => { cancel = resolve; });
  const live = async (p, t) => { const v = await Promise.race([p, cancelled]); if (t !== turn) throw 'gone'; return v; };

  /* ── the place: a pale picture with the colored one shining through ── */
  const W = 1536, H = 1024; const walker = { on: false, x: 768, y: 600, to: null };
  let color = { x: .73, y: .36, r: 0, to: 0 }, box = { s: 1, l: 0, t: 0 };
  function fit() {
    const w = innerWidth, h = innerHeight; box.s = Math.max(w / W, h / H); box.l = walker.on && W * box.s > w ? Math.max(w - W * box.s, Math.min(0, w / 2 - walker.x * box.s)) : (w - W * box.s) * .62; box.t = (h - H * box.s) * .35;
    ['pale', 'bright'].forEach(id => Object.assign($(id).style, { width: W * box.s + 'px', height: H * box.s + 'px', left: box.l + 'px', top: box.t + 'px' }));
    const kb = $('keys').classList.contains('on') ? $('keys').offsetHeight : $('words').classList.contains('low') ? $('words').offsetHeight + 34 : $('end').classList.contains('up') ? $('end').querySelector('.panel').offsetHeight + innerHeight * .03 : 0, top = $('cap').classList.contains('on') ? $('cap').offsetHeight - 10 : 60, root = el.style;
    root.setProperty('--kb', kb + 'px'); root.setProperty('--top', top + 'px'); root.setProperty('--size', Math.min(Math.max(110, h - kb - top), w * .46) + 'px');
    const d = Math.min(1.5, devicePixelRatio || 1); $('fx').width = w * d; $('fx').height = h * d; fx.setTransform(d, 0, 0, d, 0, 0); shine();
  }
  function shine() { const m = color.r >= 1.5 ? 'none' : `radial-gradient(circle at ${color.x * 100}% ${color.y * 100}%,#000 ${color.r * 58}%,transparent ${color.r * 58 + 12}%)`; $('bright').style.webkitMaskImage = $('bright').style.maskImage = color.r <= 0 ? 'linear-gradient(transparent,transparent)' : m; }
  function place(name, full) { $('pale').src = $('bright').src = pic(name); color.r = color.to = full ? 2 : 0; shine(); }
  const glow = (r, x, y) => { if (x != null && color.r <= 0) { color.x = x; color.y = y; } color.to = Math.max(color.to, r); };

  /* ── light: soft dust and sparks only ── */
  const fx = $('fx').getContext('2d'), bits = []; const TINT = ['255,170,205', '255,225,140', '185,165,255', '150,230,205', '255,255,255'];
  const spark = (x, y, n = 26, power = 1) => { if (calm) { bits.push({ x, y, vx: 0, vy: 0, life: 1, fall: .035, r: 8, c: TINT[1] }); return; } for (let i = 0; i < n; i++) { const a = Math.random() * 6.3, v = (.6 + Math.random() * 2.6) * power; bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - .8, life: 1, fall: .012 + Math.random() * .014, r: 3 + Math.random() * 8, c: pickOne(TINT) }); } };
  const tears = (x, y) => { if (calm) return; for (let i = 0; i < 16; i++) bits.push({ x: x + (i % 2 ? 9 : -9), y, vx: (i % 2 ? 1 : -1) * (1 + Math.random()), vy: -1.5 - Math.random(), g: .16, life: 1.5, fall: .02, r: 3.5, c: '150,205,255', wait: i * 3 }); };
  let last = 0;
  function frame(now) {
    if (over) return; requestAnimationFrame(frame); const gone = Math.min(20, (now - last) / 16.7 || 1), dt = Math.min(3, gone); last = now; if (document.hidden) return;
    if (Math.abs(color.to - color.r) > .004) { color.r += (color.to - color.r) * (1 - Math.pow(.972, gone)); if (color.to >= 2 && color.r > 1.45) color.r = 2; shine(); }
    try { stepWalk(now, dt); } catch (error) { console.error('[grimmerglen] daydream task failed:', error); close('failed'); return; } alive(now); el.classList.toggle('talking', busyShow || Sound.talking());
    fx.clearRect(0, 0, innerWidth, innerHeight); fx.globalCompositeOperation = 'lighter';
    if (!calm && bits.length < 26 && Math.random() < .12) bits.push({ x: Math.random() * innerWidth, y: innerHeight * (.4 + Math.random() * .5), vx: (Math.random() - .5) * .3, vy: -.25 - Math.random() * .3, life: 1, fall: .004, r: 2 + Math.random() * 4, c: pickOne(TINT) });
    for (let i = bits.length - 1; i >= 0; i--) {
      const b = bits[i]; if (b.wait > 0) { b.wait -= dt; continue; } b.life -= b.fall * dt; if (b.life <= 0) { bits.splice(i, 1); continue; }
      b.vy += (b.g || 0) * dt; b.x += b.vx * dt; b.y += b.vy * dt; const a = Math.min(1, b.life), g = fx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r * 2); g.addColorStop(0, `rgba(${b.c},${a * .9})`); g.addColorStop(.3, `rgba(${b.c},${a * .45})`); g.addColorStop(1, `rgba(${b.c},0)`); fx.fillStyle = g; fx.fillRect(b.x - b.r * 2, b.y - b.r * 2, b.r * 4, b.r * 4);
    }
  }

  /* ── who and what is in the daydream ── */
  const sp = {};
  function put(id, img, left, high, o = {}) {      // left in % of the screen, high as a share of the free space
    let e = sp[id]; if (!e) { e = sp[id] = document.createElement('div'); e._home = img; e.className = 'sp' + (o.up ? ' air' : ''); e.innerHTML = '<i></i><img alt="">'; if (id === 'm') e.innerHTML = `<i></i><div class="body"><img alt="Marietta"><img class="talk over" src="${pic('mtalk')}" alt=""><img class="blink over" src="${pic('mblink')}" alt=""></div>`; $('stage').appendChild(e); }
    const p = e.querySelector('img'); if (p.getAttribute('src') !== pic(img)) p.src = pic(img);
    e.style.height = `calc(var(--size)*${high * (id === 'm' ? 1.08 : 1)})`; e.style.left = left + '%'; e.style.bottom = `calc(var(--kb) + var(--size)*${.04 + (o.up || 0)})`; e.style.opacity = 1; return e;
  }
  const pose = (id, img) => { const p = sp[id] && sp[id].querySelector('img'); if (p) p.src = pic(img); };
  const drop = id => { const e = sp[id]; if (!e) return; delete sp[id]; e.style.opacity = 0; setTimeout(() => e.remove(), 550); };
  const mid = id => { const r = sp[id].getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  const move = (id, frames, ms, o = {}) => { const e = sp[id], p = e && (id === 'm' ? e.querySelector('.body') : e.querySelector('img')); if (calm || !p || !p.animate) return wait(ms * (o.iterations || 1)); const a = p.animate(frames, Object.assign({ duration: ms, easing: 'ease-in-out', fill: 'none' }, o)); return a.finished.catch(() => {}); };
  const birth = id => { const [x, y] = mid(id); spark(x, y, 34, 1.3); return move(id, [{ transform: 'scale(.1)', opacity: 0, filter: 'blur(14px) brightness(1.9)' }, { transform: 'scale(1.14)', opacity: 1, filter: 'blur(0) brightness(1.3)', offset: .7 }, { transform: 'none', filter: 'none' }], 900); };
  const hop = (id, n = 2, h = 16) => move(id, [{ transform: 'none' }, { transform: `translateY(-${h}%) scale(.97,1.04)` }, { transform: 'scale(1.05,.95)' }], 420, { iterations: n });
  const breathe = id => { const p = sp[id].querySelector('.body') || sp[id].querySelector('img'); if (!calm && p.animate) p.animate([{ transform: 'none' }, { transform: 'scale(1.015,.985)' }], { duration: 1500, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' }); };
  const clear = () => Object.keys(sp).forEach(drop);
  function bubble(img, size, x, y, o = {}) {
    const b = document.createElement(o.tap ? 'button' : 'div'); b.className = 'bub' + (o.small ? ' small' : ''); b.innerHTML = '<img alt="">'; b.firstChild.src = pic(img); if (o.label) b.setAttribute('aria-label', o.label);
    Object.assign(b.style, { width: size + 'px', height: size + 'px', left: x - size / 2 + 'px', top: y - size / 2 + 'px' }); $('stage').appendChild(b);
    if (b.animate) { b.animate([{ opacity: 0 }, { opacity: 1 }], 700); if (!calm) b.animate([{ transform: 'translate(0,0)' }, { transform: `translate(${(Math.random() - .5) * 26}px,${-14 - Math.random() * 12}px)` }], { duration: 2600 + Math.random() * 1800, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' }); }
    return b;
  }
  function burst(b) { if (!b.isConnected) return; const r = b.getBoundingClientRect(); for (let i = 0; i < 22; i++) { const a = i / 22 * 6.28; spark(r.left + r.width / 2 + Math.cos(a) * r.width / 2, r.top + r.height / 2 + Math.sin(a) * r.width / 2, 2, .7); } Sound.play('pop', .7); b.remove(); }

  /* ── Booha walks. Tap where he should go; a light shows each way out ── */
  const layer = $('walk'), boo = $('boo'), at = (x, y) => [box.l + x * box.s, box.t + y * box.s], BACK = { left: 'right', right: 'left', up: 'down', down: 'up' };
  const START = { left: [560, 560], right: [980, 560], up: [768, 440], down: [768, 640] }, TURN = { right: '45deg', down: '135deg', left: '225deg', up: '315deg' };
  let here = '', armed = false, busyDoor = false, items = [], onRoom = null, onItem = null;
  function drawWays(gold) { layer.querySelectorAll('.way').forEach(e => e.remove()); Object.entries(WAYS[here] || {}).forEach(([dir, [to, x, y]]) => { const e = document.createElement('button'); e.className = 'way' + (gold === dir ? ' gold' : ''); e.setAttribute('aria-label', 'Go ' + dir); e.dataset.dir = dir; e.style.setProperty('--r', TURN[dir]); e._x = x; e._y = y; e.onclick = ev => { ev.stopPropagation(); walker.to = [x, y]; walker.word = false; armed = true; }; layer.appendChild(e); }); pin(); }
  function pin() { layer.querySelectorAll('.way,.wd,.prop,.sign').forEach(e => { const [x, y] = at(e._x, e._y); e.style.left = x + 'px'; e.style.top = y + 'px'; if (e._h) e.style.height = e._h * box.s + 'px'; }); }
  function walkOn(room, x, y) { walker.on = true; walker.x = x; walker.y = y; walker.to = null; here = room; armed = false; layer.hidden = false; boo.style.display = 'block'; drawWays(); fit(); pin(); }
  function walkOff() { walker.on = false; ticker = press = floor = null; frozen = tasking = drag = false; el.classList.remove('lights-out'); boo.style.filter = ''; layer.hidden = true; boo.style.display = 'none'; layer.innerHTML = ''; items = []; onRoom = onItem = null; fit(); }
  layer.onclick = e => { if (busyDoor || press) return; walker.word = false; walker.to = [(e.clientX - box.l) / box.s, (e.clientY - box.t) / box.s]; };
  listen('keydown', e => { const d = { ArrowLeft: [-160, 0], ArrowRight: [160, 0], ArrowUp: [0, -160], ArrowDown: [0, 160] }[e.key]; if (d && walker.on && !busyDoor && !press) { e.preventDefault(); walker.word = false; walker.to = [walker.x + d[0], walker.y + d[1]]; } });
  async function through(dir) {
    const [to] = WAYS[here][dir]; busyDoor = true; walker.to = null; Sound.play('step', .7); const v = $('view'), t = turn; if (v.animate) await v.animate([{ opacity: 1 }, { opacity: 0 }], 260).finished.catch(() => {}); if (t !== turn) { busyDoor = false; return; }
    place(to, to !== M.room); const [x, y] = START[BACK[dir]]; walkOn(to, x, y); if (v.animate) v.animate([{ opacity: 0 }, { opacity: 1 }], 420); busyDoor = false; if (onRoom) onRoom(to);
  }
  let tasking = false, ticker = null, press = null, frozen = false, floor = null, drag = false;      // for the small tasks: a step each frame, press and hold, a camera that stands still, one line to walk on
  const lead = e => { if (drag && (e.buttons || e.type === 'pointerdown')) walker.to = [(e.clientX - box.l) / box.s, (e.clientY - box.t) / box.s]; }; layer.addEventListener('pointerdown', lead); layer.addEventListener('pointermove', lead);
  layer.addEventListener('pointerdown', e => { if (press) { e.preventDefault(); press(true); } }); ['pointerup', 'pointercancel', 'blur'].forEach(type => listen(type, () => { if (press) press(false); }));
  listen('keydown', e => { if (press && !e.repeat && /^(Arrow|\s$)/.test(e.key)) { e.preventDefault(); press(true); } }); listen('keyup', e => { if (press && /^(Arrow|\s$)/.test(e.key)) press(false); });
  function stepWalk(now, dt) {
    if (!walker.on) return; let lean = 0; if (ticker) ticker(dt); if (floor != null) { walker.y = floor; if (walker.to) walker.to[1] = floor; }
    if (walker.to && !busyDoor) { const x = Math.max(110, Math.min(1430, walker.to[0])), y = Math.max(230, Math.min(960, walker.to[1])), dx = x - walker.x, dy = y - walker.y, d = Math.hypot(dx, dy), v = (drag ? 24 : 7) * dt; if (d <= v) { walker.x = x; walker.y = y; walker.to = null; } else { walker.x += dx / d * v; walker.y += dy / d * v; lean = dx / d * 8; } }
    if (!busyDoor) {
      const near = Object.entries(WAYS[here]).find(([, w]) => Math.hypot(w[1] - walker.x, w[2] - walker.y) < 52); if (!walker.to) walker.word = false; if (!near) armed = true; else if (armed && !walker.word) { through(near[0]).catch(error => { console.error('[grimmerglen] room transition failed:', error); close('failed'); }); return; }
      items.slice().forEach(i => { if (Math.hypot(i.x - walker.x, i.y - walker.y) < 92 && onItem) { items.splice(items.indexOf(i), 1); onItem(i); } });
    }
    if (W * box.s > innerWidth && !frozen) { const l = Math.max(innerWidth - W * box.s, Math.min(0, innerWidth / 2 - walker.x * box.s)); if (Math.abs(l - box.l) > .5) { box.l += (l - box.l) * Math.min(1, .12 * dt); ['pale', 'bright'].forEach(id => { $(id).style.left = box.l + 'px'; }); pin(); } }
    const [x, y] = at(walker.x, walker.y); boo.style.transform = `translate(${x - boo.offsetWidth / 2}px,${y - boo.offsetHeight * .62 + (calm ? 0 : Math.sin(now / 230) * 5)}px) rotate(${lean}deg)`;
  }
  function wayTo(room) { const from = {}, q = [here]; from[here] = null; while (q.length) { const r = q.shift(); Object.entries(WAYS[r]).forEach(([d, [to]]) => { if (!(to in from)) { from[to] = [r, d]; q.push(to); } }); } let r = room, d = null; while (from[r]) { d = from[r][1]; r = from[r][0]; } return d; }

  /* ── her words on the screen ── */
  const cap = $('cap'); let words = [], lit = 0;
  const split = t => t.split(' ');
  function show(text, at, sec, o = {}) {           // words light up as she says them; [word] is the hole
    clearInterval(lit); cap.classList.add('on'); cap.innerHTML = '';
    words = split(text).map((w, i) => { const m = /^\[(.+?)\](.*)$/.exec(w), e = document.createElement('span'); e.className = 'w'; if (m && !o.whole) { e.innerHTML = `<span class="hole"><span class="wib">wibble</span></span>${m[2]}`; if (/^\[(waited|laughed|forgot)/.test(w)) e.querySelector('.wib').textContent = 'wibbled'; } else e.textContent = m ? m[1] + m[2] : w; if (m && o.whole) e.classList.add('key'); cap.append(e, ' '); return e; });
    const small = document.createElement('small'); small.lang = 'ja'; cap.appendChild(small); fit();
    if (!sec) { words.forEach(w => w.classList.add('said')); return; }
    const times = at || words.map((_, i) => i / words.length * sec * .9), t0 = performance.now();
    lit = setInterval(() => { const s = (performance.now() - t0) / 1000; let now = -1; words.forEach((w, i) => { if (s >= times[i]) { w.classList.add('said'); now = i; } }); words.forEach((w, i) => w.classList.toggle('now', i === now && s < sec)); if (s > sec) clearInterval(lit); }, 40);
  }
  const small = t => { const e = cap.querySelector('small'); if (e) { e.textContent = t; fit(); } };
  const FACE = { 1: 'm1', 2: 'm1', 3: 'm3', 4: 'mda', 5: 'm5' }, face = f => pose('m', FACE[f]);
  let blinkAt = 2500;
  function alive(now) { const e = sp.m; if (!e) return; const calmFace = e.querySelector('img').getAttribute('src') === pic('m1'); let t = e.querySelector('.talk'), b = e.querySelector('.blink'); if (!t) return; if (now > blinkAt + 150) blinkAt = now + 1800 + Math.random() * 3200; t.style.opacity = calmFace && Sound.mouth() > .2 ? 1 : 0; b.style.opacity = calmFace && now > blinkAt ? 1 : 0; }
  async function tell(name, t, o = {}) {           // a guide line or a reaction
    const [text, at] = LINES[name]; const v = Sound.say(name, { to: o.to }); if (!o.quiet) show(text, at, v.sec, { whole: true }); if (sp.m) { face(o.face || 2); hop('m', 1, 5); } await live(v.done, t);
  }

  /* ── the keyboard ── */
  let type = null;                                 // who gets the letters
  const keys = BoohaKeys.create({ className: 'gk', marks: ["'"], okHTML: 'Check<small lang="ja">たしかめる</small>', repeatBack: true, sound: false, onKey: k => (type ? type(k) !== false : false) });
  $('keys').appendChild(keys.el);
  listen('keydown', e => { if (!$('keys').classList.contains('on')) return; const k = keys.keyFromEvent(e); if (k === null) return; if (k === 'ok' && document.activeElement && document.activeElement.closest && document.activeElement.closest('.side,.hint')) return; e.preventDefault(); keys.tap(k); });
  const keysOn = (on, busy) => { $('keys').classList.toggle('on', on); $('keys').classList.toggle('wait', !!busy); fit(); };
  const light = c => { $('keys').querySelectorAll('.lit').forEach(k => k.classList.remove('lit')); if (c) { const k = $('keys').querySelector(`[data-k="${c}"]`); if (k) k.classList.add('lit'); } };
  let note = 0; const sing = () => { Sound.play('n' + note % Sound.NOTES.length, .8); note++; };
  function letters(el, text) { if (calm) return; const r = el.getBoundingClientRect(); [...text].forEach((c, i) => { const l = document.createElement('span'); l.className = 'let'; l.textContent = c; l.style.left = r.left + i * r.width / text.length + 'px'; l.style.top = r.top + 'px'; $('room').appendChild(l); const dx = (Math.random() - .5) * 150; if (l.animate) l.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${dx * .4}px,90px) rotate(${dx}deg)`, opacity: .9, offset: .45 }, { transform: `translate(${dx}px,${innerHeight * .4}px) rotate(${-dx}deg)`, opacity: 0 }], { duration: 1500 + i * 70, easing: 'ease-in' }); setTimeout(() => l.remove(), 1480 + i * 70); }); }
  const near = (a, b) => { const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] !== b[j - 1])); return d[a.length][b.length]; };

  /* listen again: rests a little longer each time it is tapped in a hurry */
  let again = null, rest = 1500, freeAt = 0;
  function ear(fn) { again = fn; $('ear').hidden = !fn; $('ear').disabled = false; }
  $('ear').onclick = async () => { if (!again || $('ear').disabled || Sound.talking()) return; const now = performance.now(); rest = now - freeAt < 1200 ? Math.min(6000, rest * 2) : 1500; $('ear').disabled = true; try { await again(); } catch (_) {} freeAt = performance.now() + rest; setTimeout(() => { $('ear').disabled = false; }, rest); };

  /* ── what a word does ── */
  const friend = M.friend.id;
  const G = { $, sp, box, W, H, M, level, friend, calm, Sound, wait, put, pose, drop, mid, move, hop, birth, breathe, bubble, burst, spark, tears, glow, letters, pic, face: f => face(f), view: v => { $('view').style.transform = v || ''; }, spot: (x, y) => [box.l + W * box.s * x, box.t + H * box.s * y] };
  const { ACT, WHOLE } = root.GrimmerglenActs[memory](G);
  const comeIn = () => { put('u', friend + '1', 58, M.friend.high); return birth('u'); };

  /* ── one lost word ── */
  async function lostWord(level, n, t, score) {
    const d = D, s = d.steps[n], kind = n ? 'action' : 'thing', word = /\[(.+?)\]/.exec(s.t)[1], low = x => x.toLowerCase(), answer = low(word), good = [answer, ...s.also.map(low)], silly = s.silly.map(low), shown = x => [word, ...s.silly].find(y => low(y) === x) || x;
    const taps = level === 'starter'; let typed = '', sillies = 0, misses = 0, help = 0, busy = true, ghost = '', tries = 0, finish; const done = new Promise(r => { finish = r; });
    const hole = () => cap.querySelector('.hole');
    const draw = () => { const h = hole(); if (h) h.innerHTML = (taps ? '' : ghost ? `<span class="ghost">${ghost}</span>` : help > 1 && !typed ? `<span class="ghost">${answer[0]}</span>` : '') + `<span class="typed"></span>${taps ? '&nbsp;' : '<i class="caret"></i>'}`; if (h) h.querySelector('.typed').textContent = typed; light(ghost && ghost.startsWith(typed) ? ghost[typed.length] : ''); };
    const lost = async () => { busy = true; keysOn($('keys').classList.contains('on'), true); face(1); const v = Sound.say(V(kind + '-lost')), oops = s.lost[split(s.t).findIndex(w => w[0] === '[')]; show(s.t, s.lost, v.sec); setTimeout(() => { if (t === turn && busy) { face(5); setTimeout(() => { if (t === turn && busy) face(1); }, 1000); } }, oops * 1000); await live(v.done, t); };
    const chips = () => { $('words').innerHTML = ''; if (level !== 'deep') shuffle([word, ...s.silly]).forEach(w => { const e = document.createElement('button'); e.textContent = w; if (taps) e.className = 'tile'; e.dataset.w = low(w); e.onclick = () => { if (busy || Sound.talking()) return; Sound.play('tap', .6); typed = low(w); if (taps) { judge(false).catch(() => {}); return; } ghost = low(w); typed = ''; draw(); }; $('words').appendChild(e); }); $('words').classList.toggle('low', taps); if (taps) { shine2(); fit(); } };
    const shine2 = () => { const e = ghost && $('words').querySelector(`[data-w="${ghost}"]`); if (e) e.classList.add('lit'); };
    const open = () => { busy = false; typed = ''; if (silly.includes(ghost)) ghost = ''; draw(); face(1); keysOn(!taps); if (taps) shine2(); small(help ? `ヒント：${s.ja}` : taps ? 'ことばを ひとつ タップしてね。' : ''); $('hint').hidden = help > 2; };
    const hint = () => { $('hint').innerHTML = 'Hint<small lang="ja">ヒント</small>'; };
    await lost(); if (!score.told[kind]) { score.told[kind] = 1; await tell('type-' + (n ? 'action' : 'word'), t, { quiet: true, to: taps ? (n ? 1.1 : 1.7) : 0 }); }
    chips(); hint(); open(); ear(async () => { if (busy) return; const keep = typed; await lost(); open(); typed = keep; draw(); });
    $('hint').onclick = () => { if (busy || Sound.talking()) return; help++; score.hints++; Sound.play('tap', .6); if (help > 2 || (taps && help > 1)) ghost = answer; draw(); if (taps) shine2(); small(`ヒント：${s.ja}`); $('hint').hidden = help > (taps ? 1 : 2); };
    async function judge(force) {
      const w = typed.trim().toLowerCase();
      if (good.includes(w)) {
        o.onStep(); light(''); busy = true; tries++; if (tries === 1 && !help) score.first++; $('words').innerHTML = ''; $('hint').hidden = true; ear(null); const h = hole(); h.textContent = shown(w); h.classList.add('ok'); keysOn(!taps, true); Sound.play('appear', .8); face(4);
        glow(n ? .85 : .5, n ? null : .45, .55); const act = ACT[w](); if (w === answer) await tell(pickOne(['yes-1', 'yes-2', 'yes-3']), t, { quiet: true, face: 4 }); else await tell('also', t, { quiet: true, face: 3 }); await live(act, t);
        drop('x'); const v = Sound.say(V(kind)); show(s.t, s.full, v.sec, { whole: true }); await live(v.done, t); await live(wait(350), t); finish();
      } else if (silly.includes(w)) {
        busy = true; tries++; sillies++; score.silly++; $('words').innerHTML = ''; const h = hole(); h.textContent = shown(w); keysOn(!taps, true); $('hint').hidden = true; Sound.play('silly', .8); const act = ACT[w](); await live(wait(500), t); await tell('silly-' + (1 + (score.silly - 1) % 3), t, { quiet: true, face: 3 }); await live(act, t); drop('x'); if (sp.u) pose('u', sp.u._home);
        if (sillies >= 2) { sillies = 0; score.pops++; const b = bubble(M.room, Math.min(innerWidth, innerHeight) * .5, innerWidth * .5, innerHeight * .42); await live(wait(650), t); burst(b); await tell('pop', t, { face: 5 }); await lost(); chips(); if (score.pops > 1) ghost = answer; } else { show(s.t); chips(); }
        open();
      } else if (force && w) {
        busy = true; tries++; misses++; const h = hole(), close = near(w, answer) <= 2; Sound.play('fall', .7); letters(h, typed); typed = ''; h.innerHTML = '&nbsp;'; keysOn(true, true); await tell(close ? 'close' : 'petals', t, { quiet: true, face: 5 }); if (misses > 1) { help = Math.max(help, close ? 3 : 2); if (help > 2) ghost = answer; } open();
      }
    }
    type = k => { if (busy || taps) return false; if (k === 'back') { if (!typed) return false; typed = typed.slice(0, -1); Sound.play('tok', .4); } else if (k === 'ok') { judge(true).catch(() => {}); return true; } else { if (typed.length > 13 || k === ' ') return false; typed += k; sing(); } draw(); judge(false).catch(() => {}); return true; };
    await live(done, t); type = null; light(''); $('words').classList.remove('low'); fit();
  }

  /* ── the words of the last sentence, in pieces: caught in the pale place, then put in order ── */
  function pieces() { const all = split(D.whole.t); let i = 0; return (D.whole.parts || []).map((n, k) => { const text = all.slice(i, i + n).join(' '); i += n; return { k, text, bare: text.replace(/[.,!?]/g, '') }; }); }
  /* Where the pieces hide: four in the colorful rooms, never more than seven moves in all, and the last one always in the pale place. */
  /* A place for a word: on the screen already, clear of the arrows, of Booha, and of Marietta when she walks in. */
  function nook() {
    const half = Math.min(W, innerWidth / box.s) / 2, mid = Math.max(half, Math.min(W - half, walker.x)), edge = Math.max(150, 120 / box.s), l = mid - half + edge, r = mid + half - edge, ways = Object.values(WAYS[here] || {}), low = Math.min(780, (innerHeight - 52 - box.t) / box.s), all = [];
    for (let x = Math.max(l, here === 'empty' ? mid + 20 : 0); x <= r; x += 40) for (let y = Math.max(480, (cap.offsetHeight + 50 - box.t) / box.s); y <= low; y += 30) all.push([x, y]);
    const free = q => Math.min(...ways.map(([, x, y]) => Math.hypot(q[0] - x, (q[1] - y) * 1.3)), Math.hypot(q[0] - walker.x, q[1] - walker.y)), best = all.sort((a, b) => free(b) - free(a)), good = best.filter(q => free(q) > 200);
    return good.length > 3 ? pickOne(good) : best[0];
  }
  const far = (a, b) => { const d = { [a]: 0 }, q = [a]; while (q.length) { const r = q.shift(); if (r === b) return d[r]; Object.values(WAYS[r]).forEach(([to]) => { if (!(to in d)) { d[to] = d[r] + 1; q.push(to); } }); } return 99; };
  const tour = (from, left, end) => left.length ? Math.min(...left.map(r => far(from, r) + tour(r, left.filter(x => x !== r), end))) : far(from, end);
  function hide(n, end) { const rooms = Object.keys(WAYS).filter(r => r !== 'room_01' && r !== end && r !== 'empty'); let best = null, len = 99; for (let i = 0; i < 60; i++) { const p = shuffle(rooms).slice(0, n), l = tour('room_01', p, end); if (l < len) { best = p; len = l; } if (l <= 7) break; } return best; }
  function bar(ps, got, note) {                   // the sentence, with a gap for every piece still missing
    clearInterval(lit); cap.classList.add('on'); cap.innerHTML = ''; ps.forEach(p => { const e = document.createElement('span'); e.className = 'slot' + (got.has(p.k) ? ' done' : ''); e.dataset.k = p.k; e.textContent = got.has(p.k) ? p.text : '\u00a0'; if (!got.has(p.k)) e.style.minWidth = '2.4em'; cap.append(e, ' '); }); const sm = document.createElement('small'); sm.lang = 'ja'; sm.textContent = note; cap.appendChild(sm); fit(); pin();
  }
  async function order(level, t, score) {
    const p = pieces(), s = D.whole; let i = 0, wrong = 0, busy = true, ok; const done = new Promise(r => { ok = r; });
    keysOn(false); $('hint').hidden = true; show('Listen. Then tap her words in order.'); small('よく きいて、じゅんばんに タップしてね。'); { const v = Sound.say('order'); show(LINES.order[0], LINES.order[1], v.sec); small('よく きいて、じゅんばんに タップしてね。'); face(2); await live(v.done, t); }
    const slots = () => { cap.innerHTML = ''; words = p.map((x, j) => { const e = document.createElement('span'); e.className = 'slot'; e.style.minWidth = x.text.length * .5 + 'em'; e.innerHTML = '&nbsp;'; cap.append(e, ' '); return e; }); cap.appendChild(document.createElement('small')); fit(); };
    const mark = () => words.forEach((e, j) => { e.className = 'slot' + (j < i ? ' done' : j === i ? ' now' : ''); if (j < i) e.textContent = p[j].text; });
    const hear = async () => { busy = true; face(2); const mute = !Sound.has(V('whole')), v = Sound.say(V('whole')); if (mute) show(s.t); await live(v.done, t); if (mute) { slots(); mark(); } busy = false; face(1); };
    slots(); mark(); const box2 = $('words'); box2.innerHTML = ''; box2.classList.add('low');
    let mixed = shuffle(p); if (mixed.every((x, j) => x === p[j])) mixed.reverse();
    mixed.forEach(x => { const b = document.createElement('button'); b.className = 'tile'; b.textContent = x.bare; b.dataset.k = x.k; b.onclick = () => {
      if (busy || Sound.talking() || b.classList.contains('used')) return;
      if (x.bare.toLowerCase() === p[i].bare.toLowerCase()) { wrong = 0; b.classList.add('used'); i++; sing(); glow(.85 + .45 * i / p.length); mark(); const r = words[i - 1].getBoundingClientRect(); spark(r.left + r.width / 2, r.bottom, 12, .8); if (i === p.length) { busy = true; Sound.play('pick', .7); setTimeout(ok, 700); } }
      else { wrong++; score.slips++; Sound.play('tok', .8); b.classList.remove('no'); void b.offsetWidth; b.classList.add('no'); if (wrong > 1) { wrong = 0; hear().catch(() => {}); } }
    }; box2.appendChild(b); }); fit();
    ear(async () => { if (!busy) await hear(); }); await hear(); await live(done, t); ear(null); await live(wait(250), t); box2.innerHTML = ''; box2.classList.remove('low'); fit(); await shortWords(t); o.onStep();
  }
  /* Starter types: two short words of the sentence, seen faintly on the screen, one lit key at a time. A wrong key only knocks. */
  async function shortWords(t) {
    const all = split(D.whole.t), plain = all.map(w => w.toLowerCase().replace(/[^a-z']/g, '')); show(D.whole.t); small('うすい もじを タイプしてね。');
    const todo = D.whole.type.map(w => plain.indexOf(w)); let k = 0, typed = '', busy = true, ok; const done = new Promise(r => { ok = r; });
    const draw = () => { todo.forEach((j, n) => { const e = words[j]; e.className = 'w said'; if (n < k) { e.textContent = all[j]; e.classList.add('ok'); return; } const now = n === k; e.innerHTML = `<span class="hole"><span class="ghost">${plain[j]}</span><span class="typed"></span>${now ? '<i class="caret"></i>' : ''}</span>`; const h = e.firstChild; h.style.minWidth = plain[j].length * .62 + .5 + 'em'; h.style.textAlign = 'left'; if (now) h.querySelector('.typed').textContent = typed; }); light(busy || k >= todo.length ? '' : plain[todo[k]][typed.length]); };
    draw(); keysOn(true, true); await tell('type-word', t, { quiet: true }); busy = false; keysOn(true); draw(); ear(async () => { if (busy) return; busy = true; draw(); await live(Sound.say(V('whole')).done, t); busy = false; draw(); });
    type = c => {
      if (busy) return false; const want = plain[todo[k]]; if (c !== want[typed.length]) { Sound.play('tok', .5); return true; }
      typed += c; sing(); if (typed === want) { const r = words[todo[k]].getBoundingClientRect(); k++; typed = ''; spark(r.left + r.width / 2, r.bottom, 20, 1); Sound.play('pick', .6); if (k === todo.length) { busy = true; setTimeout(ok, 700); } } draw(); return true;
    };
    await live(done, t); type = null; light(''); ear(null); face(4); keysOn(true, true); await live(wait(250), t);
  }

  /* ── the last sentence, by ear, word by word ── */
  async function byEar(level, t, score) {
    const s = D.whole, all = split(s.t), plain = all.map(w => w.toLowerCase().replace(/[^a-z']/g, '')); let i = 0, typed = '', busy = true, miss = 0, finish; const done = new Promise(r => { finish = r; });
    clearInterval(lit); await tell('type-whole', t);
    const slots = () => { cap.innerHTML = ''; cap.classList.add('on'); words = all.map((w, j) => { const e = document.createElement('span'); e.className = 'slot'; e.style.minWidth = level === 'starter' ? plain[j].length * .56 + .3 + 'em' : '1.9em'; e.innerHTML = '&nbsp;'; cap.append(e, ' '); return e; }); cap.appendChild(document.createElement('small')); fit(); };
    const draw = () => words.forEach((e, j) => { e.className = 'slot' + (j < i ? ' done' : j === i ? ' now' : ''); if (j < i) e.textContent = all[j]; else if (j === i) { const g = miss > 2 ? plain[j] : miss > 1 ? plain[j][0] : ''; e.innerHTML = (g ? `<span class="ghost">${g}</span>` : '') + '<span class="typed"></span><i class="caret"></i>'; e.querySelector('.typed').textContent = typed; } });
    const hear = async () => { busy = true; keysOn(true, true); face(2); const mute = !Sound.has(V('whole')), v = Sound.say(V('whole')); if (mute) show(s.t); await live(v.done, t); if (mute) { slots(); draw(); } busy = false; face(1); keysOn(true); };
    slots(); draw(); const ps = pieces(); $('words').innerHTML = ''; shuffle(ps).forEach(x => { const e = document.createElement('span'); e.textContent = x.bare; e.dataset.k = x.k; $('words').appendChild(e); });
    const ends = []; ps.reduce((a, x) => { a += split(x.text).length; ends.push(a); return a; }, 0); ear(async () => { if (busy) return; await hear(); });
    type = k => {
      if (busy) return false;
      if (k === 'back') { if (!typed) return false; typed = typed.slice(0, -1); Sound.play('tok', .4); }
      else if (k === ' ' || k === 'ok') { if (!typed) return false; miss++; score.slips++; Sound.play('fall', .6); letters(words[i], typed); typed = ''; draw(); if (miss > 1) hear().catch(() => {}); return true; }
      else { if (typed.length > 13) return false; typed += k; sing(); }
      if (typed === plain[i]) { i++; const k = ends.indexOf(i); if (k >= 0) $('words').querySelector(`[data-k="${k}"]`).classList.add('used'); typed = ''; miss = 0; glow(.85 + .45 * i / all.length); const r = words[i - 1].getBoundingClientRect(); spark(r.left + r.width / 2, r.bottom, 10, .8); if (i === all.length) { busy = true; o.onStep(); finish(); } }
      draw(); return true;
    };
    await hear(); await live(done, t); type = null; ear(null); $('words').innerHTML = ''; keysOn(true, true);
  }

  /* ── the finished daydream ── */
  async function film(level, t) {
    const d = D; busyShow = true; Sound.play('phrase ' + M.phrase, .7); glow(2); spark(innerWidth / 2, innerHeight / 2, 90, 3); await live(wait(900), t); keysOn(false); cap.classList.remove('on'); ['t', 'h1', 'h2', 'h3', 'x'].forEach(drop); if (!M.friend.there.includes(level)) drop('u'); await live(wait(700), t);
    for (let n = 0; n < 2; n++) { const v = Sound.say(V(n ? 'action' : 'thing')), w = /\[(.+?)\]/.exec(d.steps[n].t)[1]; show(d.steps[n].t, d.steps[n].full, v.sec, { whole: true }); const act = ACT[w.toLowerCase()](); await live(v.done, t); await live(act, t); await live(wait(250), t); }
    { const v = Sound.say(V('whole')); show(d.whole.t, d.whole.at, v.sec); const act = WHOLE[level](); await live(v.done, t); await live(act, t); }
    { const v = Sound.say(V('thanks')); show(d.thanks.t, d.thanks.at, v.sec); face(4); hop('m', 2, 10); await live(v.done, t); }
    await live(wait(500), t); cap.classList.remove('on'); fit(); ['t', 'h1', 'h2', 'h3', 'x'].forEach(drop); o.kept(); const [back, all] = o.count(), say = news(before, back, all, o.canMake()); if (say === 'finale') { await finale(t); return; }
    await dance(level, t); Sound.music(o.tune(), .8); if (say) { $('night').classList.remove('on'); await tell(say, t, { face: 4 }); cap.classList.remove('on'); } busyShow = false; endCard();
  }
  /* The dance, about 20 seconds: everyone steps on the beat, each has a turn in front, then all together. */
  async function dance(level, t) {
    await live(Promise.race([Sound.music('whole', 1), wait(9000)]), t); $('night').classList.add('on');
    const cast = ['m', 'b', 'u'], look = { m: i => 'md' + 'abab'[i % 4], b: i => 'bd' + (1 + i % 3), u: i => friend + 'AB'[i % 2] }, high = { m: .72, b: .48, u: M.friend.dance }, spots = [6, 40, M.friend.spot || 68];
    const set = (who, spot, big = 1) => { const e = put(who, look[who](0), spot, high[who] * big); e.style.zIndex = big > 1 ? 3 : 1; return e; };
    cast.forEach((c, i) => set(c, spots[i])); birth('b'); birth('u');
    const beat = Sound.beat() * 1000, n = Math.round(20000 / beat / 4) * 4, t0 = performance.now(), part = n / 5;
    for (let i = 0; i < n; i++) {
      const p = Math.floor(i / part), first = i === Math.ceil(p * part);
      if (first) { if (p > 0 && p < 4) { const star = cast[p - 1], rest = cast.filter(c => c !== star); set(star, 37, 1.22); set(rest[0], 5, .82); set(rest[1], 74, .82); } else cast.forEach((c, j) => set(c, spots[p ? (j + 1) % 3 : j])); Sound.play('pick', .4); }
      cast.forEach((c, j) => { pose(c, look[c](i + j)); const side = (i + j) % 2 ? 1 : -1, star = p > 0 && p < 4 && cast[p - 1] === c, end = p >= 4;
        if (c === 'm' && ((star && i % 4 > 1) || (end && i % 4 === 3))) { pose('m', i % 4 === 2 ? 'mdc' : 'mdd'); if (i % 4 === 2) move('m', [{ transform: 'none' }, { transform: 'scaleX(.15)', offset: .3 }, { transform: 'scaleX(-1)', offset: .5 }, { transform: 'scaleX(-.15)', offset: .75 }, { transform: 'none' }], beat * .96); else move('m', [{ transform: 'scale(1.06,.92)' }, { transform: 'translateY(-24%) scale(1.03)', offset: .45 }, { transform: 'scale(1.05,.94)' }], beat * .96); }
        else if (star && i % 4 === 2) move(c, [{ transform: 'none' }, { transform: 'translateY(-26%) scaleX(.1)', offset: .25 }, { transform: 'translateY(-34%) scaleX(-1)', offset: .5 }, { transform: 'translateY(-20%) scaleX(.1)', offset: .75 }, { transform: 'none' }], beat * .96);
        else move(c, [{ transform: `rotate(${-side * 5}deg)` }, { transform: `translateY(${star || end ? -17 : -8}%) rotate(${side * 9}deg) scale(.97,1.04)`, offset: .45 }, { transform: `translateX(${side * 6}%) rotate(${side * 5}deg) scale(1.04,.95)`, offset: .88 }, { transform: `rotate(${side * 5}deg)` }], beat * .98); });
      if (!calm) { spark(innerWidth * (.1 + Math.random() * .8), innerHeight * (.15 + Math.random() * .4), 7); if (first) spark(innerWidth / 2, innerHeight * .5, 50, 2.4); }
      if (i === n - 1) cast.forEach(c => { const [x, y] = mid(c); spark(x, y, 40, 2); }); await live(wait(Math.max(0, t0 + (i + 1) * beat - performance.now())), t);
    }
    pose('m', 'mdd'); pose('b', 'bd3'); pose('u', friend + 'B'); await live(wait(900), t);
  }
  /* All eight are back. The whole tune once, about 42 seconds: each friend has the phrase of their own memory, in front of its place. */
  async function finale(t) {
    busyShow = true; clear(); $('night').classList.remove('on'); $('view').style.transform = ''; const everyone = Object.values(STORIES.MEMORIES).sort((a, b) => a.phrase - b.phrase), who = everyone.map(m => m.friend.id);
    await live(Promise.all([Sound.prepare('whole'), ...who.flatMap(id => [id + 'A', id + 'B']).map(n => (TRIM[n] ? trim(n, TRIM[n]) : fetched(pic(n)))), ...everyone.map(m => fetched(pic(m.room)))].map(p => Promise.resolve(p).catch(() => {}))), t);
    place('room_01', true); put('m', 'mda', 3, .7); birth('m'); await live(wait(600), t); await tell('all', t, { face: 4 }); cap.classList.remove('on'); fit();
    await live(Promise.race([Sound.music('whole', 1), wait(9000)]), t); $('night').classList.add('on'); const beat = Sound.beat() * 1000, t0 = performance.now(), row = [...who.map((id, i) => ['f' + i, id, everyone[i].friend.dance]), ['b', '', .5], ['m', '', .74]], small = .5;
    const look = (id, name, i) => (id === 'm' ? 'md' + 'abab'[i % 4] : id === 'b' ? 'bd' + (1 + i % 3) : name + 'AB'[i % 2]);
    const stand = (star, i) => { const rest = row.filter(r => r[0] !== star); row.forEach(([id, name, tall]) => { const k = rest.findIndex(r => r[0] === id), big = id === star, e = put(id, look(id, name, i), big ? 38 : 1 + k * (83 / (rest.length - 1)), big ? tall : tall * small, { up: big ? 0 : .2 + (k % 2) * .1 }); e.classList.add('back'); e.style.zIndex = big ? 3 : 1; }); };
    let shown = null; for (let i = 0; i < 64; i++) {
      const p = i >> 3, star = 'f' + p; if (i % 8 === 0) { stand(star, i); if (shown) burst(shown); shown = bubble(everyone[p].room, Math.min(innerWidth, innerHeight) * .4, innerWidth * .5, innerHeight * .24); shown.firstChild.style.objectPosition = everyone[p].look[0]; const [x, y] = mid(star); spark(x, y, 46, 2.2); Sound.play('pick', .35); }
      row.forEach(([id, name], j) => { const big = id === star, side = (i + j) % 2 ? 1 : -1; pose(id, look(id, name, i + j)); if (big && i % 8 === 6) move(id, [NONE, { transform: 'translateY(-26%) scaleX(.1)', offset: .25 }, { transform: 'translateY(-34%) scaleX(-1)', offset: .5 }, { transform: 'translateY(-20%) scaleX(.1)', offset: .75 }, NONE], beat * .96); else move(id, [{ transform: `rotate(${-side * 5}deg)` }, { transform: `translateY(${big ? -15 : -9}%) rotate(${side * 8}deg)`, offset: .45 }, { transform: `rotate(${side * 5}deg)` }], beat * .97); });
      if (!calm) spark(innerWidth * Math.random(), innerHeight * (.1 + Math.random() * .4), 6); await live(wait(Math.max(0, t0 + (i + 1) * beat - performance.now())), t);
    }
    if (shown) burst(shown); stand('m', 0); for (let i = 0; i < 4; i++) { row.forEach(([id, name], j) => { pose(id, look(id, name, i + j)); hop(id, 1, 16); const [x, y] = mid(id); spark(x, y, 12, 1.6); }); await live(wait(460), t); }
    pose('m', 'mdd'); await live(wait(900), t); Sound.music(o.tune(), .8); busyShow = false; endCard(['Every daydream has its color back!', '8つの ばしょに ぜんぶ いろが もどったよ！']);
  }
  /* Her welcome: the first time in Grimmerglen, or when she is asked for it again. About half a minute, and she says all of it. */
  async function welcome(t) {
    place('room_01', true); clear(); Sound.music(o.tune(), .6); await live(wait(400), t); const m = put('m', 'mwa', -46, .78); await live(wait(60), t); m.style.transition = 'left 1.6s linear,height .45s,bottom .45s,opacity .5s'; m.style.left = '30%'; for (let i = 0; i < 7; i++) { pose('m', i % 2 ? 'mwb' : 'mwa'); await live(wait(235), t); } m.style.transition = '';
    const s = Math.min(innerWidth, innerHeight), dreams = [], more = (list, small) => list.forEach(([i, x, y, z]) => { const b = bubble(i, s * z, innerWidth * x, innerHeight * y, { small }); dreams.push(b); const [cx, cy] = [innerWidth * x, innerHeight * y]; spark(cx, cy, 14, 1); });
    const line = async (name, f, ja, act) => { const [text, at] = LINES[name], v = Sound.say(name, {}); show(text, at, v.sec, { whole: true }); small(ja); face(f); hop('m', 1, 5); if (act) act(); await live(v.done, t); await live(wait(250), t); };
    await line('hello', 4, 'あっ、こんにちは！ わたしを みつけたのね。');
    await line('welcome', 2, 'ようこそ、グリマーグレンへ。ここは おひるのゆめが たどりつく ばしょなの。', () => more([['room_03', .84, .34, .3], ['pillow', .1, .3, .2]], false));
    await line('arrive', 1, 'どうしてかは、だれも しらない。つぎつぎと やってくるの。', () => { more([['room_08', .66, .3, .2], ['cup', .93, .48, .15]], false); setTimeout(() => { if (t === turn) more([['room_09', .13, .62, .24], ['ball', .3, .3, .12], ['room_06', .72, .6, .17]], false); }, 1700); });
    await line('name', 3, 'わたしは マリエッタ。なまえも マリエッタ、いきものの しゅるいも マリエッタ。おもしろいでしょ？');
    await line('safe', 4, 'ここには こわい ものは ないよ。たぶんね！', () => { put('b', 'booha', 78, .4); birth('b'); breathe('b'); });
    await line('words', 5, 'おひるのゆめは ぜんぶ おぼえているの。でも ときどき、ことばが ぬけおちちゃう。', () => setTimeout(() => { if (t === turn && words.length > 5) { const e = words[words.length - 4]; letters(e, e.textContent); Sound.play('fall', .5); } }, 3200));
    await line('wibble', 2, 'ことばを なくすと「wibble」って いうの。ほんとうの ことばを さがしてね！');
    await line('ask', 1, 'てつだって くれる？'); hop('b', 2, 14); met = true; dreams.forEach(burst); await live(wait(500), t);
  }
  function endCard(saved = M.saved) {
    $('said').textContent = saved[0]; $('said-ja').textContent = o.kept() ? saved[1] : 'きろく できなかったよ。もういちど ためしてね。'; $('end').classList.add('on');
    $('done').onclick = () => close('done'); $('make').hidden = !o.canMake(); $('make').onclick = () => close('make');
  }
  /* What the Daydream maker borrows (js/grimmerglen-maker.js). */
  function forMaker() {
    const row = $('end').querySelector('.row');
    return Object.assign({}, G, {
      live, tell, small, show, fit, place, clear, tears, light, sing, near, shuffle, pickOne, keysOn, turn: () => turn, busy: v => { busyShow = v; }, type: f => { type = f; }, quiet: () => clearInterval(lit),
      need: n => (TRIM[n] ? trim(n, TRIM[n]) : fetched(pic(n))),
      card: (en, ja, buttons) => new Promise(ok => { $('said').textContent = en; $('said-ja').textContent = ja; row.innerHTML = ''; cap.classList.remove('on'); $('end').classList.add('on', 'up'); buttons.forEach(([id, label, jp]) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.id2 = id; b.innerHTML = `${label}<small lang="ja">${jp}</small>`; b.onclick = () => { if (Sound.talking()) return; Sound.play('tap', .6); $('end').classList.remove('on', 'up'); fit(); ok(id); }; row.appendChild(b); }); fit(); }),
    });
  }

  /* ── the way in ── */
  async function garden(level, t) {
    place('room_01', true); clear(); Sound.music(o.tune(), .8); await live(wait(500), t); put('m', 'mda', 1, .66); birth('m');
    const s = Math.min(innerWidth, innerHeight); const float = [['pillow', .3, .32, .1], ['cup', .9, .22, .1], ['bear', .58, .26, .13], ['ball', .78, .44, .09]].map(([i, x, y, z]) => bubble(i, s * z * 1.7, innerWidth * x, innerHeight * y, { small: true }));
    await live(wait(800), t);
    if (!met) { met = true; await tell('hello', t, { face: 4 }); await tell('wibble', t); } else await tell('next', t, { face: 2 });
    const d = D; const clue = async asked => { const text = asked || !Sound.has(V('clue')); face(1); const v = Sound.say(V('clue')); if (text) show(d.clue, d.clueAt, v.sec); else { show('Listen. Where was she?'); small('よく きいて。どこに いた？'); } await live(v.done, t); };
    await clue(level === 'starter'); float.forEach(b => b.remove()); face(1);
    show(level === 'starter' ? d.clue : 'Where was she?'); small('どこに いたのかな？ えらんでね。');
    const size = Math.min(innerWidth * .2, innerHeight * .4); let ok; const found = new Promise(r => { ok = r; }); let busy = false;
    { const [mx, my] = mid('m'), top = sp.m.getBoundingClientRect(); [[.16, 14], [.2, 22], [.26, 32]].forEach(([f, z], i) => { const b = bubble('room_01', z, top.right - 6 + i * 26, top.top + 26 - i * 24); b.firstChild.style.opacity = .3; }); }
    shuffle([M, ...M.others.map(id => STORIES.MEMORIES[id])].map(x => [x.room, x.name, ...x.look])).forEach(([img, label, spot, origin], i) => { const b = bubble(img, size, innerWidth * (.45 + i * .215), innerHeight * (i % 2 ? .62 : .52), { tap: true, label }); b.dataset.place = label; Object.assign(b.firstChild.style, { objectPosition: spot, transform: 'scale(1.7)', transformOrigin: origin }); b.onclick = async () => { if (busy || Sound.talking()) return; busy = true; try { if (img === M.room) { ok(b); return; } burst(b); await tell('not-here', t, { quiet: true, face: 5 }); face(1); } catch (_) {} busy = false; }; });
    ear(async () => { if (busy) return; busy = true; try { await clue(true); } finally { busy = false; } });
    const b = await live(found, t); ear(null); Sound.play('appear', .8); el.querySelectorAll('.bub').forEach(x => { if (x !== b) x.remove(); });
    await tell('find', t, { face: 2 }); if (search) await tell('catch', t, { face: 2 }); const r = b.getBoundingClientRect(), small2 = Math.max(64, Math.min(innerWidth, innerHeight) * .13), w = $('want'); w.innerHTML = ''; const keep = bubble(M.room, small2, 0, 0); Object.assign(keep.firstChild.style, { objectPosition: M.look[0], transform: 'scale(1.7)', transformOrigin: M.look[1] }); keep.getAnimations && keep.getAnimations().forEach(a => a.cancel()); w.appendChild(keep); keep.style.opacity = 0; const q = keep.getBoundingClientRect();
    b.getAnimations && b.getAnimations().forEach(a => a.cancel()); if (!calm && b.animate) await live(b.animate([{ transform: 'none' }, { transform: `translate(${q.left + q.width / 2 - r.left - r.width / 2}px,${q.top + q.height / 2 - r.top - r.height / 2}px) scale(${q.width / r.width})` }], { duration: 900, easing: 'ease-in-out', fill: 'forwards' }).finished, t); keep.style.opacity = 1; b.remove();
  }
  /* What a small task may use (js/grimmerglen-tasks.js). Places are in room units, 1536 by 1024. */
  function stageForTask(take, ps, got, t) {
    const add = (cls, x, y, h, html) => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; e._x = x; e._y = y; e._h = h; layer.appendChild(e); pin(); return e; }; const night = document.createElement('div'); night.className = 'dark'; layer.appendChild(night);
    return {
      ps, level, walker, Sound, wait, calm, shuffle, pick: pickOne, live: p => live(p, t),
      view: () => ({ l: Math.max(0, -box.l / box.s), r: Math.min(W, (innerWidth - box.l) / box.s), t: Math.max(0, -box.t / box.s), b: Math.min(H, (innerHeight - box.t) / box.s) }),
      say(en, ja) { if (level === 'deep' || !got.size) show(en); else bar(ps, got, ja); small(ja); },
      prop: (img, x, y, h, { cls = '' } = {}) => add('prop ' + cls, x, y, h, `<img src="${pic(img)}" alt="">`), pose: (e, img) => { e.firstChild.src = pic(img); },
      word: (p, x, y, low) => add('wd' + (low ? ' low' : '') + (level === 'deep' ? ' light' : ''), x, y, 0, `<b>${level === 'deep' ? '&nbsp;' : p.bare}</b>`), sign: (text, x, y) => add('sign', x, y, 0, text),
      move: (e, x, y) => { e._x = x; e._y = y; const [l, q] = at(x, y); e.style.left = l + 'px'; e.style.top = q + 'px'; },
      take: (p, x, y, e) => take({ x, y, e, p }), spark: (x, y, n, power) => { const [l, q] = at(x, y); spark(l, q, n, power); },
      tick: fn => { ticker = fn; }, press: fn => { press = fn; }, drag: on => { drag = on; }, dark: on => { el.classList.toggle('lights-out', on); },
      canvas(v, k) { const c = document.createElement('canvas'), [l, q] = at(v.l, v.t); c.className = 'mist'; c.width = Math.round((v.r - v.l) * k); c.height = Math.round((v.b - v.t) * k); Object.assign(c.style, { left: l + 'px', top: q + 'px', width: (v.r - v.l) * box.s + 'px', height: (v.b - v.t) * box.s + 'px' }); layer.appendChild(c); return c; }, camera: on => { frozen = !on; }, floor: y => { floor = y; },
      halo: (n, beat) => { boo.style.filter = n ? `drop-shadow(0 0 ${6 + n * 14 + beat * 26}px rgba(255,205,80,${Math.min(1, .25 + n * .75)}))` : ''; },
    };
  }
  /* ── Booha looks for the one place without color ── */
  async function travel(level, t) {
    const end = M.room, ps = search || task ? pieces() : [], got = new Set(), hunt = search, spot = {}; let ok, fail, late = 0; const done = new Promise((resolve, reject) => { ok = resolve; fail = reject; });
    if (hunt) { const mixed = shuffle(ps), rooms = hide(ps.length - 1, end); mixed.forEach((p, i) => { spot[i < rooms.length ? rooms[i] : end] = { p, at: null }; }); }
    const left = () => ps.length - got.size, note = () => (left() > 1 ? `あと ${left()}つ。いろんな ばしょを さがそう。` : 'さいごの ひとつは、いろの ない ばしょに あるよ。');
    walkOn('room_01', 768, 640); const [x, y] = at(768, 640); spark(x, y, 40, 1.4); Sound.play('appear', .5); hop('m', 2, 8);
    if (hunt) bar(ps, got, note()); else { show('Find the place with no color.'); small('いろの ない ばしょを さがそう。タップで すすむよ。'); }
    const goal = () => { const r = Object.keys(spot).filter(k => k !== end || left() === 1); return r.length ? r.sort((a, b) => far(here, a) - far(here, b))[0] : end; };
    const help = () => { clearTimeout(late); late = setTimeout(() => { if (t !== turn || !walker.on || here === 'empty') return; const g = goal(); if (g !== here) drawWays(wayTo(g)); }, 9000); };
    const lay = () => { const h = spot[here]; if (!h) return; const e = document.createElement('div'); e.className = 'wd'; e.innerHTML = '<b></b>'; e.firstChild.textContent = h.p.bare; h.at = nook(); [e._x, e._y] = h.at; e.onclick = ev => { ev.stopPropagation(); walker.to = [e._x, e._y]; walker.word = true; }; layer.appendChild(e); items.push({ x: e._x, y: e._y, e, p: h.p }); pin(); };
    const comes = async () => {                    // she walks in while she says it; Booha makes room
      if (at(walker.x, 0)[0] < innerWidth * .5) walker.to = [(innerWidth * .66 - box.l) / box.s, Math.min(walker.y, 640)];
      const m = put('m', 'mwa', -46, .78); await live(wait(60), t); m.style.transition = 'left 2.2s linear,height .45s,bottom .45s,opacity .5s'; m.style.left = '3%'; const v = Sound.say('follow'); for (let i = 0; i < 9; i++) { pose('m', i % 2 ? 'mwb' : 'mwa'); move('m', [{ transform: 'none' }, { transform: 'translateY(-4%) rotate(2deg)' }, { transform: 'none' }], 240); await live(wait(245), t); } m.style.transition = ''; face(1); breathe('m'); await live(v.done, t); };
    let walkIn = null;
    const take = i => { got.add(i.p.k); const r = i.e.getBoundingClientRect(); spark(r.left + r.width / 2, r.top + r.height / 2, 30, 1.3); Sound.play('pick', .8); i.e.remove(); if (level === 'deep') return; bar(ps, got, task || !left() ? '' : note()); const e = cap.querySelector(`[data-k="${i.p.k}"]`), q = e.getBoundingClientRect(); if (!calm && i.e.animate) { const f = i.e.cloneNode(true); f.style.zIndex = 12; $('room').appendChild(f); f.style.left = r.left + r.width / 2 + 'px'; f.style.top = r.top + r.height / 2 + 'px'; e.style.opacity = 0; f.animate([{ transform: 'translate(-50%,-50%)' }, { transform: `translate(calc(-50% + ${q.left + q.width / 2 - r.left - r.width / 2}px),calc(-50% + ${q.top + q.height / 2 - r.top - r.height / 2}px))` }], { duration: 650, easing: 'ease-in-out', fill: 'forwards' }); setTimeout(() => { f.remove(); e.style.opacity = 1; spark(q.left + q.width / 2, q.top + q.height / 2, 14, .8); }, 650); } };
    onItem = i => { delete spot[here]; take(i); if (left()) help(); else { clearTimeout(late); ok(); } };
    onRoom = r => {
      if (sp.m) drop('m'); layer.querySelectorAll('.wd').forEach(e => e.remove()); items = []; help();
      if (r !== end) { lay(); if (hunt) bar(ps, got, note()); return; }
      if (hunt && left() > 1) { cap.querySelector('small').textContent = `いろが ない！ さきに ほかの ことばを さがそう。あと ${left()}つ。`; fit(); return; }
      clearTimeout(late); layer.querySelectorAll('.way').forEach(e => e.remove()); WAYS.empty = {}; here = 'empty'; $('want').innerHTML = ''; if (task) { Sound.music('bed', .4); frozen = tasking = true; clearInterval(lit); Promise.resolve().then(() => task(stageForTask(take, ps, got, t))).then(() => { frozen = tasking = false; Sound.music('bed', .9); walkIn = comes(); walkIn.catch(() => {}); ok(); }).catch(fail); return; }
      Sound.music('bed', .9); if (hunt) { spot.empty = spot[end]; lay(); } walkIn = comes(); walkIn.catch(() => {}); if (!hunt) ok();
    };
    help(); await live(done, t); onRoom = onItem = null; await live(walkIn, t); await live(wait(hunt ? 650 : 200), t);
    if (hunt || (task && level !== 'deep')) { const w = D.whole, v = Sound.say(V('whole')); show(w.t, w.at, v.sec); await live(v.done, t); await live(wait(300), t); face(5); Sound.play('fall', .8); words.forEach(e => { letters(e, e.textContent); e.style.visibility = 'hidden'; }); await live(wait(1100), t); }      // and she has lost it again
    const [bx] = at(walker.x, walker.y); walkOff(); put('b', 'booha', Math.min(84, Math.max(50, bx / innerWidth * 100)), .36); await live(wait(40), t); put('b', 'booha', 84, .36); breathe('b'); if (M.friend.there.includes(level)) { comeIn(); await live(wait(600), t); }
  }

  /* ── from the first word to the last ── */
  function close(how) {
    if (over) return; over = true; turn++; cancel(); heard.forEach(([type, fn]) => root.removeEventListener(type, fn)); clearInterval(lit); try { Sound.tidy(o.tune()); } catch (error) { console.warn('[grimmerglen] audio cleanup failed:', error); }
    el.classList.add('going'); setTimeout(() => el.remove(), 450); finish(how);
  }
  $('back').onclick = () => { if (busyShow || Sound.talking()) return; close('left'); };
  async function run() {
    const mine = n => { const who = /^([a-z]+)[12AB]$/.exec(n); return !who || ![...DANCERS, 'bryan'].includes(who[1]) || M.cast.includes(who[1]); };      // only the friends of this memory
    const t = turn, K = o.maker && forMaker(), hers = Sound.load(memory, level).catch(() => false), loads = [...Object.keys(TRIM).filter(mine).map(n => trim(n, TRIM[n])), ...Object.keys(FILES).filter(n => mine(n) && !/^(room_(0[2-9]|1)|p_)/.test(n)).map(n => fetched(FILES[n])), fetched(pic(M.room)), ...(o.finale ? [Sound.prepare('whole')] : []), ...(o.maker ? [root.GrimmerglenMaker.ready(K)] : [])];
    let ready = false, voice = true; try { await Promise.race([Promise.all(loads), wait(30000).then(() => { throw new Error('too slow'); })]); voice = await Promise.race([hers, wait(12000).then(() => false)]); ready = true; } catch (e) { console.warn('[grimmerglen] the daydream did not load:', e && e.message); }
    if (over) return; if (!ready) { $('veil').firstChild.innerHTML = 'The daydream did not come. Try again later!<small lang="ja">おひるのゆめが こなかったよ。あとで もういちど ためしてね。</small>'; await wait(3200); close('failed'); return; }
    if (!voice && !o.maker) { $('veil').firstChild.innerHTML = 'No voice right now. Read her words!<small lang="ja">いまは こえが でないよ。もじを よんでね。</small>'; await wait(2600); if (over) return; }
    await live(Sound.awake(), t); $('boo').firstChild.src = pic('booha'); $('veil').classList.add('off'); setTimeout(() => { $('veil').hidden = true; }, 600);
    const score = { first: 0, silly: 0, pops: 0, hints: 0, slips: 0, told: {} };
    try {
      if (o.welcome) { await welcome(t); close('done'); return; }
      if (o.finale) { met = true; await finale(t); return; }
      if (o.maker) { met = true; Sound.music('bed', .6); close(await root.GrimmerglenMaker.run(K, t, o.maker)); return; }
      if (from) await again_(t); else await garden(level, t);
      await travel(level, t); if (from) glow(from > 1 ? .85 : .5, .45, .55);
      for (let n = from; n < 2; n++) { await lostWord(level, n, t, score); }
      if (level === 'starter') await order(level, t, score); else await byEar(level, t, score);
      await film(level, t);
    } catch (e) { if (e !== 'gone') { console.error(e); close('failed'); } }
  }
  async function again_(t) {                      // he left in the middle: the place is known already
    place('room_01', true); Sound.music(o.tune(), .8); await live(wait(500), t); put('m', 'mda', 1, .66); birth('m'); await live(wait(500), t); await tell('back', t, { face: 4 }); cap.classList.remove('on');
  }
  listen('resize', () => { fit(); pin(); }); fit(); place('room_01', true);
  if (o.look) o.look(() => ({ here, missing: cap.querySelectorAll('.slot:not(.done)').length, task: tasking, hold: !!press, bx: at(walker.x, walker.y), words: layer.querySelectorAll('.wd').length, still: !!layer.querySelector('.nap.still'), walking: walker.on, items: items.map(i => at(i.x, i.y)), typing: !!type, talking: Sound.talking(), WAYS }));
  requestAnimationFrame(frame); run().catch(error => { if (error !== 'gone') { console.error('[grimmerglen] daydream failed:', error); close('failed'); } });
  }
  root.GrimmerglenDaydream = Object.freeze({ has, play, news });
})(typeof window !== 'undefined' ? window : globalThis);
