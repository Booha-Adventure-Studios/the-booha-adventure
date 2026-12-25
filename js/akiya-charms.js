/* ============================================================
   Akiya charms: the prizes
   js/akiya-charms.js

   Twelve small odd things from the house. The first escape each week wins
   one the student does not have yet; after all twelve, a second copy of the
   one they have fewest of. They are permanent: { [id]: { n, at } } in the
   student's save at akiya.charms. Like the oddities, the shelf shows only
   what is owned and never a total.

   Used by akiya.html (title screen, front door) and adventure-profile.html.
   A new charm is a picture in assets/img/akiya/charms/ and a line in LIST.
   `sound` is optional: akiya.js lends its own (js/akiya-sound.js).
   ============================================================ */
(function (root) {
  'use strict';

  const LIST = [
    { id: 'bell', jp: 'おとの しない すず', en: 'The Bell With No Sound', lineJp: 'ならすと、みんな しずかに なる。', line: 'Ring it, and everything goes quiet.' },
    { id: 'geta', jp: 'かたほうの げた', en: 'One Geta', lineJp: 'もう かたほうは、まだ あるいている。', line: 'The other one is still walking.' },
    { id: 'comb', jp: 'にんぎょうの くし', en: "The Doll's Comb", lineJp: 'かみのけが、また ふえている。', line: 'There is a new hair in it again.' },
    { id: 'beanbag', jp: 'おてだま', en: 'Beanbag', lineJp: 'なかで、なにかが うごいた。', line: 'Something moved inside.' },
    { id: 'daruma', jp: 'かためだるま', en: 'One-Eyed Daruma', lineJp: 'しろい めが、きみを みている。', line: 'The white eye is watching you.' },
    { id: 'marble', jp: 'くもった ビーだま', en: 'Cloudy Marble', lineJp: 'なかの へやに、だれか いる？', line: 'Is someone in the little room?' },
    { id: 'bulb', jp: 'きれた でんきゅう', en: 'Dead Light Bulb', lineJp: 'さわらないで いると、ひかる。', line: 'It lights up if you leave it alone.' },
    { id: 'thread', jp: 'あかい いと', en: 'Red Thread', lineJp: 'だれかが、ひっぱっている。', line: 'Someone is pulling the other end.' },
    { id: 'cup', jp: 'なおした さかずき', en: 'Mended Cup', lineJp: 'まだ、あたたかい。', line: 'It is still warm.' },
    { id: 'crane', jp: 'くろい おりづる', en: 'Black Paper Crane', lineJp: 'さっきと、むきが ちがう。', line: 'It was facing the other way.' },
    { id: 'doorpull', jp: 'ふすまの ひきて', en: 'Door Pull', lineJp: 'いえの どの とびらにも あわない。', line: 'It fits no door in the house.' },
    { id: 'house', jp: 'ちいさな いえ', en: 'Tiny House', lineJp: 'だれかが、いる。', line: 'Someone is home.' },
  ];
  const find = id => LIST.find(c => c.id === id) || null;
  const src = id => `assets/img/akiya/charms/${id}.webp`;

  /* ── What the student has ───────────────────────────────── */
  let pretend = null;                                    // test mode keeps its own
  function clean(saved) {
    const out = {};
    if (saved && typeof saved === 'object') LIST.forEach(c => {
      const n = Math.floor(Number(saved[c.id] && saved[c.id].n));
      if (n > 0) out[c.id] = { n, at: Number(saved[c.id].at) || 0 };
    });
    return out;
  }
  function owned() {
    if (pretend) return pretend;
    try { const data = root.BoohaAdventure.save.load(); return clean(data.akiya && data.akiya.charms); } catch (_) { return {}; }
  }
  // Puts one in this save object. The caller saves it.
  function addTo(data, id, at) {
    if (!find(id)) return;
    const box = data.akiya && typeof data.akiya === 'object' && !Array.isArray(data.akiya) ? data.akiya : (data.akiya = {});
    box.charms = clean(box.charms);
    const had = box.charms[id];
    box.charms[id] = { n: (had ? had.n : 0) + 1, at: had ? had.at : at };
  }
  function next(have, rng = Math.random) {
    const least = Math.min(...LIST.map(c => (have[c.id] ? have[c.id].n : 0)));
    const open = LIST.filter(c => (have[c.id] ? have[c.id].n : 0) === least);
    return open[Math.floor(rng() * open.length)].id;
  }

  /* ── The shelf ──────────────────────────────────────────── */
  const el = (tag, cls, text) => { const e = root.document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  // Fills `host` with the charms they have. Returns how many kinds.
  function shelf(host) {
    const have = owned(), mine = LIST.filter(c => have[c.id]);
    host.textContent = '';
    mine.forEach((c, i) => {
      const b = el('button', 'akc-hang'); b.type = 'button';
      b.setAttribute('aria-label', `${c.jp} / ${c.en}`);
      b.style.animationDelay = `${-(i * 0.73) % 4}s`;
      const img = el('img'); img.src = src(c.id); img.alt = ''; img.width = 88; img.height = 88; img.decoding = 'async';
      b.appendChild(img);
      if (have[c.id].n > 1) b.appendChild(el('span', 'akc-copies', `×${have[c.id].n}`));
      b.addEventListener('click', () => open(c.id));
      host.appendChild(b);
    });
    return mine.length;
  }

  /* ── Up close ───────────────────────────────────────────── */
  let view = null, back = null, timers = [];
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));
  const play = (name, o) => { if (api.sound) api.sound(name, o); };
  const CALM = !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);

  // What is wrong with each one. `fig` is the hanging picture.
  const ODD = {
    bell: () => play('hush'),
    geta() { for (let i = 0; i < 6; i++) later(() => play('board', { pan: -0.9 + i * 0.36, level: 1.3, far: 0.25 }), 900 + i * 480); },
    comb(fig) { later(() => fig.classList.add('is-odd'), 1200); },
    beanbag(fig) { const twitch = () => { fig.classList.remove('is-odd'); void fig.offsetWidth; fig.classList.add('is-odd'); play('paper'); later(twitch, 3000 + Math.random() * 3500); }; later(twitch, 1700); },
    daruma(fig, layer) {
      later(() => fig.classList.add('is-odd'), 900);
      const look = e => {
        const r = layer.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
        const far = Math.hypot(e.clientX - x, e.clientY - y) || 1, step = Math.min(1, far / 90);
        layer.style.setProperty('--lx', `${(e.clientX - x) / far * step * 34}%`); layer.style.setProperty('--ly', `${(e.clientY - y) / far * step * 34}%`);
      };
      view.onpointermove = look; view.onpointerdown = look;
    },
    marble(fig) { const come = () => later(() => fig.classList.add('is-odd'), 2600); come(); fig.onpointerdown = () => { fig.classList.remove('is-odd'); come(); }; },
    bulb(fig) { const wait = () => later(() => { fig.classList.add('is-odd'); play('lampout'); }, 2400); wait(); fig.onpointerdown = () => { if (fig.classList.contains('is-odd')) { fig.classList.remove('is-odd'); play('lampout'); wait(); } }; },
    thread(fig) { const pull = () => { fig.classList.remove('is-odd'); void fig.offsetWidth; fig.classList.add('is-odd'); play('creak', { level: 0.5 }); later(pull, 3400 + Math.random() * 3000); }; later(pull, 1500); },
    cup(fig) { later(() => { fig.classList.add('is-odd'); play('breath', { level: 0.8 }); }, 1100); },
    crane(fig) { if (Math.random() < 0.5) fig.classList.add('is-odd'); fig.onpointerdown = () => { fig.classList.toggle('is-odd'); play('paper'); }; },
    doorpull() { later(() => play('knock', { far: 0.3 }), 1700); },
    house(fig) { const out = () => { fig.classList.add('is-odd'); play('lampout'); later(() => { fig.classList.remove('is-odd'); later(out, 4200 + Math.random() * 4000); }, 1500); }; later(out, 3200); },
  };

  function open(id) {
    const c = find(id), have = owned();
    if (!c || !have[id]) return;
    if (!view) {
      back = root.document.activeElement;
      view = el('section', 'akc-view'); view.setAttribute('role', 'dialog'); view.setAttribute('aria-modal', 'true'); view.setAttribute('aria-labelledby', 'akc-name');
      root.document.body.appendChild(view);
      root.document.addEventListener('keydown', keys, true);
    }
    timers.forEach(clearTimeout); timers = [];
    view.onpointermove = null; view.onpointerdown = null;
    view.textContent = '';
    const fig = el('div', `akc-fig akc-${id}`), img = el('img'); img.src = src(id); img.alt = ''; img.draggable = false;
    const layer = el('i', 'akc-odd');
    fig.append(img, layer);
    const name = el('p', 'akc-name'); name.id = 'akc-name'; name.lang = 'ja'; name.textContent = c.jp;
    const en = el('small', '', c.en); en.lang = 'en'; name.appendChild(en);
    const line = el('p', 'akc-line'); line.lang = 'ja'; line.textContent = c.lineJp;
    const lineEn = el('small', '', c.line); lineEn.lang = 'en'; line.appendChild(lineEn);
    const nav = el('div', 'akc-nav'), mine = LIST.filter(o => have[o.id]);
    const button = (text, label, fn, cls) => { const b = el('button', cls || 'akc-step', text); b.type = 'button'; b.setAttribute('aria-label', label); b.addEventListener('click', fn); nav.appendChild(b); return b; };
    const step = d => open(mine[(mine.findIndex(o => o.id === id) + d + mine.length) % mine.length].id);
    if (mine.length > 1) button('‹', 'まえ / Previous', () => step(-1));
    const close = button('とじる', 'とじる / Close', shut, 'akc-close');
    if (mine.length > 1) button('›', 'つぎ / Next', () => step(1));
    const words = el('div', 'akc-words'); words.append(name, line, nav);
    view.append(fig, words);
    close.focus({ preventScroll: true });
    if (!CALM || ['daruma', 'crane', 'bell'].includes(id)) ODD[id](fig, layer);
  }
  function shut() {
    if (!view) return;
    timers.forEach(clearTimeout); timers = [];
    root.document.removeEventListener('keydown', keys, true);
    view.remove(); view = null;
    if (back && back.focus && back.isConnected) back.focus({ preventScroll: true });
    back = null;
  }
  function keys(e) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shut(); }
    if (e.key === 'Tab' && view) {                         // stay inside
      const all = [...view.querySelectorAll('button')], i = all.indexOf(root.document.activeElement);
      e.preventDefault(); all[(i + (e.shiftKey ? -1 : 1) + all.length) % all.length].focus();
    }
  }

  // The profile: a section that stays hidden until the first charm.
  function profile() {
    const section = root.document.getElementById('akiya-charms');
    if (!section) return;
    const draw = () => {
      const n = shelf(root.document.getElementById('akiya-charms-shelf'));
      section.hidden = !n;
      root.document.getElementById('akiya-charms-count').textContent = `${n}こ みつけた`;
    };
    draw();
    root.document.addEventListener('booha:saved', draw);
  }

  const api = { LIST, find, src, owned, addTo, next, shelf, open, shut, sound: null, pretend(map) { pretend = map; } };
  root.BoohaAkiyaCharms = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root.document && root.document.getElementById) {
    if (root.BOOHA_READY) profile();
    else root.document.addEventListener('booha:ready', profile, { once: true });
  }
})(typeof window !== 'undefined' ? window : globalThis);
