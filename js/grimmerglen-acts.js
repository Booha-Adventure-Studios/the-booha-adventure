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
  };
  root.GrimmerglenActs = Object.freeze(ACTS);
})(typeof window !== 'undefined' ? window : globalThis);
