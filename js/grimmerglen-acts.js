/* What each word does in one of Marietta's daydreams (js/grimmerglen-daydream.js plays them, js/grimmerglen-stories.js
   holds the lines). For each memory: ACT[word] when that word is typed or tapped, WHOLE[level] for the last sentence.
   Every word in the stories needs an act here, also the silly ones. On the stage:
     m Marietta   u her friend   t the thing that stays   x a thing that goes again   h1, h2 ... pieces */
(function (root) {
  'use strict';
  const NONE = { transform: 'none' };
  /* Things that only drop in for a moment. */
  const things = ({ put, birth, move, hop, drop }) => ({
    async pillow() { put('x', 'pillow', 42, .5); await birth('x'); move('m', [{ transform: 'none' }, { transform: 'translate(30%,0) rotate(24deg)' }, { transform: 'none' }], 1500); },
    async bear() { put('x', 'bear', 38, 1.02); await birth('x'); hop('x', 2, 6); },
    async ball() { put('x', 'ball', 44, .42); await birth('x'); await move('x', [{ transform: 'none' }, { transform: 'translate(60%,-60%) rotate(180deg)' }, { transform: 'translate(130%,0) rotate(360deg)' }, { transform: 'translate(230%,-30%) rotate(500deg)' }, { transform: 'translate(420%,0) rotate(720deg)' }], 1700); drop('x'); },
    async cup() { put('x', 'cup', 44, .6); await birth('x'); hop('x', 2, 9); },
    async book() { put('x', 'book', 44, .5); await birth('x'); hop('x', 2, 8); },
    async ticket() { put('x', 'ticket', 46, .24, { up: .42 }); await birth('x'); await move('x', [NONE, { transform: 'rotate(360deg) translateY(-20%)' }], 900); },
  });
  /* What Marietta does herself. */
  const hers = ({ pose, hop, move, wait, face }) => ({
    async danced() { for (let i = 0; i < 6; i++) { pose('m', 'md' + 'abcd'[i % 4]); hop('m', 1, 9); await wait(330); } face(4); },
    async slept() { face(1); await move('m', [{ transform: 'none' }, { transform: 'translate(20%,-8%) rotate(86deg)', offset: .22 }, { transform: 'translate(20%,-8%) rotate(86deg) scale(1.05,.97)', offset: .5 }, { transform: 'translate(20%,-8%) rotate(86deg)', offset: .8 }, { transform: 'none' }], 2700); },
  });
  /* A thing flies from Marietta to her friend. */
  async function toss({ put, birth, move, hop, Sound }, img, high = .24, id = 'x') { put(id, img, 30, high, { up: .3 }); await birth(id); Sound.play('step', .6); await move(id, [NONE, { transform: 'translate(90%,-110%) rotate(200deg)', offset: .5 }, { transform: 'translate(190%,20%) rotate(420deg)' }], 1100, { fill: 'forwards' }); await hop('u', 1, 14); }
  /* Many of one thing, falling softly. */
  async function shower({ put, move, drop, wait, spark, mid }, img, high, turn = 220) {
    const ids = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6']; ids.forEach((id, i) => { put(id, img, 26 + i * 9, high, { up: .55 }); const [x, y] = mid(id); spark(x, y, 8, .8); move(id, [{ transform: 'translateY(-160%) rotate(0)', opacity: 0 }, { transform: 'translateY(-40%) rotate(' + turn / 3 + 'deg)', opacity: 1, offset: .3 }, { transform: `translate(${i % 2 ? 30 : -30}%,190%) rotate(${i % 2 ? turn : -turn}deg)`, opacity: 1, offset: .85 }, { transform: `translate(${i % 2 ? 40 : -40}%,230%) rotate(${i % 2 ? turn : -turn}deg)`, opacity: 0 }], 2300 + i * 130, { fill: 'both' }); });
    await wait(3000); ids.forEach(drop);
  }

  const ACTS = {
    ticket(G) {
      const { $, sp, wait, put, pose, drop, mid, move, hop, birth, bubble, burst, spark, tears, glow, pic, face, view, spot, Sound } = G;
      const lift = () => put('t', 'ticket', 46, .24, { up: .42 });
    const ACT = {
        ...things(G), ...hers(G),
      async ticket() { lift(); await birth('t'); },
      async station() { const [x, y] = spot(.73, .36); glow(.55, .73, .36); spark(x, y, 60, 2); Sound.play('bell', .6); await wait(1100); },
      async train() { const [x, y] = spot(.73, .36); glow(.4, .75, .37); spark(x, y, 50, 1.8); Sound.play('train', .8); view('scale(1.07)'); await wait(1300); view(); },
      async library() { await wrongPlace('room_06'); }, async cafe() { await wrongPlace('room_08'); },
      async waited() { if (!sp.t) lift(); face(5); $('eve').animate([{ opacity: 0 }, { opacity: .72, offset: .4 }, { opacity: .72, offset: .55 }, { opacity: 0 }], 3600); await move('m', [{ transform: 'none' }, { transform: 'scaleX(-1)', offset: .3 }, { transform: 'scaleX(-1)', offset: .55 }, { transform: 'none', offset: .75 }], 2600); face(1); await move('m', [{ transform: 'none' }, { transform: 'translateY(-3%) scale(1.02,1.05)' }, { transform: 'none' }], 900); },
      async laughed() { pose('u', 'uhibon2'); await move('u', [{ transform: 'none' }, { transform: 'rotate(-7deg) translateY(-6%)' }, { transform: 'rotate(7deg)' }], 300, { iterations: 6 }); },
      async smiled() { pose('u', 'uhibon2'); const [x, y] = mid('u'); spark(x, y - 40, 24); await hop('u', 2, 6); },
      async cried() { pose('u', 'uhibon1'); const r = sp.u.getBoundingClientRect(); tears(r.left + r.width / 2, r.top + r.height * .17); await move('u', [{ transform: 'none' }, { transform: 'scale(1,.95)' }], 380, { iterations: 5, direction: 'alternate' }); },
      async hid() { await move('u', [{ transform: 'none' }, { transform: 'translateY(74%)', offset: .25 }, { transform: 'translateY(74%)', offset: .6 }, { transform: 'translateY(58%)', offset: .72 }, { transform: 'none' }], 2500); },
      async forgot() { await loseHis(o => [{ opacity: 1 }, { opacity: 0, filter: 'blur(12px)' }]); },
      async lost() { await loseHis(() => [{ transform: 'none' }, { transform: 'translate(500%,-160%) rotate(400deg)', opacity: 0 }]); },
      async dropped() { await loseHis(() => [{ transform: 'none' }, { transform: 'translateY(240%) rotate(120deg)', opacity: 1, offset: .8 }, { transform: 'translateY(240%) rotate(120deg)', opacity: 0 }]); },
      async ate() { hisTicket(); await birth('x'); Sound.play('tok'); await move('x', [{ transform: 'none' }, { transform: 'translate(0,-110%) scale(.7)', offset: .5 }, { transform: 'translate(0,-150%) scale(.05)' }], 1100); drop('x'); await move('u', [{ transform: 'none' }, { transform: 'scale(1.12,.94)' }, { transform: 'none' }], 300, { iterations: 3 }); },
      async painted() { hisTicket(); await birth('x'); await move('x', [{ filter: 'hue-rotate(0) saturate(1)' }, { filter: 'hue-rotate(720deg) saturate(3)' }], 1900); },
    };
    const hisTicket = () => put('x', 'ticket', 66, .2, { up: .34 });
    async function loseHis(frames) { hisTicket(); await birth('x'); await move('x', frames(), 1100, { fill: 'forwards' }); drop('x'); pose('u', 'uhibon1'); await move('u', [{ transform: 'none' }, { transform: 'scaleX(-1)' }, { transform: 'none' }], 700); await tear(); }
    async function tear() {
      if (sp.h1) return; if (!sp.t) { lift(); await wait(300); }
      const cut = ['polygon(0 0,50% 0,46% 20%,53% 40%,46% 60%,53% 80%,49% 100%,0 100%)', 'polygon(50% 0,100% 0,100% 100%,49% 100%,53% 80%,46% 60%,53% 40%,46% 20%)'];
      drop('t'); ['h1', 'h2'].forEach((id, i) => { put(id, 'ticket', 46, .24, { up: .42 }).querySelector('img').style.clipPath = cut[i]; }); Sound.play('rip', .9); await wait(150);
      const [x, y] = mid('h1'); spark(x, y, 24); sp.h1.style.left = '40%'; sp.h2.style.left = '52%'; sp.h2.style.bottom = 'calc(var(--kb) + var(--size)*.38)'; await wait(1000);
    }
    async function wrongPlace(img) { const s = Math.min(innerWidth * .4, innerHeight * .4), b = bubble(img, s, innerWidth * .68, innerHeight * .36); await wait(1500); burst(b); }
    const WHOLE = {
      async starter() { $('eve').animate([{ opacity: 0 }, { opacity: .6 }, { opacity: 0 }], 2600); face(5); await wait(700); Sound.play('train', .8); view('scale(1.1)'); await wait(1100); const e = put('u', 'uhibon1', 74, .5); birth('u'); await wait(500); e.style.left = '56%'; e.style.height = 'calc(var(--size)*.98)'; view(); await wait(1100); pose('u', 'uhibon2'); face(4); hop('m', 3, 14); await hop('u', 2, 8); },
      async case() { Sound.play('train', .9); face(4); view('scale(1.5)'); if (sp.u) hop('u', 2, 6); await wait(1700); const s = Math.min(innerWidth * .46, innerHeight * .5), b = bubble('utsuroba', s, innerWidth * .5, innerHeight * .4), p = document.createElement('img'); p.src = pic('bryan'); p.alt = ''; Object.assign(p.style, { inset: 'auto', left: '34%', bottom: '4%', width: 'auto', height: '58%', opacity: 0, transition: 'opacity 1.2s' }); b.insertBefore(p, b.children[1] || null); await wait(900); p.style.opacity = 1; await wait(2300); burst(b); view(); await wait(500); },
      async deep() { await tear(); sp.h1.style.left = '46%'; sp.h2.style.left = '46%'; sp.h2.style.bottom = sp.h1.style.bottom; await wait(900); const [x, y] = mid('h1'); spark(x, y, 60, 1.6); Sound.play('appear', .7); view('scale(1.12)'); await wait(1300); sp.h1.style.left = '40%'; sp.h2.style.left = '52%'; face(4); hop('m', 2); if (sp.u) hop('u', 2, 8); await wait(1300); view(); },
    };
      return { ACT, WHOLE };
    },

    ball(G) {
      const { sp, wait, put, pose, drop, mid, move, hop, birth, spark, glow, face, view, spot, Sound } = G, tail = n => move('u', [{ transform: 'rotate(-4deg)' }, { transform: 'rotate(4deg)' }], 130, { iterations: n, direction: 'alternate' });
      const bark = async n => { for (let i = 0; i < n; i++) { Sound.play('bark', .8); await move('u', [NONE, { transform: 'translateY(-9%) scale(1.03,.98)' }, NONE], 260); await wait(170); } };
      const reads = async () => { put('x', 'book', 46, .34, { up: .04 }); await birth('x'); await move('u', [NONE, { transform: 'rotate(-9deg)' }, { transform: 'rotate(-9deg)' }, { transform: 'rotate(5deg)' }, NONE], 1800); };
      const eats = async img => { put('x', img, 50, .26, { up: .3 }); await birth('x'); Sound.play('tok'); await move('x', [NONE, { transform: 'translate(90%,20%) scale(.6)', offset: .6 }, { transform: 'translate(130%,30%) scale(.05)' }], 900); drop('x'); await tail(8); };
      // A forgotten game: colored balls going round in the air.
      const game = async ms => { const ids = ['h1', 'h2', 'h3']; ids.forEach((id, i) => { put(id, 'ball', 44 + i * 5, .16, { up: .5 }).querySelector('img').style.filter = `hue-rotate(${i * 120}deg)`; const at = k => { const a = (k / 8 + i / 3) * 6.283; return { transform: `translate(${Math.cos(a) * 190}%,${Math.sin(a) * 120}%) rotate(${k * 45}deg)` }; }; move(id, Array.from({ length: 9 }, (_, k) => at(k)), 1900, { iterations: Math.ceil(ms / 1900), easing: 'linear' }); }); const [x, y] = mid('h2'); spark(x, y, 50, 1.6); Sound.play('appear', .6); await wait(ms); };
      const runs = async () => { pose('u', 'columbusB'); Sound.play('step', .7); await move('u', [{ transform: 'scaleX(-1)' }, { transform: 'translate(60%,-10%) scaleX(-1)' }, { transform: 'translate(130%,0) scaleX(-1)' }, { transform: 'translate(260%,-10%) scaleX(-1)' }], 1000, { fill: 'forwards', easing: 'ease-in' }); await wait(500); };
      const back = async () => { await move('u', [{ transform: 'translate(260%,0)' }, { transform: 'translate(120%,-12%)' }, { transform: 'translate(50%,0)' }, NONE], 1000, { fill: 'forwards', easing: 'ease-out' }); pose('u', 'columbus1'); sp.u.querySelector('img').getAnimations().forEach(a => a.cancel()); };
      const kept = () => put('t', 'ball', 50, .2);
      const swing = () => { const [x, y] = spot(.14, .34); glow(.55, .16, .36); spark(x, y, 60, 2); };
      const ACT = {
        async ball() { await toss(G, 'ball'); drop('x'); kept(); await tail(6); },
        async bear() { await toss(G, 'bear', .7); pose('u', 'columbus2'); await wait(900); pose('u', 'columbus1'); }, async pillow() { await toss(G, 'pillow', .34); pose('u', 'columbus2'); await wait(900); pose('u', 'columbus1'); }, async ticket() { await toss(G, 'ticket', .2); await eats('ticket'); },
        async ran() { if (!sp.t) kept(); await runs(); await back(); }, async went() { await ACT.ran(); },
        async slept() { pose('u', 'columbus2'); await move('u', [NONE, { transform: 'scale(1.04,.96)' }], 700, { iterations: 4, direction: 'alternate' }); pose('u', 'columbus1'); }, read: reads,
        async swing() { swing(); await bark(3); }, async cup() { put('x', 'cup', 40, .44); await birth('x'); bark(3); await hop('x', 3, 12); }, async book() { put('x', 'book', 40, .42); await birth('x'); bark(3); await hop('x', 3, 12); },
        async wagged() { swing(); face(4); await tail(14); }, async ate() { if (G.level === 'case') { pose('u', 'columbusB'); await move('u', [NONE, { transform: 'rotate(720deg)' }], 1500); pose('u', 'columbus1'); await tail(4); } else await eats('ball'); },
        async found() { await move('u', [NONE, { transform: 'translate(-6%,3%) rotate(-10deg)' }], 170, { iterations: 8, direction: 'alternate' }); await game(1900); ['h1', 'h2', 'h3'].forEach(drop); }, async discovered() { await ACT.found(); },
        async painted() { put('x', 'ball', 46, .3, { up: .2 }); await birth('x'); await move('x', [{ filter: 'hue-rotate(0) saturate(1)' }, { filter: 'hue-rotate(720deg) saturate(3)' }], 1900); },
      };
      const WHOLE = {
        async starter() { if (!sp.t) kept(); await runs(); drop('t'); await wait(200); put('x', 'shoe', 74, .24); move('x', [{ transform: 'translateX(300%)' }, NONE], 1000, { easing: 'ease-out' }); await back(); const [x, y] = mid('x'); spark(x, y, 40, 1.4); face(5); await tail(10); face(3); await hop('m', 2, 8); drop('x'); },
        async case() { put('t', 'ball', 30, .2, { up: .3 }); await birth('t'); Sound.play('step', .6); await move('t', [NONE, { transform: 'translate(200%,-160%) rotate(300deg)', offset: .5 }, { transform: 'translate(700%,-60%) rotate(700deg)', opacity: 0 }], 1200, { fill: 'forwards' }); face(2); await wait(900); swing(); Sound.play('back', .7); await move('t', [{ transform: 'translate(700%,-60%) rotate(0)', opacity: 0 }, { transform: 'translate(300%,-190%) rotate(-300deg)', opacity: 1, offset: .5 }, { transform: 'translate(20%,60%) rotate(-700deg)', opacity: 1 }], 1300, { fill: 'forwards' }); face(4); hop('m', 2, 12); await tail(10); },
        async deep() { face(5); await wait(900); face(3); hop('m', 5, 8); tail(20); pose('u', 'columbusA'); hop('u', 4, 8); await wait(900); await game(3600); ['h1', 'h2', 'h3'].forEach(drop); pose('u', 'columbus1'); face(4); },
      };
      return { ACT, WHOLE };
    },

    book(G) {
      const { $, sp, wait, put, pose, drop, mid, move, hop, birth, spark, glow, letters, face, view, Sound } = G;
      const lift = () => { const e = put('t', 'book', 44, .38, { up: .3 }); e.style.zIndex = 2; return e; }, she = async () => { if (!sp.u) { put('u', 'october1', 64, 1); await birth('u'); } };
      const door = (left = 47, high = .8) => put('h1', 'door', left, high);
      const give = async (from, to, ms = 1100) => { if (!sp.t) lift(); sp.t.style.left = from + '%'; await wait(60); sp.t.style.left = to + '%'; await wait(ms); };
      const visitor = async (img, high) => { put('x', img, 58, high); await birth('x'); await hop('x', 2, 9); };
      const ACT = {
        ...things(G), ...hers(G),
        async book() { lift(); await birth('t'); }, async story() { lift(); await birth('t'); const [x, y] = mid('t'); spark(x, y, 50, 1.5); await wait(400); },
        async gave() { await she(); await give(30, 56); face(4); const [x, y] = mid('t'); spark(x, y, 30, 1.2); await hop('u', 1, 4); },
        async read() { await she(); if (!sp.t) lift(); await move('t', [NONE, { transform: 'scaleX(1.25) rotate(-6deg)' }, { transform: 'scaleX(1.2) rotate(6deg)' }, NONE], 1600); },
        async showed() { await she(); if (!sp.t) lift(); await move('t', [NONE, { transform: 'scale(1.7)' }, { transform: 'scale(1.7)' }, NONE], 1700); }, async sent() { await she(); if (!sp.t) lift(); Sound.play('step', .7); await move('t', [NONE, { transform: 'translate(120%,-130%) rotate(30deg) scale(.6)', offset: .5 }, { transform: 'translate(60%,0) rotate(0)' }, NONE], 1700); },
        async threw() { await she(); if (!sp.t) lift(); Sound.play('step', .8); await move('t', [NONE, { transform: 'translate(60%,-60%) rotate(400deg)', offset: .4 }, { transform: 'translate(130%,10%) rotate(900deg)' }], 900, { fill: 'forwards' }); pose('u', 'october2'); await move('u', [NONE, { transform: 'rotate(7deg)' }, NONE], 420); await wait(700); pose('u', 'october1'); await move('t', [{ transform: 'translate(130%,10%)' }, NONE], 500, { fill: 'forwards' }); },
        async october() { lift(); birth('t'); await wait(500); await she(); }, async columbus() { await visitor('columbus1', .62); }, async uhibon() { await visitor('uhibon1', .96); },
        async drew() { if (!sp.t) lift(); sp.t.style.left = '34%'; door(49); glow(.7, .5, .5); await move('h1', [{ clipPath: 'inset(100% 0 0 0)', opacity: .4 }, { clipPath: 'inset(0 0 0 0)', opacity: 1 }], 1500); const [x, y] = mid('h1'); spark(x, y, 60, 1.8); }, async made() { await ACT.drew(); }, async painted() { if (G.level === 'case') { await ACT.drew(); await move('h1', [{ filter: 'hue-rotate(0)' }, { filter: 'hue-rotate(360deg)' }], 1000); } else { await move('m', [{ filter: 'hue-rotate(0)' }, { filter: 'hue-rotate(160deg) saturate(2)', offset: .5 }, { filter: 'hue-rotate(360deg)' }], 2200); } },
        async ate() { door(47, .6); await birth('h1'); Sound.play('tok'); await move('h1', [NONE, { transform: 'translate(-60%,-10%) scale(.6)', offset: .5 }, { transform: 'translate(-150%,-30%) scale(.05)' }], 1100); drop('h1'); face(3); await move('m', [NONE, { transform: 'scale(1.12,.94)' }, NONE], 300, { iterations: 3 }); },
        async pages() { await she(); if (!sp.t) { lift(); await birth('t'); } await shower(G, 'page', .2, 60); }, async cups() { await shower(G, 'cup', .26); }, async pillows() { await shower(G, 'pillow', .26, 120); },
        async asked() { await she(); if (!sp.t) lift(); await move('u', [NONE, { transform: 'rotate(-4deg)' }, { transform: 'rotate(-4deg)' }, NONE], 1300); face(4); await hop('m', 1, 7); },
        async chased() { await she(); Sound.play('step', .8); move('m', [NONE, { transform: 'translateX(120%) scaleX(-1)' }, { transform: 'translateX(20%)' }, { transform: 'translateX(140%) scaleX(-1)' }, NONE], 2200); await move('u', [NONE, { transform: 'translateX(-60%)' }, { transform: 'translateX(40%) scaleX(-1)' }, { transform: 'translateX(-60%)' }, NONE], 2200); },
      };
      const WHOLE = {
        async starter() { await she(); if (!sp.t) lift(); sp.t.style.left = '56%'; await wait(700); for (let i = 0; i < 3; i++) { Sound.play('n' + i * 2, .8); const [x, y] = mid('t'); spark(x, y, 22, 1.2); await move('t', [NONE, { transform: `scale(${1.2 + i * .15}) rotate(${i % 2 ? 6 : -6}deg)` }, NONE], 750); } face(4); await hop('u', 1, 4); },
        async case() { await she(); if (!sp.t) lift(); await move('t', [NONE, { transform: 'scaleX(1.5)' }], 800, { fill: 'forwards' }); drop('t'); door(44, 1.05); await birth('h1'); Sound.play('appear', .7); pose('u', 'october2'); view('scale(1.1)'); sp.u.style.left = '46%'; await wait(1000); await move('u', [NONE, { transform: 'translateY(-14%) scale(.3)', opacity: 0, filter: 'brightness(2.4)' }], 1200, { fill: 'forwards' }); await wait(1100); pose('u', 'october1'); await move('u', [{ transform: 'translateY(-14%) scale(.3)', opacity: 0, filter: 'brightness(2.4)' }, NONE], 1200, { fill: 'forwards' }); view(); sp.u.style.left = '64%'; face(4); await wait(700); drop('h1'); },
        async deep() { await she(); if (!sp.t) lift(); sp.t.style.left = '56%'; $('eve').animate([{ opacity: 0 }, { opacity: .6 }, { opacity: 0 }], { duration: 480, iterations: 5 }); await wait(2400); await give(56, 34); face(4); Sound.play('appear', .7); const [x, y] = mid('t'); spark(x, y, 60, 2); for (let i = 0; i < 3; i++) { letters(sp.t, 'abcdefghij'); await wait(420); } await wait(600); },
      };
      return { ACT, WHOLE };
    },

    banner(G) {
      const { $, sp, wait, put, pose, drop, mid, move, hop, birth, bubble, burst, spark, glow, face, view, Sound } = G;
      const lift = () => put('t', 'banner', 38, .34, { up: .36 }), high = () => { if (!sp.t) lift(); sp.t.style.bottom = 'calc(var(--kb) + var(--size)*.8)'; sp.t.style.left = '40%'; };
      const flutter = n => move('t', [{ transform: 'rotate(-5deg)' }, { transform: 'rotate(5deg) scale(1.04)' }], 420, { iterations: n, direction: 'alternate' });
      const under = async (img, size) => { put('x', img, 60, size); await birth('x'); await move('u', [NONE, { transform: 'translateY(-38%)', offset: .4 }, { transform: 'translateY(-12%) scale(1.05,.93)' }, NONE], 1100); pose('u', 'jamariko2'); await wait(500); pose('u', 'jamariko1'); };
      const room = async () => { const s = Math.min(innerWidth, innerHeight) * .5, b = bubble('room_04', s, innerWidth * .5, innerHeight * .4); b.firstChild.style.filter = 'hue-rotate(-82deg) saturate(1.5)'; glow(.5, .5, .5); await wait(1700); burst(b); };
      const ACT = {
        ...things(G), ...hers(G),
        async banner() { if (G.level === 'case') { put('t', 'banner', 54, .5); await birth('t'); await move('u', [NONE, { transform: 'translate(-20%,-45%)', offset: .45 }, { transform: 'translate(-14%,4%) scale(1.06,.92)' }, { transform: 'translate(-14%,0)' }], 1100, { fill: 'forwards' }); Sound.play('tok'); pose('u', 'jamariko2'); await wait(700); pose('u', 'jamariko1'); } else { lift(); await birth('t'); } }, async flag() { await ACT.banner(); },
        async bear() { if (G.level === 'case') await under('bear', .7); else await things(G).bear(); }, async book() { await under('book', .4); },
        async hung() { high(); Sound.play('appear', .5); await wait(600); const [x, y] = mid('t'); spark(x, y, 50, 1.6); await flutter(4); }, async put() { await ACT.hung(); },
        async ate() { if (!sp.t) lift(); Sound.play('tok'); await move('t', [NONE, { transform: 'translate(-70%,20%) scale(.6)', offset: .5 }, { transform: 'translate(-120%,40%) scale(.05)' }], 1100); face(3); await move('m', [NONE, { transform: 'scale(1.12,.94)' }, NONE], 300, { iterations: 3 }); },
        async lost() { if (!sp.t) lift(); Sound.play('step'); await move('t', [NONE, { transform: 'translate(180%,-140%) rotate(260deg)', opacity: 0 }], 1300, { fill: 'forwards' }); await wait(300); await move('t', [{ opacity: 0 }, { opacity: 1 }], 400, { fill: 'forwards' }); },
        async planted() { if (!sp.t) lift(); await move('t', [NONE, { transform: 'translateY(150%) scaleY(.1)', offset: .4 }, { transform: 'translateY(150%) scaleY(.1)', offset: .55 }, { transform: 'translateY(20%) scale(1.2)', offset: .85 }, NONE], 2400); const [x, y] = mid('t'); spark(x, y, 40, 1.5); },
        async painted() { if (!sp.t) put('t', 'banner', 54, .5); for (let i = 0; i < 4; i++) { const r = sp.u.getBoundingClientRect(), a = i / 4 * 6.3; spark(r.left + r.width * (.5 + .5 * Math.cos(a)), r.top + r.height * (.5 + .4 * Math.sin(a)), 24, 1.1); Sound.play('n' + i, .7); await move('t', [{ filter: `hue-rotate(${i * 60}deg)` }, { filter: `hue-rotate(${i * 60 + 60}deg)` }], 420); } }, async drew() { await ACT.painted(); },
        room, bedroom: room,
      };
      const WHOLE = {
        async starter() { high(); view('scale(1.1)'); face(4); hop('m', 2, 10); hop('u', 2, 4); flutter(7); for (let i = 0; i < 4; i++) { spark(innerWidth * (.3 + i * .14), innerHeight * (.25 + (i % 2) * .1), 26, 1.3); await wait(550); } view(); },
        async case() { drop('t'); await wait(300); const e = put('h2', 'banner', 36, 1); e.style.zIndex = 1; await birth('h2'); await move('u', [NONE, { transform: 'translateX(60%)' }], 700, { fill: 'forwards' }); const hole = put('h1', 'jamariko1', 45, .42, { up: .22 }); hole.style.zIndex = 2; hole.querySelector('img').style.filter = 'brightness(0) opacity(.72)'; Sound.play('tok', .8); face(3); await hop('m', 2, 8); pose('u', 'jamariko2'); await wait(900); await move('u', [{ transform: 'translateX(60%)' }, NONE], 500, { fill: 'forwards' }); },
        async deep() { $('eve').animate([{ opacity: 0 }, { opacity: .72, offset: .2 }, { opacity: .72, offset: .8 }, { opacity: 0 }], 5200); high(); face(1); await wait(1200); flutter(9); for (let i = 0; i < 3; i++) { Sound.play('n' + (i * 2 + 1), .5); const [x, y] = mid('t'); spark(x, y, 18, 1.2); await wait(750); } face(4); await wait(700); },
      };
      return { ACT, WHOLE };
    },

    pillow(G) {
      const { $, sp, wait, put, pose, drop, mid, move, hop, birth, bubble, burst, spark, glow, face, view, Sound } = G;
      const lift = () => put('t', 'pillow', 40, .36), nap = async () => { face(1); await move('m', [NONE, { transform: 'translate(24%,-6%) rotate(78deg)', offset: .2 }, { transform: 'translate(24%,-6%) rotate(78deg) scale(1.05,.97)', offset: .5 }, { transform: 'translate(24%,-6%) rotate(78deg)', offset: .85 }, NONE], 2900); };
      const onHim = async () => { face(1); await move('m', [NONE, { transform: 'translateX(34%) rotate(17deg)', offset: .3 }, { transform: 'translateX(34%) rotate(19deg)', offset: .8 }, NONE], 2600); };
      const leans = async () => { await move('u', [NONE, { transform: 'translateX(-46%) rotate(-24deg)', offset: .3 }, { transform: 'translateX(-46%) rotate(-26deg)', offset: .75 }, NONE], 2300); };
      const station = async () => { Sound.play('train', .8); const s = Math.min(innerWidth, innerHeight) * .42, b = bubble('room_03', s, innerWidth * .56, innerHeight * .4); b.firstChild.style.objectPosition = '78%'; await wait(1600); burst(b); };
      const ACT = {
        ...things(G), ...hers(G), train: station,
        async pillow() { if (G.level === 'starter') { lift(); await birth('t'); } else if (G.level === 'case') await leans(); else { put('x', 'pillow', 46, .36); await birth('x'); await hop('x', 2, 10); } }, async bed() { await leans(); },
        async banner() { put('x', 'banner', 46, .5); await birth('x'); await leans(); }, async backpack() { put('x', 'backpack', 46, .5); await birth('x'); await leans(); },
        slept: nap, rested: G.level === 'deep' ? onHim : nap, put: onHim, laid: onHim,
        async ran() { Sound.play('step', .7); await move('m', [NONE, { transform: 'translate(90%,-12%)' }, { transform: 'translate(190%,0) ' }, { transform: 'translate(190%,0) scaleX(-1)' }, { transform: 'translate(80%,-12%) scaleX(-1)' }, NONE], 1700); },
        async danced() { if (G.level !== 'case') return hers(G).danced(); for (let i = 0; i < 6; i++) { pose('u', 'chillicothe' + 'AB'[i % 2]); await hop('u', 1, 6); } pose('u', 'chillicothe1'); },
        async read() { put('x', 'book', 52, .34); await birth('x'); await move('u', [NONE, { transform: 'rotate(-6deg)' }, { transform: 'rotate(5deg)' }, NONE], 1700); },
        async snored() { Sound.play('snore', 1); for (let i = 0; i < 5; i++) spark(innerWidth * (.4 + i * .11), innerHeight * .86, 12, 1.3); await move('u', [NONE, { transform: 'rotate(4deg) scale(1.05,1.03)', offset: .45 }, { transform: 'rotate(-2deg) scale(.98,.99)' }], 2100); },
        async friend() { pose('u', 'chillicothe2'); const r = sp.u.getBoundingClientRect(); for (let i = 0; i < 4; i++) { spark(r.left - r.width * .25, r.top + r.height * .4, 22, .7); await wait(420); } pose('u', 'chillicothe1'); },
        async dropped() { face(5); await move('m', [NONE, { transform: 'translate(20%,6%) rotate(64deg)', offset: .15 }, { transform: 'translate(20%,3%) rotate(60deg)', offset: .3 }, { transform: 'translate(20%,6%) rotate(64deg)', offset: .7 }, NONE], 1700); Sound.play('tok', .7); },
        async hid() { sp.m.style.zIndex = 0; await move('m', [NONE, { transform: 'translateX(125%)', offset: .3 }, { transform: 'translateX(100%)', offset: .5 }, { transform: 'translateX(125%)', offset: .7 }, NONE], 2600); sp.m.style.zIndex = ''; },
      };
      const WHOLE = {
        async starter() { $('eve').animate([{ opacity: 0 }, { opacity: .55 }, { opacity: 0 }], 4200); face(5); await wait(500); put('h1', 'bear', 46, 1.5); sp.m.style.zIndex = 1; await birth('h1'); face(4); await hop('h1', 2, 4); await move('h1', [NONE, { transform: 'rotate(-7deg)' }, { transform: 'rotate(6deg)' }, NONE], 1300); },
        async case() { Sound.play('snore', .7); face(1); await move('u', [NONE, { transform: 'rotate(5deg) scale(1.04)' }, NONE], 2000); const [x, y] = mid('u'); spark(x, y - 60, 50, 1.4); face(4); await wait(500); },
        async deep() { $('eve').animate([{ opacity: 0 }, { opacity: .6, offset: .3 }, { opacity: .6, offset: .75 }, { opacity: 0 }], 4600); face(1); await move('u', [NONE, { transform: 'rotate(-3deg)' }, NONE], 1900); pose('u', 'chillicothe2'); const [x, y] = mid('u'); spark(x, y - 40, 40, 1); await wait(1500); pose('u', 'chillicothe1'); face(5); await wait(500); },
      };
      return { ACT, WHOLE };
    },

    backpack(G) {
      const { $, sp, wait, put, pose, drop, mid, move, hop, birth, bubble, burst, spark, face, view, Sound } = G;
      const pack = () => put('t', 'backpack', 40, .52), it = async (size, left = 62) => { put('u', 'gorogui1', left, size); await birth('u'); };
      const inside = () => { const [x, y] = mid('t'); spark(x, y, 34, 1.2); return hop('t', 2, 8); };
      const far = async (img, at) => { const s = Math.min(innerWidth, innerHeight) * .42, b = bubble(img, s, innerWidth * .56, innerHeight * .4); b.firstChild.style.objectPosition = at; await wait(1600); burst(b); };
      const jump = async way => { if (!sp.t) pack(); Sound.play('step', .7); await hop('t', 1, 10); if (sp.u) drop('u'); await wait(60); put('u', 'gorogui1', 62, .46); await move('u', way, 1200); await hop('u', 2, 10); };
      const raps = async () => { if (!sp.t) pack(); for (let i = 0; i < 3; i++) { Sound.play('knock', .9); await move('t', [NONE, { transform: 'rotate(-5deg)' }, { transform: 'rotate(5deg)' }, NONE], 330); await wait(260); } };
      const ARC = [{ transform: 'translate(-150%,30%) scale(.1)', opacity: 0 }, { transform: 'translate(-70%,-90%) scale(1.1)', opacity: 1, offset: .5 }, NONE];
      const ACT = {
        ...things(G), ...hers(G),
        async backpack() { pack(); await birth('t'); await inside(); }, async bag() { await ACT.backpack(); },
        async library() { await far('room_06', '92%'); }, async train() { Sound.play('train', .8); await far('room_03', '78%'); },
        async jumped() { await jump(ARC); }, async flew() { await jump([ARC[0], { transform: 'translate(-60%,-150%) scale(1)', opacity: 1, offset: .5 }, NONE]); }, async hopped() { await jump(ARC); }, async popped() { Sound.play('pop', .7); await jump(ARC); }, async ran() { await jump([ARC[0], { transform: 'translate(-60%,0) scale(1)', opacity: 1, offset: .6 }, NONE]); },
        async slept() { await jump(ARC); await move('u', [NONE, { transform: 'rotate(84deg) translateY(20%)', offset: .25 }, { transform: 'rotate(84deg) translateY(20%) scale(1.05)', offset: .7 }, NONE], 1800); },
        async read() { if (G.level === 'starter') await jump(ARC); else if (!sp.t) pack(); put('x', 'book', 54, .32); await birth('x'); await move(G.level === 'starter' ? 'u' : 't', [NONE, { transform: 'rotate(-6deg)' }, { transform: 'rotate(6deg)' }, NONE], 1500); },
        knock: raps, tap: raps, async call() { await raps(); await it(.4, 56); drop('u'); }, async swim() { if (!sp.t) pack(); await move('t', [NONE, { transform: 'translate(60%,-20%) rotate(14deg)' }, { transform: 'translate(130%,10%) rotate(-14deg)' }, { transform: 'translate(60%,-20%) rotate(10deg)' }, NONE], 2300); },
        async shadow() { const e = put('h1', 'm1', 12, .7); sp.m.style.zIndex = 1; const i = e.querySelector('img'); i.style.filter = 'brightness(0) opacity(.5) blur(3px)'; await move('h1', [{ transform: 'scale(1,.4) skewX(-30deg)' }, { transform: 'scale(1.25,1.35) skewX(-16deg)' }], 1100, { fill: 'forwards' }); await it(.8, 60); },
        async opened() { if (!sp.t) pack(); if (!sp.u) await it(.8, 62); await move('t', [NONE, { transform: 'scale(1.25,1.12)' }, NONE], 600); Sound.play('back', .7); await move('u', [NONE, { transform: 'translate(-90%,10%) scale(.15)', opacity: 0 }], 1100, { fill: 'forwards' }); drop('u'); await inside(); },
        async ate() { if (!sp.t) pack(); Sound.play('tok'); await move('t', [NONE, { transform: 'translate(-60%,-10%) scale(.6)', offset: .5 }, { transform: 'translate(-110%,-20%) scale(.05)' }], 1100); face(3); await move('m', [NONE, { transform: 'scale(1.12,.94)' }, NONE], 300, { iterations: 3 }); }, async lost() { if (!sp.t) pack(); face(5); await move('t', [NONE, { transform: 'translate(200%,-120%) rotate(300deg)', opacity: 0 }], 1200); },
      };
      const WHOLE = {
        async starter() { if (!sp.t) pack(); if (!sp.u) await it(.46); view('scale(1.12)'); await move('u', [NONE, { transform: 'translate(-20%,-30%)', offset: .4 }, { transform: 'translate(-30%,52%) scale(.8)' }], 1000, { fill: 'forwards' }); await move('u', [{ transform: 'translate(-30%,52%) scale(.8)' }, { transform: 'translate(-30%,34%) scale(.8)' }], 600, { iterations: 3, direction: 'alternate' }); view(); face(4); },
        async case() { if (!sp.t) pack(); await it(1.05); face(5); await wait(800); face(4); for (let i = 0; i < 3; i++) { const [x, y] = mid('u'); spark(x, y, 26, 1); Sound.play('n' + i * 2, .7); await move('u', [{ transform: `scale(${1 - i * .24})` }, { transform: `scale(${.76 - i * .24})` }], 650, { fill: 'forwards' }); } await wait(400); },
        async deep() { if (!sp.t) pack(); $('eve').animate([{ opacity: 0 }, { opacity: .6, offset: .3 }, { opacity: .6, offset: .75 }, { opacity: 0 }], 5200); await inside(); await it(.62, 64); for (let i = 0; i < 6; i++) { pose('m', i % 2 ? 'mwb' : 'mwa'); hop('t', 1, 4); hop('u', 1, 6); await hop('m', 1, 4); } face(4); await wait(300); },
      };
      return { ACT, WHOLE };
    },

    teddyBear(G) {
      const { $, sp, wait, put, pose, drop, mid, move, hop, birth, bubble, burst, spark, face, view, Sound } = G;
      const bear = (left = 38, size = .66) => { const e = put('t', 'bear', left, size); e.style.zIndex = 1; return e; }, night = ms => $('eve').animate([{ opacity: 0 }, { opacity: .8, offset: .2 }, { opacity: .8, offset: .8 }, { opacity: 0 }], ms);
      const hug = async () => { bear(38); await birth('t'); sp.t.style.left = '31%'; face(4); await move('m', [NONE, { transform: 'rotate(7deg)' }, { transform: 'rotate(7deg)' }, NONE], 1500); }, visitor = async (img, size) => { put('x', img, 62, size); await birth('x'); await hop('x', 2, 7); };
      const station = async () => { Sound.play('train', .8); const s = Math.min(innerWidth, innerHeight) * .42, b = bubble('room_03', s, innerWidth * .58, innerHeight * .4); b.firstChild.style.objectPosition = '78%'; await wait(1600); burst(b); };
      const scary = async (size = .95) => { put('u', 'gorogui1', 66, size); await birth('u'); }, brave = async frames => { if (!sp.t) bear(31); if (!sp.u) await scary(); sp.t.style.left = '42%'; await wait(500); await move('t', frames, 1500); };
      const doze = async () => { if (!sp.t) bear(); put('h1', 'door', 72, .74); birth('h1'); night(3400); face(1); sp.t.style.left = '50%'; await move('m', [NONE, { transform: 'translate(10%,-24%) rotate(76deg)', offset: .2 }, { transform: 'translate(10%,-24%) rotate(76deg) scale(1.05,.97)', offset: .5 }, { transform: 'translate(10%,-24%) rotate(76deg)', offset: .85 }, NONE], 3300); };
      const frame = () => { put('h1', 'window', 60, .8, { up: .14 }); return birth('h1'); }, dark = async () => { if (!sp.t) bear(31); night(3300); for (let i = 0; i < 9; i++) spark(innerWidth * (.1 + Math.random() * .85), innerHeight * (.16 + Math.random() * .3), 5, .5); face(5); await wait(1000); await move('m', [NONE, { transform: 'rotate(7deg)' }, { transform: 'rotate(7deg)' }, NONE], 1700); };
      const shut = async () => { if (!sp.h1) await frame(); const e = put('h2', 'shutter', 60, .8, { up: .14 }); e.querySelector('img').style.transformOrigin = '0 50%'; Sound.play('tok', .7); await move('h2', [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)', offset: .35 }, { transform: 'scaleX(1)', offset: .6 }, { transform: 'scaleX(0)' }], 1900, { fill: 'forwards' }); drop('h2'); };
      const ACT = {
        ...things(G), ...hers(G), train: station,
        async bear() { await hug(); }, async pillow() { put('x', 'pillow', 40, .36); await birth('x'); sp.x.style.left = '26%'; face(4); await move('m', [NONE, { transform: 'rotate(7deg)' }, NONE], 1200); }, async book() { await visitor('book', .42); },
        sleep: doze, dream: doze, rest: doze,
        async fly() { Sound.play('step', .7); await move('m', [NONE, { transform: 'translate(40%,-24%) rotate(-8deg)' }, { transform: 'translate(105%,-34%) rotate(8deg)' }, { transform: 'translate(50%,-20%) rotate(-6deg)' }, NONE], 2600); }, async cook() { put('x', 'cup', 46, .5); await birth('x'); for (let i = 0; i < 4; i++) { const [x, y] = mid('x'); spark(x, y - 70, 10, .6); await hop('m', 1, 5); } },
        async gorogui() { bear(31); night(3600); await scary(); face(5); await wait(900); }, async columbus() { await visitor('columbus1', .62); }, async takachika() { await visitor('takachika1', .98); },
        async stood() { await brave([NONE, { transform: 'scale(1.15)' }, { transform: 'scale(1.25)' }, { transform: 'scale(1.1)' }]); }, async jumped() { await brave([NONE, { transform: 'translateY(-45%)' }, NONE, { transform: 'translateY(-25%)' }, NONE]); }, async sat() { await brave([NONE, { transform: 'scale(1.1,.86)' }, NONE]); },
        async danced() { await brave([{ transform: 'rotate(-12deg)' }, { transform: 'rotate(12deg)' }, { transform: 'rotate(-12deg)' }, { transform: 'rotate(12deg)' }, NONE]); }, async melted() { await brave([NONE, { transform: 'scale(1.35,.25)' }, { transform: 'scale(1.4,.2)' }, { transform: 'scale(.9,1.15)' }, NONE]); },
        night: dark, world: dark, closed: shut, shut, locked: shut,
        async ate() { await frame(); Sound.play('tok'); await move('h1', [NONE, { transform: 'translate(-120%,0) scale(.5)', offset: .5 }, { transform: 'translate(-220%,0) scale(.05)' }], 1100); drop('h1'); face(3); await move('m', [NONE, { transform: 'scale(1.12,.94)' }, NONE], 300, { iterations: 3 }); }, async painted() { await frame(); await move('h1', [{ filter: 'hue-rotate(0) saturate(1)' }, { filter: 'hue-rotate(720deg) saturate(2.4)' }], 1900); },
      };
      const WHOLE = {
        async starter() { if (!sp.t) bear(); sp.t.style.left = '38%'; const e = put('h1', 'door', 68, .84); e.style.opacity = 1; night(4200); await wait(700); face(4); await hop('t', 1, 6); await wait(700); Sound.play('n2', .7); const [x, y] = mid('h1'); spark(x, y, 40, 1.2); await move('h1', [NONE, { transform: 'scale(1.08,.94)' }, { transform: 'scale(.96,1.05)' }, NONE], 900); await wait(700); },
        async case() { if (!sp.t) bear(31); if (!sp.u) await scary(); night(4400); const [x, y] = mid('t'); put('h2', 'button', 44, .12, { up: .5 }); spark(x, y, 16, .9); Sound.play('pick', .7); await move('h2', [NONE, { transform: 'translate(260%,-160%) rotate(260deg)' }, { transform: 'translate(560%,-60%) rotate(500deg)' }], 1300, { fill: 'forwards' }); await wait(300); drop('h2'); await move('u', [NONE, { transform: 'translate(60%,-4%) scale(.8)', opacity: .8 }, { transform: 'translate(190%,-8%) scale(.6)', opacity: 0 }], 1900, { fill: 'forwards' }); drop('u'); face(4); await hop('t', 2, 8); },
        async deep() { night(5600); put('h2', 'cookie', 52, .22, { up: .05 }); await birth('h2'); face(2); await wait(400); if (sp.h1) drop('h1'); await scary(.9); await move('u', [NONE, { transform: 'translateX(-30%) scale(.6)' }], 1300, { fill: 'forwards' }); Sound.play('tok'); await move('h2', [NONE, { transform: 'scale(.6)' }, { transform: 'scale(0)' }], 700, { fill: 'forwards' }); const [x, y] = mid('u'); spark(x, y, 24, .8); await move('u', [{ transform: 'translateX(-30%) scale(.6)' }, { transform: 'translateX(160%) scale(.5)', opacity: 0 }], 1400, { fill: 'forwards' }); drop('u'); face(4); },
      };
      return { ACT, WHOLE };
    },

    toGoCoffeeCup(G) {
      const { $, sp, wait, put, pose, drop, mid, move, hop, birth, bubble, burst, spark, face, view, Sound } = G, him = async () => { if (!sp.u) { put('u', 'takachika1', 60, .98); await birth('u'); } };
      const cup = (left = 40, size = .62) => put('t', 'cup', left, size), steam = () => { const [x, y] = mid('t'); spark(x, y - 60, 16, .7); }, sips = () => move('m', [NONE, { transform: 'rotate(8deg)' }, { transform: 'rotate(8deg)' }, NONE], 1300);
      const hers2 = hers(G), trains = async () => { Sound.play('train', .8); const s = Math.min(innerWidth, innerHeight) * .26, all = [.42, .6, .78].map((x, i) => { const b = bubble('room_03', s, innerWidth * x, innerHeight * (i % 2 ? .4 : .32)); b.firstChild.style.objectPosition = '78%'; return b; }); await wait(1700); all.forEach(burst); };
      const looks = async () => { if (!sp.t) cup(48, .5); steam(); await move('u', [NONE, { transform: 'rotate(-10deg)' }, { transform: 'rotate(-10deg)' }], 900, { fill: 'forwards' }); put('h1', 'goroguiA', 47, .3, { up: .46 }); Sound.play('pop', .6); await move('h1', [{ transform: 'translateY(90%) scale(.3)', opacity: 0 }, { transform: 'translateY(-8%)', opacity: 1, offset: .4 }, { transform: 'none', opacity: 1, offset: .8 }, { transform: 'translateY(90%) scale(.3)', opacity: 0 }], 1900, { fill: 'forwards' }); drop('h1'); await move('u', [{ transform: 'rotate(-10deg)' }, NONE], 300, { fill: 'forwards' }); };
      const sky = async color => { $('eve').animate([{ opacity: 0 }, { opacity: .45, offset: .3 }, { opacity: .45, offset: .75 }, { opacity: 0 }], 4200); ['h1', 'h2', 'h3'].forEach((id, i) => { const e = put(id, 'cloud', 30 + i * 22, .2, { up: (innerHeight > innerWidth ? 1.08 : .72) + (i % 2) * .08 }); e.style.zIndex = 0; if (e !== $('stage').firstChild) $('stage').prepend(e); move(id, [{ transform: 'translateX(-30%)', filter: 'none', opacity: 0 }, { transform: 'none', filter: 'none', opacity: 1, offset: .25 }, { transform: 'translateX(18%)', filter: color, opacity: 1 }], 3000, { fill: 'forwards' }); }); await wait(3200); };
      const greets = async () => { await him(); await move('u', [NONE, { transform: 'rotate(-5deg)' }, { transform: 'rotate(4deg)' }, NONE], 900); spark(innerWidth * .52, innerHeight * .62, 26, .8); Sound.play('back', .4); await wait(500); };
      const PINK = 'brightness(.88) sepia(1) saturate(2.6) hue-rotate(285deg)', dances = async (n, high) => { for (let i = 0; i < n; i++) { pose('b', 'bd' + (1 + i % 3)); const [x, y] = mid('b'); spark(x, y + 30, 8, .8); await hop('b', 1, high); } pose('b', 'booha'); };
      const ACT = {
        ...things(G), ...hers2, trains,
        async cup() { if (G.level === 'starter') { cup(); await birth('t'); steam(); await sips(); } else { cup(48, .5); await birth('t'); await looks(); } }, async drink() { await ACT.cup(); }, async backpack() { put('x', 'backpack', 40, .56); await birth('x'); await sips(); }, async bear() { put('x', 'bear', 38, .8); await birth('x'); await sips(); },
        async train() { await trains(); }, async bears() { await shower(G, 'bear', .3, 60); }, async clouds() { await sky(PINK); },
        async blow() { if (!sp.t) cup(); for (let i = 0; i < 3; i++) { steam(); Sound.play('wipe', .6); await move('m', [NONE, { transform: 'scale(1.05,.97) rotate(5deg)' }, NONE], 620); } }, async sit() { if (!sp.t) cup(); await move('m', [NONE, { transform: 'translate(70%,-55%)', offset: .4 }, { transform: 'translate(70%,-34%) scale(1.06,.9)', offset: .55 }, { transform: 'translate(70%,-36%)', offset: .8 }, NONE], 2200); }, async sleep() { await hers2.slept(); },
        async danced() { await dances(6, 26); }, async jumped() { await dances(4, 46); },
        async slept() { const id = G.level === 'case' ? 'b' : 'u'; if (id === 'u') await him(); await move(id, [NONE, { transform: 'rotate(80deg)', offset: .2 }, { transform: 'rotate(80deg) scale(1.05,.96)', offset: .5 }, { transform: 'rotate(80deg)', offset: .8 }, NONE], 2300); }, async read() { put('x', 'book', 72, .3); await birth('x'); await move('b', [NONE, { transform: 'rotate(-9deg)' }, { transform: 'rotate(7deg)' }, NONE], 1500); },
        async pointed() { await greets(); }, async looked() { await greets(); }, async waved() { await greets(); }, async smiled() { await greets(); }, async sang() { await him(); for (let i = 0; i < 5; i++) { Sound.play('n' + [0, 2, 4, 2, 5][i], .8); const [x, y] = mid('u'); spark(x, y - 90, 8, .8); await move('u', [NONE, { transform: `rotate(${i % 2 ? 4 : -4}deg)` }, NONE], 330); } },
      };
      const WHOLE = {
        async starter() { if (!sp.t) cup(); await sips(); Sound.play('appear', .7); const r = sp.m.getBoundingClientRect(); for (let i = 0; i < 14; i++) { const a = i * .75, q = 8 + i * 5; spark(r.left + r.width * .2 + Math.cos(a) * q, r.top + r.height * .45 + Math.sin(a) * q, 5, .4); await wait(60); } pose('m', 'mdc'); await move('m', [NONE, { transform: 'scaleX(.1)' }, { transform: 'scaleX(-1)' }, { transform: 'scaleX(-.1)' }, NONE], 900); pose('m', 'mda'); await hop('m', 2, 10); },
        async case() { if (!sp.t) cup(46, .5); face(3); hop('m', 4, 8); hop('b', 4, 12); pose('u', 'takachikaB'); await hop('u', 3, 6); pose('u', 'takachika1'); await move('t', [{ filter: 'none' }, { filter: 'hue-rotate(-70deg) brightness(1.1) saturate(.8)' }], 900, { fill: 'forwards' }); const [x, y] = mid('t'); spark(x, y, 26, .7); face(5); await wait(600); },
        async deep() { await him(); if (!sp.t) cup(40, .46); await greets(); put('x', 'cup', 50, .46); sp.x.style.opacity = .75; await birth('x'); steam(); await wait(500); await move('x', [NONE, { transform: 'translateY(-14%) rotate(-14deg)' }, { transform: 'translateY(-14%) rotate(-30deg)' }, NONE], 1500); face(5); await wait(300); },
      };
      return { ACT, WHOLE };
    },
  };
  root.GrimmerglenActs = Object.freeze(ACTS);
})(typeof window !== 'undefined' ? window : globalThis);
