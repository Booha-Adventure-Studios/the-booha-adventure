/* Nuppi speaks. The player hears him, sees his few words, and chooses with one tap:
   which level, which way next. js/muenba.js decides what is true and what happens;
   this file only shows it. Voices: js/muenba-catch-sound.js.

     MuenbaNuppi.show({ clip, en, jp,          what he says (clip: 'nuppi/hello'); jp in kana
                        ghosts, home, find,    all five; ids that are home; the one to look for
                        levels: { now, done, pick },   the three levels, or nothing
                        buttons: [{ en, jp, go, quiet }] })
     MuenbaNuppi.hide()
     MuenbaNuppi.talk(d) -> { inRoom(), afterGift() }     the conversation itself */
(function (root) {
  'use strict';
  const document = root.document, Sound = root.MuenbaCatchSound;
  if (!document || !document.head || !Sound) return;
  const LEVELS = [['start', 'Starter', 'はじめて', 'I see two roads.'], ['fresh', 'Case', 'じけん', 'I hid behind a stone.'], ['deep', 'Deep', 'ふかい', 'If I choose the left road…']];
  const box = document.createElement('div');
  box.id = 'muenba-nuppi'; box.hidden = true;
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Nuppi');
  let turn = 0;
  const node = (tag, className, text) => { const el = document.createElement(tag); if (className) el.className = className; if (text) el.textContent = text; return el; };
  function press(className, en, jp, go) {
    const b = node('button', className); b.type = 'button';
    b.append(node('b', '', en), Object.assign(node('span', '', jp), { lang: 'ja' }));
    b.addEventListener('click', go);
    return b;
  }

  function speak(scene, words, mine) {
    const seconds = Sound.heard(scene.clip) ? Sound.seconds(scene.clip) : 0, each = Math.min(420, seconds * 850 / words.length || 110);
    words.forEach(w => w.classList.remove('on'));
    words.forEach((w, i) => root.setTimeout(() => { if (mine === turn) w.classList.add('on'); }, 120 + i * each));
    Sound.hush();
    if (seconds) Sound.say(scene.clip);
  }

  async function show(scene) {
    const mine = ++turn;
    if (!box.isConnected) document.body.appendChild(box);
    box.textContent = ''; box.hidden = false;
    const nuppi = node('img', 'mn-nuppi'); nuppi.src = 'assets/img/wanderers/nuppi-2.webp'; nuppi.alt = 'Nuppi';
    const side = node('div', 'mn-side'), line = node('p', 'mn-line'), words = scene.en.split(' ').map(w => node('span', 'mn-w', w));
    words.forEach(w => line.append(w, ' '));
    const again = press('mn-again', 'Listen again', 'もういちど きく', () => speak(scene, words, mine));
    again.hidden = !scene.clip;
    side.append(line, Object.assign(node('p', 'mn-jp', scene.jp), { lang: 'ja' }), again);
    const find = scene.find && scene.ghosts.find(g => g.id === scene.find);
    if (find) {
      const card = node('div', 'mn-find'), pic = node('img'); pic.src = find.img; pic.alt = '';
      const who = node('div'); who.append(node('b', '', find.name), Object.assign(node('span', '', find.kana), { lang: 'ja' }));
      card.append(pic, who); side.append(card);
    }
    if (scene.levels) {
      const row = node('div', 'mn-levels');
      LEVELS.forEach(([id, en, jp, sample]) => {
        const b = press('mn-level' + (id === scene.levels.now ? ' now' : ''), en, jp, () => scene.levels.pick(id));
        b.append(node('i', '', sample)); b.dataset.level = id;
        if (scene.levels.done.includes(id)) { b.classList.add('done'); b.append(Object.assign(node('em', '', 'All five sung'), { lang: 'en' })); }
        row.append(b);
      });
      side.append(row);
    }
    if (scene.buttons && scene.buttons.length) {
      const row = node('div', 'mn-go');
      scene.buttons.forEach(x => row.append(press(x.quiet ? 'quiet' : '', x.en, x.jp, x.go)));
      side.append(row);
    }
    const band = node('div', 'mn-band');
    scene.ghosts.forEach(g => { const pic = node('img', scene.home.includes(g.id) ? 'home' : g.id === scene.find ? 'find' : ''); pic.src = g.img; pic.alt = scene.home.includes(g.id) ? `${g.name} is home` : ''; band.append(pic); });
    box.append(node('div', 'mn-bg'), nuppi, side, band);
    const first = side.querySelector('.mn-level.now, .mn-level, .mn-go button');
    if (first) first.focus({ preventScroll: true });
    // He speaks as soon as his voice is here; the words do not wait longer than a moment.
    if (scene.clip) await Promise.race([Sound.loadNuppi(), new Promise(r => root.setTimeout(r, 1500))]);
    if (mine === turn) speak(scene, words, mine);
  }
  function hide() { if (box.hidden) return; turn += 1; Sound.hush(); box.hidden = true; box.textContent = ''; }

  /* ── The conversation. d: what js/muenba.js knows and can do ── */
  function talk(d) {
    function scene(what) {
      const weekly = d.weekly();
      show({
        ghosts: d.ghosts,
        home: d.ghosts.filter(ghost => weekly.ghostsFound?.[ghost.id]).map(ghost => ghost.id),
        ...what
      });
    }

    const leave = { en: 'Not now', jp: 'あとで', quiet: true, go: () => d.close() };

    // The first thing he asks, and later behind "Change level".
    function levels(clip = 'nuppi/hello', en = 'Five ghosts lost their rhythm. Can you hear them?', jp = '5ひきの おばけが リズムを なくしたんだ。きこえる？ レベルを えらんでね。') {
      scene({
        clip, en, jp,
        levels: {
          now: d.level(),
          done: d.modes.filter(mode => !d.levelHasGhosts(mode)),
          pick: mode => { d.tap(); d.setLevel(mode); target(); }
        },
        buttons: [leave]
      });
    }

    // Who to listen for. Going means the hunt is on.
    function target() {
      const hunt = d.target();
      if (!hunt) {
        if (d.allDone()) weekDone();
        else levels(null, 'All five sang at this level. Try another one!', 'この レベルは ぜんぶ できたよ。ほかの レベルを えらんでね。');
        return;
      }
      const story = root.MuenbaStories?.[hunt.ghost.id];
      const line = {
        tinklet: ['Listen for a bell that rings too soon.', 'はやく なりすぎる ベルを さがして。'],
        fuzzle: ['Listen for a drum that never finishes.', 'さいごまで なりおわらない たいこを さがして。'],
        glimmer: ['Listen for a sound that comes back again.', 'なんども かえってくる おとを さがして。'],
        nibsy: ['Listen for a noise in the wrong place.', 'へんな ところで なる おとを さがして。'],
        twiddle: ['Listen for a tune that turns around.', 'ぐるぐる まわる うたを さがして。']
      }[hunt.ghost.id] || [`Find ${hunt.ghost.name}.`, `${hunt.ghost.kana}を さがして。`];
      scene({
        clip: story ? `nuppi/${story.hunt}` : null, en: line[0], jp: line[1], find: hunt.ghost.id,
        buttons: [
          { en: "Let's go", jp: 'いこう！', go: () => {
            d.tap();
            const weekly = d.weekly();
            const already = weekly.huntAccepted === true && weekly.activeHuntGhostId === hunt.ghost.id;
            if (already || d.accept(hunt)) d.close();
          } },
          { en: 'Change level', jp: 'レベルを かえる', quiet: true, go: () => { d.tap(); levels(null, 'Which level?', 'どの レベルに する？'); } }
        ]
      });
    }

    function weekDone() {
      scene({ clip: 'nuppi/all-five', en: 'Listen. The whole cemetery is singing.', jp: 'きいて。おはか ぜんぶが うたっているよ。また らいしゅう きてね。',
        buttons: [{ en: 'See you next week', jp: 'また らいしゅう', go: () => d.close() }] });
    }

    function inRoom() {
      const weekly = d.weekly();
      if (Number(weekly.orbsPending) > 0) {
        scene({ clip: 'nuppi/return', en: "You're safe here. Give the song to me.", jp: 'ここは あんぜんだよ。うたを わたして。',
          buttons: [{ en: 'Give the song', jp: 'うたを わたす', go: () => d.give() }, leave] });
      } else if (weekly.huntAccepted === true && d.target()) target();
      else if (!d.target() && d.allDone()) weekDone();
      else levels();
    }

    function afterGift() {
      const found = d.weekly().ghostsFound || {};
      if (d.ghosts.every(ghost => found[ghost.id])) { weekDone(); return; }
      scene({ clip: 'nuppi/thanks', en: 'One more for the band. Thank you.', jp: 'バンドの なかまが ふえたよ。ありがとう。',
        buttons: [
          { en: 'Find another ghost', jp: 'つぎの おばけを さがす', go: () => { d.tap(); target(); } },
          // The ghosts do not calm down until the next hint is taken.
          { ...leave, go: () => { d.alert(); d.close(); } }
        ] });
    }
    return { inRoom, afterGift };
  }

  const style = document.createElement('style');
  style.id = 'muenba-nuppi-style';
  style.textContent = `
@font-face{font-family:'Muenba Title';font-weight:900;font-display:swap;src:url('assets/fonts/cinzel-900.woff2') format('woff2')}
#muenba-nuppi{--gold:#ffd27a;--ink:#17130f;--u:min(1vw,1.5vh);position:fixed;top:0;right:0;bottom:0;left:0;z-index:216;display:grid;grid-template-columns:minmax(0,34%) minmax(0,1fr);grid-template-rows:minmax(0,1fr) auto;overflow:hidden;background:#050807;color:#f4ecd8;font:17px/1.4 Andika,Futura,'Century Gothic','Hiragino Maru Gothic ProN','Noto Sans JP',sans-serif;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)}
#muenba-nuppi[hidden]{display:none}#muenba-nuppi *{box-sizing:border-box}#muenba-nuppi [hidden]{display:none}
.mn-bg{position:absolute;top:0;right:0;bottom:0;left:0;background:linear-gradient(rgba(4,8,7,.72),rgba(4,8,7,.86)),url(assets/img/muenba/room_01.webp) 50% 45%/cover}
.mn-nuppi{position:relative;grid-row:1/3;align-self:end;justify-self:center;width:auto;max-width:112%;height:min(82vh,720px);object-fit:contain;object-position:50% 100%}
.mn-side{position:relative;align-self:center;padding:3vh 4vw 1vh 1vw;max-width:900px;overflow-y:auto;max-height:100%}
.mn-line{margin:0;font:900 clamp(25px,calc(var(--u)*4.4),56px)/1.16 'Muenba Title',Georgia,serif;color:#fdf3dc}
.mn-w{display:inline-block;opacity:.12;transition:opacity .22s}.mn-w.on{opacity:1}
.mn-jp{margin:.35em 0 .7em;font-size:clamp(15px,calc(var(--u)*1.8),22px);color:#cfdcd2}
#muenba-nuppi button{font:inherit;color:inherit;cursor:pointer;touch-action:manipulation;text-align:center}
#muenba-nuppi button b{display:block;font-weight:700;line-height:1.2}#muenba-nuppi button span{display:block;font-size:14px;line-height:1.3}
#muenba-nuppi button:focus-visible{outline:3px solid var(--gold);outline-offset:3px}
#muenba-nuppi .mn-again{min-height:44px;padding:4px 18px;border:1px solid rgba(255,210,122,.45);border-radius:22px;background:rgba(6,10,8,.6);margin-bottom:2vh}.mn-again b{font-size:15px}#muenba-nuppi .mn-again span{font-size:12px}
.mn-levels,.mn-go{display:flex;flex-wrap:wrap;margin:-6px}.mn-levels button,.mn-go button{margin:6px}
.mn-levels button{flex:1 1 150px;padding:12px 12px 14px;border:0;border-radius:4px;background:linear-gradient(175deg,#f6eedb,#d8c9a4);color:var(--ink)!important;font-size:clamp(20px,calc(var(--u)*2.5),30px)!important}
.mn-levels i{display:block;margin-top:.35em;font-size:15px;font-style:normal;line-height:1.25;color:#5b4a2e}.mn-levels em{display:block;font-size:13px;font-style:normal;font-weight:700;color:#7a3f08}
.mn-levels .now{box-shadow:0 0 0 4px var(--gold)}
.mn-go{margin-top:1vh}.mn-go button{min-height:56px;min-width:150px;padding:8px 26px;border:0;border-radius:30px;background:var(--gold);color:var(--ink)!important;font-size:20px!important}
.mn-go button.quiet{background:rgba(6,10,8,.7);color:#f4ecd8!important;border:1px solid rgba(255,210,122,.45);font-size:17px!important}
.mn-find{display:flex;align-items:center;margin:0 0 1.5vh}.mn-find img{width:auto;height:min(44vh,360px);margin:-9vh -5vh -10vh -11vh}.mn-find b{display:block;font:900 clamp(24px,calc(var(--u)*4),46px)/1.1 'Muenba Title',Georgia,serif;color:var(--gold)}
.mn-band{position:relative;grid-column:2;display:flex;justify-content:center;padding-bottom:1vh}.mn-band{overflow:hidden}.mn-band img{width:auto;height:min(26vh,210px);margin:-6vh min(-6vh,-3vw) -7vh;opacity:.2;filter:brightness(.6)}.mn-band img.home{opacity:1;filter:none}.mn-band img.find{opacity:.6;filter:none}
@media(max-height:480px){.mn-nuppi{height:92vh}.mn-side{padding:8px 14px 0 4px}.mn-band{display:none}.mn-line{font-size:22px}.mn-jp{font-size:14px;margin:.2em 0 .4em}#muenba-nuppi .mn-again{margin-bottom:8px}.mn-find img{height:44vh}.mn-levels button{padding:8px}.mn-go button{min-height:48px}}
@media(orientation:portrait){.mn-find img{height:30vh;margin:-7vh -4vh -7vh -6vh}.mn-band img{height:17vh;margin:-4vh -4.4vh -4vh}#muenba-nuppi{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr) auto}.mn-nuppi{grid-row:1;height:27vh;margin-top:1vh}.mn-side{padding:1vh 5vw;align-self:start;text-align:center;justify-self:center}.mn-levels,.mn-go,.mn-find{justify-content:center}.mn-band{grid-column:1}}
@media(prefers-reduced-motion:reduce){.mn-w{transition:none}}`;
  document.head.appendChild(style);
  root.MuenbaNuppi = Object.freeze({ show, talk, hide, open: () => !box.hidden });
})(typeof window !== 'undefined' ? window : globalThis);
