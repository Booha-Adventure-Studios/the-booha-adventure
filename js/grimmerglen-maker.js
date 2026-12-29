/* The Daydream maker in Grimmerglen: the player says who, what and where in English, and it happens.
     "Columbus danced in the library."
   Dream bubbles float in rooms 10 to 15; each keeps one daydream for the week. Marietta has every word recorded
   (maker/<who>-<did>.mp3 and maker/where-<place>.mp3), so all 1,260 daydreams can be heard.
   Starter sees the word and types it. Case sees "fly" and types "flew". Deep sees Japanese and types that, and "in the library".
     GrimmerglenMaker.run(K, t, o)   the play; K: what js/grimmerglen-daydream.js lends it
                       o: { room, saved: { w, d, p } to see one again, destination() -> proposed bubble and saved dream, keep({ w, d, p }, destination) -> the bubble's room or null }
     .bubble(stage, room or null, saved, tap)   the bubble in the garden
     .ROOMS   .free(kept) -> the bubble for a new one   .text({ w, d, p }) */
(function (root) {
  'use strict';
  const ROOMS = ['10', '11', '12', '13', '14', '15'].map(n => 'room_' + n), HOME = 'assets/img/grimmerglen/', NONE = { transform: 'none' };
  // id: the name on the screen, how tall
  const WHO = { booha: ['Booha', .56], marietta: ['I', .8], columbus: ['Columbus', .66], uhibon: ['Uhibon', .92], october: ['October', .96], jamariko: ['Jamariko', .76], chillicothe: ['Chillicothe', .96], gorogui: ['Gorogui', .92], takachika: ['Takachika', .94] };
  // the past: the verb, Japanese, Japanese in the past, what people often write
  const DID = {
    danced: ['dance', 'おどる', 'おどった', []], slept: ['sleep', 'ねむる', 'ねむった', ['sleeped']], jumped: ['jump', 'ジャンプする', 'ジャンプした', []], flew: ['fly', 'そらを とぶ', 'そらを とんだ', ['flyed', 'flied']], laughed: ['laugh', 'わらう', 'わらった', []],
    cried: ['cry', 'なく', 'ないた', ['cryed']], hid: ['hide', 'かくれる', 'かくれた', ['hided', 'hidden']], sang: ['sing', 'うたう', 'うたった', ['singed', 'sung']], ran: ['run', 'はしる', 'はしった', ['runned', 'runed']], grew: ['grow', 'おおきく なる', 'おおきく なった', ['growed', 'grown']] };
  // the place: what Marietta says, Japanese, other ways to say it, what falls from the sky there
  const WHERE = {
    '02': ['under the flags', 'はたの した', ['by the flags', 'near the flags'], 'flag'], '03': ['at the station', 'えき', ['in the station'], 'ticket'], '04': ['on the sofa', 'ソファー', ['by the sofa', 'near the sofa'], 'pillow'], '05': ['at school', 'がっこう', ['in school', 'at the school', 'in the school'], 'backpack'],
    '06': ['in the library', 'としょかん', ['at the library'], 'book'], '07': ['with the teddy bears', 'くまたちと いっしょ', ['by the teddy bears', 'near the teddy bears'], 'bear'], '08': ['at the cafe', 'カフェ', ['in the cafe'], 'cup'], '09': ['at the playground', 'あそびば', ['in the playground', 'on the playground'], 'ball'],
    10: ['by the clocks', 'とけいの そば', ['near the clocks', 'next to the clocks'], 'clock'], 11: ['in the gazebo', 'あずまや', ['at the gazebo', 'under the gazebo'], 'flower'], 12: ['on the stage', 'ステージの うえ', ['at the stage'], 'star'], 13: ['at the post office', 'ゆうびんきょく', ['in the post office'], 'letter'],
    14: ['in the flowers', 'はなの なか', ['by the flowers', 'near the flowers', 'with the flowers'], 'flower'], 15: ['in the candy garden', 'おかしの にわ', ['at the candy garden'], 'candy'] };
  const places = () => Object.keys(WHERE).sort(), text = s => `${WHO[s.w][0]} ${s.d} ${WHERE[s.p][0]}.`, good = s => !!(s && WHO[s.w] && DID[s.d] && WHERE[s.p]);
  const free = kept => ROOMS.find(r => !good(kept[r])) || ROOMS.slice().sort((a, b) => (kept[a].n || 0) - (kept[b].n || 0))[0];      // all six full: the oldest floats away
  const still = w => (w === 'booha' ? 'booha' : w === 'marietta' ? 'm1' : w + '1'), step = (w, i) => (w === 'booha' ? 'bd' + (1 + i % 3) : w === 'marietta' ? 'md' + 'abcd'[i % 4] : w + 'AB'[i % 2]);

  /* ── what they do. s is the one in the daydream ── */
  const ACT = {
    async danced({ K, w, play }) { const beat = K.Sound.beat() * 500; for (let i = 0; i < 12; i++) { K.pose('s', step(w, i >> 1)); const side = i % 2 ? 1 : -1; if (i === 6) K.move('s', [NONE, { transform: 'translateY(-24%) scaleX(.1)', offset: .25 }, { transform: 'translateY(-30%) scaleX(-1)', offset: .5 }, { transform: 'translateY(-18%) scaleX(.1)', offset: .75 }, NONE], beat * 1.9); else if (i !== 7) K.move('s', [{ transform: `rotate(${-side * 5}deg)` }, { transform: `translateY(-13%) rotate(${side * 8}deg)`, offset: .45 }, { transform: `rotate(${side * 5}deg)` }], beat * .96); if (i % 4 === 0) { play('n' + (i / 2) % 8, .4); const [x, y] = K.mid('s'); K.spark(x, y, 16, 1.4); } await K.wait(beat); } },
    async slept({ K, w, play, float }) {
      if (w === 'chillicothe') K.pose('s', 'chilliSleep'); K.$('eve').animate([{ opacity: 0 }, { opacity: .7, offset: .25 }, { opacity: .7, offset: .8 }, { opacity: 0 }], 4600); setTimeout(() => play('snore', .5), 900);
      const lie = w === 'chillicothe' ? 'translateX(-14%) scale(.6)' : w === 'jamariko' ? 'translateY(-2%) rotate(-9deg)' : 'translate(6%,-22%) rotate(82deg)', [x, y] = K.mid('s'); [0, 1, 2].forEach(i => setTimeout(() => float('Z', x + 60 + i * 26, y - 10, 1 + i * .3), 1000 + i * 700));
      await K.move('s', [NONE, { transform: lie, offset: .15 }, { transform: lie + ' scale(1.05,.96)', offset: .35 }, { transform: lie, offset: .5 }, { transform: lie + ' scale(1.05,.96)', offset: .68 }, { transform: lie, offset: .86 }, NONE], 4600);
    },
    async jumped({ K, w, play }) { for (let i = 0; i < 4; i++) { play('step', .4); K.pose('s', step(w, i)); await K.move('s', [{ transform: 'scale(1.12,.84)' }, { transform: `translateY(${-34 - i * 12}%) scale(.95,1.06)`, offset: .48, easing: 'ease-in' }, { transform: 'scale(1.1,.86)' }], 720, { easing: 'ease-out' }); const [x] = K.mid('s'); K.spark(x, innerHeight * .9, 10, 1); } },
    async flew({ K, w, play, travel }) { K.pose('s', step(w, 0)); play('step', .8); setTimeout(() => play('step', .6), 1500); const trail = setInterval(() => { if (K.sp.s) { const [x, y] = K.mid('s'); K.spark(x, y, 5, .8); } }, 90); K.move('s', [NONE, { transform: 'rotate(-16deg)', offset: .2 }, { transform: 'rotate(14deg)', offset: .5 }, { transform: 'rotate(-12deg)', offset: .8 }, NONE], 4200); await travel([[0, 0], [16, -22], [30, -34], [2, -26], [-26, -36], [-12, -16], [0, 0]], 4200); clearInterval(trail); },
    async laughed({ K, w, play, float }) { K.pose('s', w === 'marietta' ? 'm3' : step(w, 0)); const [x, y] = K.mid('s'); for (let i = 0; i < 4; i++) { play('tap', .5); float('Ha!', x + (i % 2 ? 70 : -90), y - 70 - i * 12, 1 + i * .12); await K.move('s', [{ transform: 'rotate(-4deg)' }, { transform: 'translateY(-6%) rotate(4deg) scale(1.03,.97)' }, { transform: 'rotate(-4deg)' }], 230, { iterations: 3 }); } },
    async cried({ K, w, play, tear }) { K.pose('s', w === 'marietta' ? 'm5' : still(w)); for (let i = 0; i < 4; i++) { const r = K.sp.s.getBoundingClientRect(); for (let j = 0; j < 6; j++) setTimeout(() => tear(r.left + r.width * (j % 2 ? .6 : .4), r.top + r.height * (WHO[w][1] > .85 ? .13 : .3), j % 2 ? 1 : -1), j * 130); play('drip', .5); await K.move('s', [NONE, { transform: 'translateX(-1.5%) scale(1.02,.97)' }, { transform: 'translateX(1.5%)' }, NONE], 420, { iterations: 2 }); } },
    async hid({ K, thing, play }) {
      const e = K.put('x', thing, 0, .64), s = K.sp.s.getBoundingClientRect(); e.style.transition = 'none'; e.style.zIndex = 4; e.style.left = (s.left + s.width / 2 - e.getBoundingClientRect().width / 2) / innerWidth * 100 + '%'; const low = 'scale(.5)'; await K.birth('x'); play('step', .5);
      await K.move('s', [NONE, { transform: low, offset: .12 }, { transform: low, offset: .3 }, { transform: 'translateX(-62%) rotate(-14deg) ' + low, offset: .38 }, { transform: 'translateX(-62%) rotate(-14deg) ' + low, offset: .5 }, { transform: low, offset: .56 }, { transform: 'translateX(62%) rotate(14deg) ' + low, offset: .66 }, { transform: 'translateX(62%) rotate(14deg) ' + low, offset: .78 }, { transform: low, offset: .85 }, { transform: 'translateY(-30%)', offset: .94 }, NONE], 4300); K.drop('x');
    },
    async sang({ K, w, play, float, quiet }) { if (!quiet) play('phrase ' + (K.level === 'deep' ? 5 : K.level === 'case' ? 1 : 0), .8); const [x, y] = K.mid('s'); for (let i = 0; i < 8; i++) { K.pose('s', step(w, i >> 1)); float(i % 3 ? '♪' : '♫', x + (i % 2 ? 60 : -60) + Math.random() * 40, y - 60, 1.1); await K.move('s', [{ transform: `rotate(${i % 2 ? 5 : -5}deg)` }, { transform: 'translateY(-5%) scale(.98,1.03)' }, { transform: `rotate(${i % 2 ? -5 : 5}deg)` }], 500); } },
    async ran({ K, w, play, travel }) { const bob = K.move('s', [{ transform: 'rotate(6deg)' }, { transform: 'translateY(-9%) rotate(10deg)' }, { transform: 'rotate(6deg)' }], 260, { iterations: 13 }); let i = 0; const run = setInterval(() => { K.pose('s', step(w, i++)); if (K.sp.s) { const r = K.sp.s.getBoundingClientRect(); K.spark(r.left + r.width * .3, r.bottom - 8, 4, .7); if (i % 2) play('tok', .25); } }, 260); await travel([[0, 0], [75, 0]], 1050, 'ease-in'); await travel([[-75, 0], [75, 0]], 1250, 'linear'); await travel([[-75, 0], [0, 0]], 1050, 'ease-out'); clearInterval(run); await bob; },
    async grew({ K, w, play }) { const top = Math.min(1.8, 1.14 / WHO[w][1]), f = [.3, .3 + (top - .3) * .22, .3 + (top - .3) * .46, .3 + (top - .3) * .72, top]; play('pop', .4); await K.move('s', [NONE, { transform: 'scale(.3)' }], 450, { fill: 'forwards' }); await K.wait(250); for (let i = 1; i < f.length; i++) { play('n' + i * 2 % 8, .8); const [x, y] = K.mid('s'); K.spark(x, y, 26, 1.6 + i * .3); await K.move('s', [{ transform: `scale(${f[i - 1]})` }, { transform: `scale(${f[i] * 1.08},${f[i] * .94})`, offset: .6 }, { transform: `scale(${f[i]})` }], 520, { fill: 'forwards' }); if (K.sp.b) K.hop('b', 1, 14); } await K.wait(900); play('fall', .4); await K.move('s', [{ transform: `scale(${top})` }, { transform: 'scale(.94,1.05)', offset: .8 }, NONE], 700, { fill: 'forwards' }); },
  };

  const ready = K => Promise.all([...Object.keys(WHO).filter(w => !['booha', 'marietta'].includes(w)).map(w => K.need(w + '1')), ...places().map(p => K.need('p_' + p))]);
  let opened = false;                              // she asks once, not every time

  async function run(K, t, o) {
    const { $, Sound, live, wait } = K, level = K.level, el = $('room'), quietly = () => {};
    const float = (txt, x, y, size = 1) => { const e = document.createElement('span'); e.className = 'mk-up'; e.textContent = txt; e.style.left = x + 'px'; e.style.top = y + 'px'; e.style.fontSize = size * Math.max(26, K.sp.s ? K.sp.s.offsetHeight * .13 : 30) + 'px'; el.appendChild(e); setTimeout(() => e.remove(), 1700); };
    const tear = (x, y, side) => { const e = document.createElement('span'), far = side * (30 + Math.random() * 50); e.className = 'mk-tear'; e.style.left = x + 'px'; e.style.top = y + 'px'; el.appendChild(e); if (e.animate) e.animate([{ transform: 'scale(.3)', opacity: 0 }, { transform: `translate(${far * .5}px,-24px)`, opacity: 1, offset: .25 }, { transform: `translate(${far}px,${innerHeight * .28}px)`, opacity: .9 }], { duration: 900, easing: 'ease-in', fill: 'forwards' }); setTimeout(() => e.remove(), 900); };
    const travel = (way, ms, easing = 'ease-in-out') => { const e = K.sp.s; if (!e || !e.animate) return wait(ms); return e.animate(way.map(([x, y]) => ({ transform: `translate(${x}vw,${y * .8}vh)` })), { duration: ms, easing }).finished.catch(() => {}); };
    const act = async (s, quiet) => { if (!K.sp.s) return; if (K.calm) {
      const picture = s.d === 'slept' && s.w === 'chillicothe' ? 'chilliSleep' : s.d === 'cried' && s.w === 'marietta' ? 'm5' : s.d === 'laughed' && s.w === 'marietta' ? 'm3' : step(s.w, 0);
      K.pose('s', picture);
      const sprite = K.sp.s.querySelector('img');
      const transforms = { slept: s.w === 'chillicothe' ? 'scale(.7)' : 'rotate(75deg)', jumped: 'translateY(-20%)', flew: 'translateY(-35%)', hid: 'scale(.5)', grew: 'scale(1.15)' };
      sprite.style.transform = transforms[s.d] || '';
      await wait(700); sprite.style.transform = ''; K.pose('s', still(s.w)); return;
    } await ACT[s.d]({ K, w: s.w, thing: s.p && ['pillow', 'backpack', 'book', 'bear', 'cup', 'ball'].includes(WHERE[s.p][3]) ? WHERE[s.p][3] : s.hide, float, tear, travel, quiet, play: quiet ? quietly : (n, v) => Sound.play(n, v) }); if (K.sp.s) { K.pose('s', still(s.w)); } };
    const watchers = w => { if (w !== 'marietta') { K.put('m', 'm1', 1, .74); K.breathe('m'); } else if (K.sp.m) K.drop('m'); if (w !== 'booha') { K.put('b', 'booha', 84, .36); K.breathe('b'); } else if (K.sp.b) K.drop('b'); };
    const star = w => { const e = K.put('s', still(w), 42, WHO[w][1]); e.style.zIndex = 2; return e; };
    /* The sentence as far as it goes: [words, how], how: 'done', 'gap', or { typed, ghost } */
    const line = (parts, ja) => { K.quiet(); const cap = $('cap'); cap.classList.add('on'); cap.innerHTML = ''; parts.forEach(([txt, how]) => { const e = document.createElement('span'); if (how === 'done') { e.className = 'w said'; e.textContent = txt; } else if (how === 'gap') { e.className = 'slot'; e.style.minWidth = '3em'; e.innerHTML = '&nbsp;'; } else { e.className = 'slot now'; e.style.minWidth = Math.max(2.2, txt.length * .56 + .3) + 'em'; e.style.textAlign = 'left'; e.innerHTML = '<span class="ghost"></span><span class="typed"></span><i class="caret"></i>'; e.firstChild.textContent = how.ghost; e.children[1].textContent = how.typed; } cap.append(e, ' '); }); const sm = document.createElement('small'); sm.lang = 'ja'; sm.textContent = ja; cap.appendChild(sm); K.fit(); };
    /* A page of pictures to tap */
    const pick = (cls, list) => new Promise(ok => { const g = document.createElement('div'); g.className = 'mk-grid ' + cls; list.forEach(([id, img, en, ja]) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'mk'; b.dataset.id2 = id; b.innerHTML = '<span class="bub"><img alt=""></span><b></b>'; b.querySelector('img').src = K.pic(img); b.lastChild.textContent = en; if (ja) { const s = document.createElement('small'); s.lang = 'ja'; s.textContent = ja; b.lastChild.appendChild(s); } if (!en && !ja) b.setAttribute('aria-label', id); b.onclick = () => { if (Sound.talking() || g.classList.contains('gone')) return; Sound.play('pick', .8); const r = b.getBoundingClientRect(); K.spark(r.left + r.width / 2, r.top + r.height / 2, 34, 1.5); g.classList.add('gone'); setTimeout(() => g.remove(), 350); ok(id); }; g.appendChild(b); }); el.appendChild(g); });
    /* Typing one gap. want: the answer; take(word) -> something else that is right, too; why(word) -> what to say about a slip; half(word): it may still become a longer, wrong word (hid, hide), so wait a moment */
    async function typing({ want, take = () => null, half = () => false, why, ja, draw, see }) {
      let typed = '', help = see ? 9 : 0, busy = false, rest = 0, ok; const done = new Promise(r => { ok = r; }), ghost = () => (help > 1 ? want : help ? want[0] : '');
      const paint = note => { const g = ghost(); draw({ typed, ghost: g.startsWith(typed) || g === want ? g : '' }, note || ja); K.light(help > 1 && want.startsWith(typed) ? want[typed.length] : ''); $('hint').hidden = help > 1; };
      const check = () => { const w = typed.replace(/ +/g, ' ').trim(), other = w === want ? want : take(w); if (!other) return false; busy = true; K.type(null); K.light(''); $('hint').hidden = true; Sound.play('pick', .7); setTimeout(() => ok(other), 250); return true; };
      $('hint').innerHTML = 'Hint<small lang="ja">ヒント</small>'; $('hint').onclick = () => { if (busy || Sound.talking()) return; help++; typed = ''; Sound.play('tap', .6); paint(); };
      const slip = async () => { busy = true; const w = typed.trim(), [say, note] = why(w); Sound.play('fall', .7); const h = $('cap').querySelector('.slot.now'); K.letters(h, typed); typed = ''; paint(note); K.keysOn(true, true); await live(Sound.say(say).done, t); help++; busy = false; K.keysOn(true); paint(note); };
      K.type(k => {
        if (busy) return false;
        if (k === 'back') { if (!typed) return false; typed = typed.slice(0, -1); Sound.play('tok', .4); paint(); return true; }
        if (see) { if (k !== want[typed.length]) { Sound.play('tok', .5); return true; } typed += k; K.sing(); paint(); check(); return true; }
        if (k === 'ok' || (k === ' ' && !want.includes(' '))) { if (!typed.trim()) return false; if (!check()) slip().catch(() => {}); return true; }
        if (typed.length > want.length + 7 || (k === ' ' && (!typed || typed.endsWith(' ')))) return false; typed += k; K.sing(); paint(); clearTimeout(rest); if (!half(typed)) check(); else { const now = typed; rest = setTimeout(() => { if (!busy && typed === now && t === K.turn()) check(); }, 1300); } return true;
      });
      K.keysOn(true); paint(); const got = await live(done, t); K.keysOn(true, true); return got;
    }
    /* The finished daydream: she says it, it happens */
    async function show(s, again) {
      K.busy(true); K.keysOn(false); $('cap').classList.remove('on'); K.place('room_' + s.p, !!again); if (!again) K.glow(2); K.fit(); Sound.play('appear', .8); K.spark(innerWidth / 2, innerHeight / 2, 80, 3); await live(wait(900), t);
      const a = Sound.say(`maker/${s.w}-${s.d}`), b = Sound.say(`maker/where-${s.p}`), first = 2, words = text(s).split(' '), rest = words.length - first; K.show(text(s), words.map((_, i) => (i < first ? i * a.sec * .42 : a.sec + .14 + (i - first) * b.sec / rest * .8)), a.sec + b.sec + .3);
      const sad = s.d === 'cried'; if (K.sp.m) K.face(sad ? 5 : 1); if (!K.calm) rain(WHERE[s.p][3]); const moving = act(s); await live(a.done, t); await live(b.done, t); await live(moving, t); K.busy(false);
    }
    const rain = img => { const late = K.shuffle([0, 1, 2, 3, 4, 5, 6]); for (let i = 0; i < 7; i++) { const e = document.createElement('img'); e.className = 'mk-rain'; e.alt = ''; e.src = K.pic(img); e.style.left = 4 + i * 13.5 + Math.random() * 6 + '%'; $('stage').prepend(e); const turn = (i % 2 ? 1 : -1) * (90 + Math.random() * 160); if (e.animate) e.animate([{ transform: 'translateY(-20vh) rotate(0deg)', opacity: 0 }, { opacity: 1, offset: .15 }, { opacity: 1, offset: .8 }, { transform: `translateY(92vh) rotate(${turn}deg)`, opacity: 0 }], { duration: 4200 + i * 260, delay: late[i] * 260, easing: 'ease-in-out', fill: 'both' }); setTimeout(() => e.remove(), 8000); } };
    /* While the card waits, the daydream goes on without a sound. The card lies below it. */
    let playing = Promise.resolve();               // the last movement ends by itself; a new friend waits for it, the buttons don't
    const ask = async (s, en, ja, buttons) => {
      let on = true;
      playing = (async () => { while (on && t === K.turn()) { await wait(700); if (on && t === K.turn()) await act(s, true); } })().catch(() => {});
      try { return await live(K.card(en, ja, buttons), t); }
      finally { on = false; }
    };

    if (o.saved && good(o.saved)) {
      const s = o.saved; watchers(s.w); star(s.w); await more(s); await show(s, true); K.face(s.d === 'cried' ? 4 : 3); await live(Sound.say('see').done, t);
      if (await ask(s, text(s), `${DID[s.d][2]}よ。また みたい ときは、ここに きてね。`, [['back', 'Back to the garden', 'もどる'], ['new', 'Make a new one', 'あたらしく つくる']]) === 'back') return 'done';
      K.clear();
    }
    async function more(s) { await live(Promise.all((s.w === 'booha' || s.w === 'marietta' ? [] : [s.w + 'A', s.w + 'B']).map(K.need).concat(K.need('room_' + s.p), [`maker/${s.w}-${s.d}`, `maker/where-${s.p}`].map(Sound.fetch))).catch(() => {}), t); }

    for (;;) {
      const s = { w: null, d: null, p: null, hide: K.pickOne(['bear', 'pillow', 'backpack', 'book']) };
      K.place('room_01', false); K.clear(); K.put('m', 'mda', 1, .72); K.birth('m'); K.put('b', 'booha', 84, .36); K.breathe('b');
      if (!opened) { opened = true; await K.tell('make-open', t, { face: 4 }); }
      /* who */
      K.drop('b'); await K.tell('make-who', t, { face: 2 }); K.small('だれの おひるのゆめに する？'); K.face(1);
      s.w = await live(pick('nine', Object.keys(WHO).map(w => [w, still(w), WHO[w][0], w === 'marietta' ? 'わたし（Marietta）' : ''])), t); const name = WHO[s.w][0];
      if (s.w !== 'booha' && s.w !== 'marietta') [s.w + 'A', s.w + 'B'].forEach(n => K.need(n).catch(() => {})); if (s.w === 'chillicothe') K.need('chilliSleep').catch(() => {});
      await live(playing, t); watchers(s.w); star(s.w); K.birth('s'); K.glow(.45, .5, .55); Sound.play('appear', .7); line([[name, 'done'], ['', 'gap'], ['', 'gap']], ''); await live(wait(900), t);
      /* did what */
      await live(Sound.say('make-did').done, t); line([[name, 'done'], ['', 'gap'], ['', 'gap']], 'なにを した？ ひとつ えらんでね。');
      const chosen = await live(new Promise(ok => { const box = $('words'); box.innerHTML = ''; box.classList.add('low', 'verbs'); K.shuffle(Object.keys(DID)).forEach(d => { const [base, ja, past] = DID[d], b = document.createElement('button'); b.type = 'button'; b.className = 'tile'; b.dataset.d = d; if (level !== 'deep') b.append(level === 'starter' ? d : base); const sm = document.createElement('small'); sm.lang = 'ja'; sm.textContent = level === 'starter' ? past : ja; b.append(sm); b.onclick = () => { if (Sound.talking() || !box.classList.contains('verbs')) return; Sound.play('tap', .6); box.innerHTML = ''; box.classList.remove('low', 'verbs'); ok(d); }; box.appendChild(b); }); K.fit(); }), t);
      const base = DID[chosen][0], past = DID[chosen][2];
      s.d = await typing({ want: chosen, see: level === 'starter', half: w => Object.values(DID).some(d => d[0] !== w && d[0].startsWith(w) && DID[w]), ja: level === 'starter' ? 'うすい もじを タイプしてね。' : `「${past}」を えいごで。もう おわった ことだよ。`, draw: (h, ja) => line([[name, 'done'], [chosen, h], ['', 'gap']], ja),
        why: w => (w === base ? ['close', `「${base}」は これからの こと。おわった ことは、かたちが かわるよ。`] : DID[chosen][3].includes(w) || w === base + 'ed' || w === base + 'd' ? ['close', 'おしい！ この ことばは、とくべつな かたちに かわるよ。'] : [K.near(w, chosen) <= 2 ? 'close' : 'petals', `「${past}」を えいごで。`]) });
      line([[name, 'done'], [s.d, 'done'], ['', 'gap']], ''); K.keysOn(false); await live(Sound.fetch(`maker/${s.w}-${s.d}`), t); K.glow(.75); K.face(s.d === 'cried' ? 5 : 4); { const v = Sound.say(`maker/${s.w}-${s.d}`), a = act(s); await live(v.done, t); await live(a, t); } K.face(1);
      /* where */
      await live(Sound.say('make-where').done, t); K.drop('s'); K.drop('b'); K.drop('m'); line([[name, 'done'], [s.d, 'done'], ['', 'gap']], 'どこで？ ひとつ えらんでね。');
      s.p = await live(pick('fourteen', places().map(p => [p, 'p_' + p, level === 'deep' ? '' : level === 'case' ? WHERE[p][0].split(' ').slice(WHERE[p][0].includes('the ') ? 2 : 1).join(' ') : WHERE[p][0], level === 'case' ? '' : WHERE[p][1]])), t);
      const want = WHERE[s.p][0]; await more(s); K.place('room_' + s.p, false); watchers(s.w); star(s.w); await live(wait(500), t);
      if (level === 'case') { const last = want.split(' ').pop(), lead = want.slice(0, -last.length).trim(); await typing({ want: last, ja: `「${WHERE[s.p][1]}」を えいごで。`, draw: (h, ja) => line([[name, 'done'], [s.d, 'done'], [lead, 'done'], [last, h]], ja), why: w => [K.near(w, last) <= 2 ? 'close' : 'petals', `「${WHERE[s.p][1]}」を えいごで。`] }); }
      if (level === 'deep') {
        const last = want.split(' ').pop(); let own = false;
        await typing({ want, take: w => (WHERE[s.p][2].includes(w) ? (own = true, w) : null), ja: `「${WHERE[s.p][1]}」を えいごで。in、at、on… どれかな？`, draw: (h, ja) => line([[name, 'done'], [s.d, 'done'], [want, h]], ja), why: w => (w.endsWith(last) ? ['close', w.includes('the ') || !want.includes('the ') ? 'まえの ちいさな ことばを かえてみて。in、at、on、by、with、under…' : 'おしい！「the」が いるかも。'] : [K.near(w, want) <= 3 ? 'close' : 'petals', `「${WHERE[s.p][1]}」を えいごで。`]) });
        if (own) await live(Sound.say('also').done, t);
      }
      await show(s); K.face(3); if (K.sp.b) K.hop('b', 2, 14); await K.tell('see', t, { quiet: true, face: s.d === 'cried' ? 4 : 3 });
      let how, destination;
      for (;;) {                                   // "Keep old one" leads back to the card: the new daydream is not lost by one tap
        how = await ask(s, text(s), 'あなたの おひるのゆめが できたよ！', [['keep', 'Keep it!', 'とっておく'], ['new', 'Make another', 'べつのを つくる'], ['back', 'Back', 'もどる']]);
        if (how !== 'keep') break;
        destination = o.destination(); if (!good(destination.saved)) break;
        if (await live(K.card('Replace this saved daydream? ' + text(destination.saved), 'この おひるのゆめを あたらしいものに かえる？', [['replace', 'Replace it', 'かえる'], ['back', 'Keep old one', 'そのまま']]), t) === 'replace') break;
      }
      if (how === 'back') return 'done'; if (how === 'new') continue;
      /* kept: it goes into a bubble, and the bubble flies to the garden */
      K.busy(true); const room = o.keep({ w: s.w, d: s.d, p: s.p }, destination), size = Math.min(innerWidth, innerHeight) * .5, b = K.bubble('p_' + s.p, size, innerWidth * .5, innerHeight * .5), me = document.createElement('img'); me.className = 'me'; me.alt = ''; me.src = K.pic(step(s.w, 0)); b.appendChild(me); K.drop('s'); Sound.play('appear', .8); if (K.sp.m) K.face(4);
      await K.tell('make-keep', t, { face: 4 }); Sound.play('step', .7); if (!K.calm && b.animate) await live(b.animate([{ translate: '0 0', scale: '1' }, { translate: '10vw -100vh', scale: '.4' }], { duration: 1500, easing: 'ease-in', fill: 'forwards' }).finished, t); b.remove(); K.busy(false);
      const [en, ja] = room ? [`Your daydream is floating ${WHERE[room.slice(-2)][0]}.`, `おひるのゆめは「${WHERE[room.slice(-2)][1]}」に うかんでいるよ。みに いってね！`] : ['Your daydream floated away.', 'きろく できなかったよ。もういちど ためしてね。'];
      if (await live(K.card(en, ja, [['back', 'Back to the garden', 'もどる'], ['new', 'Make another', 'べつのを つくる']]), t) === 'back') return 'done';
      o.room = null;
    }
  }

  /* ── in the garden: one bubble in each of rooms 10 to 15, empty or with a daydream in it ── */
  let bub = null, tapNow = null;
  function bubble(stage, room, saved, tap) {
    const on = !!stage && ROOMS.includes(room); if (!on) { if (bub) bub.hidden = true; return; }
    if (!bub) { bub = document.createElement('button'); bub.type = 'button'; bub.id = 'grimmerglen-dream'; ['pointerdown', 'touchend'].forEach(e => bub.addEventListener(e, x => x.stopPropagation())); bub.addEventListener('click', e => { e.stopPropagation(); if (tapNow) tapNow(); }); stage.appendChild(bub); }
    const s = good(saved) ? saved : null, key = room + (s ? s.w + s.d + s.p : ''); tapNow = tap; bub.hidden = false; if (bub.dataset.key === key) return; bub.dataset.key = key;
    const face = s && (s.w === 'booha' ? 'dance/booha' : s.w); bub.className = s ? 'full' : ''; bub.setAttribute('aria-label', s ? `See your daydream: ${text(s)}` : 'Make a daydream');
    bub.innerHTML = '<span class="ball"></span><b></b>'; const ball = bub.firstChild; if (s) { const img = (src, cls) => { const i = new Image(); i.alt = ''; i.className = cls; i.src = src; ball.appendChild(i); }; img(`${HOME}places/${s.p}.webp`, 'place'); img(face === 'dance/booha' ? root.GRIMMERGLEN_DATA.dance.booha[0] : s.w === 'marietta' ? HOME + 'marietta/marietta_dance_a.webp' : `${HOME}friends/${s.w}_dance_a.webp`, 'me'); }
    bub.lastChild.innerHTML = s ? '' : 'Make a daydream!<small lang="ja">おひるのゆめを つくろう！</small>'; if (s) bub.lastChild.textContent = text(s);
  }
  root.GrimmerglenMaker = Object.freeze({ ROOMS, WHO, DID, WHERE, ready, run, bubble, free, text, good });
})(typeof window !== 'undefined' ? window : globalThis);
