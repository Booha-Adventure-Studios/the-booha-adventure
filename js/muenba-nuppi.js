/* Nuppi speaks. The player hears him, sees his few words, and chooses with one tap:
   which level, which way next. js/muenba.js decides what is true and what happens;
   this file only shows it. Voices: js/muenba-catch-sound.js.

     MuenbaNuppi.show({ clip, en, jp,          what he says (clip: 'nuppi/hello'); jp in kana
                        ghosts, home, find,    all five; ids that are home; the one to look for
                        levels: { now, done, pick },   the three levels, or nothing
                        buttons: [{ en, jp, go, quiet }] })
     MuenbaNuppi.hide()
                        orbs: 3                  shown beside the one just caught (find)
                        pic, mood, note          an angry ghost in Nuppi's place, and the score
     MuenbaNuppi.talk(d) -> { inRoom(), afterGift(), caught(ghost, orbs, go), angry(x) }   the conversation */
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

  // A replay is locked while Nuppi speaks, and for at least this long after a click.
  const REPLAY_COOLDOWN_MS = 650;
  let talking = false, replayUntil = 0, replayTimer = 0;
  function updateReplay() {
    const button = box.querySelector('.mn-again');
    if (button) button.disabled = talking || root.performance.now() < replayUntil;
  }
  function hold(on) {
    talking = on; box.classList.toggle('talking', on);
    box.querySelectorAll('button').forEach(b => { b.disabled = on; });
    updateReplay();
  }
  function resetReplay() { root.clearTimeout(replayTimer); replayTimer = 0; replayUntil = 0; }

  // His other lines come quietly while he says the first one, so the next is ready in time.
  // What did not come is asked for again at a later line, not more than every 20 seconds.
  let askedAt = -Infinity;
  function fetchRest() {
    const now = root.performance.now();
    if (now - askedAt < 20000) return;
    askedAt = now;
    Sound.loadNuppi();
  }

  async function speak(scene, words, mine, replay = false) {
    if (mine !== turn || (replay && (talking || root.performance.now() < replayUntil))) return;
    if (replay) {
      replayUntil = root.performance.now() + REPLAY_COOLDOWN_MS;
      root.clearTimeout(replayTimer);
      replayTimer = root.setTimeout(() => { if (mine === turn) updateReplay(); }, REPLAY_COOLDOWN_MS);
    }
    hold(true);
    try {
      // A cached line plays immediately. An unrelated missing recording cannot hold the buttons.
      if (scene.clip && !Sound.heard(scene.clip)) {
        await Promise.race([Sound.loadNuppi(scene.clip), new Promise(r => root.setTimeout(r, 1500))]);
      }
      if (!replay) fetchRest();
      if (mine !== turn) return;
      const seconds = scene.clip && Sound.heard(scene.clip) ? Sound.seconds(scene.clip) : 0;
      const each = Math.min(420, seconds * 850 / words.length || 110);
      words.forEach(w => w.classList.remove('on'));
      words.forEach((w, i) => root.setTimeout(() => { if (mine === turn) w.classList.add('on'); }, 120 + i * each));
      Sound.hush();
      if (seconds) await Sound.say(scene.clip);
    } catch (_) {
      // An unavailable recording must never make a dialog unusable.
      if (mine === turn) { Sound.hush(); words.forEach(w => w.classList.add('on')); }
    } finally {
      if (mine === turn) {
        hold(false);
        if (!replay) {
          const first = box.querySelector('.mn-level.now') || box.querySelector('.mn-level, .mn-go button');
          if (first) first.focus({ preventScroll: true });
        }
      }
    }
  }

  async function show(scene) {
    const mine = ++turn;
    talking = false; resetReplay(); Sound.hush();
    if (!box.isConnected) document.body.appendChild(box);
    box.textContent = ''; box.hidden = false;
    const nuppi = node('img', scene.pic ? 'mn-angry' : 'mn-nuppi'); nuppi.src = scene.pic || 'assets/img/wanderers/nuppi-2.webp'; nuppi.alt = scene.pic ? '' : 'Nuppi';
    box.className = scene.pic ? `mn-danger ${scene.mood || ''}` : '';
    const side = node('div', 'mn-side'), line = node('p', 'mn-line'), words = scene.en.split(' ').map(w => node('span', 'mn-w', w));
    words.forEach(w => line.append(w, ' '));
    const again = press('mn-again', 'Listen again', 'もういちど きく', () => speak(scene, words, mine, true));
    again.hidden = !scene.clip;
    side.append(line, Object.assign(node('p', 'mn-jp', scene.jp), { lang: 'ja' }), again);
    const find = scene.find && scene.ghosts.find(g => g.id === scene.find);
    if (find) {
      const card = node('div', 'mn-find'), pic = node('img'); pic.src = find.img; pic.alt = '';
      const who = node('div'); who.append(node('b', '', find.name), Object.assign(node('span', '', find.kana), { lang: 'ja' }));
      if (scene.orbs) {
        who.append(node('div', 'mn-orbs'));
        for (let i = 0; i < scene.orbs; i++) { const orb = node('i'); orb.style.animationDelay = `${.5 + i * .4}s`; who.lastChild.append(orb); }
      }
      card.append(pic, who); side.append(card);
    }
    if (scene.note) side.append(node('p', 'mn-note', scene.note));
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
    const band = node('div', find ? 'mn-band seek' : 'mn-band');
    if (!scene.pic) scene.ghosts.forEach(g => { const pic = node('img', scene.home.includes(g.id) ? 'home' : g.id === scene.find ? 'find' : ''); pic.src = g.img; pic.alt = scene.home.includes(g.id) ? `${g.name} is home` : ''; band.append(pic); });
    box.append(node('div', 'mn-bg'), nuppi, side, band);
    const first = side.querySelector('.mn-level.now') || side.querySelector('.mn-level, .mn-go button');
    if (first) first.focus({ preventScroll: true });
    // Keep the same lock for the initial line and any replay.
    return speak(scene, words, mine);
  }
  function hide() { if (box.hidden) return; turn += 1; talking = false; resetReplay(); Sound.hush(); box.hidden = true; box.textContent = ''; }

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

    // All five are home. Only when every level is done is the week over.
    function weekDone() {
      const over = d.allDone();
      scene({ clip: 'nuppi/all-five', en: 'Listen. The whole cemetery is singing.', jp: `きいて。おはか ぜんぶが うたっているよ。${over ? 'また らいしゅう きてね。' : ''}`,
        buttons: over ? [{ en: 'See you next week', jp: 'また らいしゅう', go: () => d.close() }]
          : [{ en: 'Try another level', jp: 'ほかの レベルも やってみる', go: () => { d.tap(); if (d.target()) target(); else levels(null, 'Which level?', 'どの レベルに する？'); } }, leave] });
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

    // Right after a ghost is caught, out in the cemetery: his voice, and one way to go.
    function caught(ghost, orbs, go) {
      scene({ clip: 'nuppi/danger', en: 'Run. They can hear your heart.', jp: 'はしって！ しんぞうの おとが きこえているよ。', find: ghost.id, orbs,
        buttons: [{ en: 'Run to Nuppi', jp: 'ヌーピーの ところへ はしる', go: () => { d.tap(); go(); } }] });
    }

    /* A ghost caught Booha. x: { pic, name, kana, carrying, canHide, how: '' | 'won' | 'lost' | 'robbed', accuracy, need,
       fight, hide, back, on }: what happened, and what each button does. */
    function angry(x) {
      const go = (en, jp, act, quiet) => ({ en, jp, quiet, go: () => { d.tap(); hide(); act(); } });
      const say = {
        won: ['You did it! It ran away.', 'やったね！ おばけは にげていったよ。'],
        lost: ['That ghost is strong! Try again?', 'おばけが つよいね！ もういちど やってみる？'],
        robbed: ['It took the orbs! Go and see Nuppi.', 'オーブを とられちゃった！ ヌーピーの ところへ もどろう。'],
      }[x.how] || (x.carrying ? ['It wants your orbs! Fight with the beat!', 'オーブを とられちゃう！ リズムで たたかおう！'] : [`${x.name || 'It'} caught you! Fight with the beat!`, `${x.kana ? `${x.kana}に ` : ''}つかまった！ リズムで たたかおう！`]);
      show({
        ghosts: d.ghosts, home: [], pic: x.pic, mood: x.how || 'got', en: say[0], jp: say[1],
        note: x.how && Number.isFinite(x.accuracy) ? `${x.accuracy}%${x.how === 'won' ? '' : `  →  ${x.need}%`}` : '',
        buttons: x.how === 'won' ? [go('Keep going', 'すすむ', x.on)]
          : x.how === 'robbed' ? [go('Back to Nuppi', 'ヌーピーの ところへ もどる', x.on)]
          : [go(x.how ? 'Try again' : 'Fight', x.how ? 'もういちど' : 'たたかう', x.fight), x.canHide && go('Hide', 'かくれる', x.hide, true), x.how && go('Back to Nuppi', 'ヌーピーの ところへ もどる', x.back, true)].filter(Boolean)
      });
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
    return { inRoom, afterGift, caught, angry };
  }

  const style = document.createElement('style');
  style.id = 'muenba-nuppi-style';
  style.textContent = `
@font-face{font-family:'Muenba Title';font-weight:900;font-display:swap;src:url('assets/fonts/cinzel-900.woff2') format('woff2')}
#muenba-nuppi{--gold:#ffd27a;--ink:#17130f;--g:min(20vh,17vw);--b:min(15vh,11vw);position:fixed;top:0;right:0;bottom:0;left:0;z-index:216;display:grid;grid-template-columns:minmax(0,36%) minmax(0,1fr);grid-template-rows:minmax(0,1fr) auto;overflow:hidden;background:#050807;color:#f4ecd8;font:17px/1.4 Andika,Futura,'Century Gothic','Hiragino Maru Gothic ProN','Noto Sans JP',sans-serif;font-size:clamp(15px,min(1.45vw,2.2vh),32px);padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)}
#muenba-nuppi[hidden]{display:none}#muenba-nuppi *{box-sizing:border-box}#muenba-nuppi [hidden]{display:none}
.mn-bg{position:absolute;top:0;right:0;bottom:0;left:0;background:linear-gradient(rgba(4,8,7,.72),rgba(4,8,7,.86)),url(assets/img/muenba/room_01.webp) 50% 45%/cover}
.mn-nuppi{position:relative;grid-row:1/3;align-self:center;justify-self:center;width:100%;height:92vh;object-fit:contain;padding:0 0 0 .6em}
.mn-side{position:relative;align-self:center;padding:1.4em 2.2em 1em 1.6em;max-width:58em;overflow-y:auto;max-height:100%}
.mn-line{margin:0;font:900 2.7em/1.16 'Muenba Title',Georgia,serif;color:#fdf3dc}
.mn-w{display:inline-block;opacity:.12;transition:opacity .22s}.mn-w.on{opacity:1}
.mn-jp{margin:.45em 0 .9em;font-size:1.15em;color:#cfdcd2}
#muenba-nuppi button{font:inherit;color:inherit;cursor:pointer;touch-action:manipulation;text-align:center}
#muenba-nuppi button b{display:block;font-weight:700;line-height:1.2}#muenba-nuppi button span{display:block;font-size:max(12px,.72em);line-height:1.35}
#muenba-nuppi button{transition:opacity .25s}#muenba-nuppi button:disabled{opacity:.38;cursor:default}#muenba-nuppi button:focus-visible{outline:3px solid var(--gold);outline-offset:3px}
#muenba-nuppi .mn-again{position:relative;z-index:2;min-height:44px;padding:.3em 1.2em;border:1px solid rgba(255,210,122,.45);border-radius:3em;background:rgba(6,10,8,.6)}
.mn-levels,.mn-go{display:flex;flex-wrap:wrap;margin:1.1em -.4em 0}.mn-levels button,.mn-go button{margin:.4em}
.mn-levels button{flex:1 1 7em;padding:.7em .6em .8em;border:0;border-radius:4px;background:linear-gradient(175deg,#f6eedb,#d8c9a4);color:var(--ink)!important}
.mn-levels b{font-size:1.45em}.mn-levels i{display:block;margin-top:.45em;font-size:.9em;font-style:normal;line-height:1.25;color:#5b4a2e}.mn-levels em{display:block;font-size:.8em;font-style:normal;font-weight:700;color:#7a3f08}
.mn-levels .now{box-shadow:0 0 0 4px var(--gold)}
.mn-go button{min-height:56px;min-width:8.5em;padding:.5em 1.6em;border:0;border-radius:3em;background:var(--gold);color:var(--ink)!important}.mn-go b{font-size:1.2em}
.mn-go button.quiet{background:rgba(6,10,8,.7);color:#f4ecd8!important;border:1px solid rgba(255,210,122,.45)}.mn-go .quiet b{font-size:1em}
.mn-find{display:flex;align-items:center;margin-top:1.1em}.mn-find b{display:block;font:900 2.4em/1.1 'Muenba Title',Georgia,serif;color:var(--gold)}
.mn-find img{pointer-events:none;width:auto;height:calc(var(--g)*1.6);margin:calc(var(--g)*-.3) calc(var(--g)*-.22) calc(var(--g)*-.3) calc(var(--g)*-.42)}
.mn-orbs{display:flex;margin-top:.5em}.mn-orbs i{width:1.7em;height:1.7em;margin-right:.6em;border-radius:50%;background:radial-gradient(circle at 38% 34%,#fffdf0,#ffe08a 38%,#e09a2c 72%);box-shadow:0 0 1em rgba(255,200,90,.7);opacity:0;animation:mn-orb .5s ease-out forwards}
@keyframes mn-orb{0%{opacity:0;transform:translate(-3em,.6em) scale(.3)}70%{opacity:1;transform:scale(1.25)}100%{opacity:1;transform:none}}
.mn-band{position:relative;pointer-events:none;grid-column:2;display:flex;justify-content:center;padding-bottom:1em}.mn-band img{width:auto;height:calc(var(--b)*1.6);margin:calc(var(--b)*-.3) calc(var(--b)*-.36);opacity:.2;filter:brightness(.6)}.mn-band img.home{opacity:1;filter:none}.mn-band.seek img{opacity:.14}.mn-band.seek img.home{opacity:.5;filter:brightness(.8)}.mn-band.seek img.find{position:relative;z-index:1;opacity:1;filter:drop-shadow(0 0 1.1em rgba(255,210,122,.95));transform:scale(1.22);transform-origin:50% 70%}
.mn-danger .mn-bg{background:radial-gradient(circle at 24% 50%,rgba(140,14,24,.75),rgba(22,2,5,.95) 70%),url(assets/img/muenba/room_07.webp) 50% 45%/cover}
.mn-angry{position:relative;grid-row:1/3;align-self:center;justify-self:center;--a:min(190vh,116vw);width:auto;height:var(--a);max-width:none;margin:calc(var(--a)*-.3);animation:mn-grab .34s cubic-bezier(.2,1.5,.5,1),mn-shake .13s linear .3s 8}
@keyframes mn-grab{from{transform:scale(.2);opacity:0}}@keyframes mn-shake{25%{transform:translate(1vh,-.7vh)}75%{transform:translate(-1vh,.7vh)}}
.mn-danger.won .mn-angry{animation:mn-flee 1.5s ease-in .5s forwards}@keyframes mn-flee{to{transform:translate(-60vw,-30vh) scale(.3);opacity:0}}
.mn-danger.won .mn-bg{background:linear-gradient(rgba(4,8,7,.6),rgba(4,8,7,.86)),url(assets/img/muenba/room_07.webp) 50% 45%/cover}
.mn-note{margin:0;font:900 2em/1.2 'Muenba Title',Georgia,serif;color:var(--gold)}
@media(max-height:480px){#muenba-nuppi{--g:24vh}.mn-side{padding:.6em 1em .6em .4em}.mn-band{display:none}.mn-line{font-size:1.6em}.mn-jp{font-size:1em;margin:.2em 0 .5em}.mn-levels,.mn-go,.mn-find{margin-top:.5em}.mn-levels button{padding:.4em}.mn-go button{min-height:48px}}
@media(orientation:portrait){#muenba-nuppi{--g:15vh;--b:min(10vh,15vw);font-size:clamp(16px,2.4vw,26px);grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr) auto}.mn-angry{--a:62vh;grid-row:1;margin:calc(var(--a)*-.23) calc(var(--a)*-.3) calc(var(--a)*-.25)}.mn-nuppi{grid-row:1;height:28vh;margin-top:1vh;padding:0}.mn-side{padding:.6em 1.3em;align-self:start;text-align:center;justify-self:center}.mn-line{font-size:1.8em}.mn-levels,.mn-go,.mn-find{justify-content:center}.mn-levels button{flex-basis:6em}.mn-band{grid-column:1}}
@media(prefers-reduced-motion:reduce){.mn-angry,.mn-danger.won .mn-angry{animation:none}.mn-w{transition:none}.mn-orbs i{animation-duration:.01s}}`;
  document.head.appendChild(style);
  root.MuenbaNuppi = Object.freeze({ show, talk, hide, open: () => !box.hidden, talking: () => talking });
})(typeof window !== 'undefined' ? window : globalThis);
