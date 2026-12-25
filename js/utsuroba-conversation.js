/* ============================================================
   Drifter conversations
   js/utsuroba-conversation.js  (utsuroba.html; karasuki.html for the clues)

   planFor      no screen code: from the state of the week and the quest to
                the lines a Drifter says and the buttons that follow.
   createFace   the mouth that follows the voice, and the blinking eyes.
   createScene  the Drifter standing large beside a card. Each line is spoken,
                its words appear with the voice, and the Japanese follows.
   showAngry    the notice after mashing ended a quest.

   Listening rules: a line that has not been heard this week plays to its end,
   and the buttons wait for it. Lines already heard can be skipped with a tap,
   and when all of them have been heard the buttons are there from the start.
   The close button always works. A line that can't play (no network, no
   recording) is typed out instead and never holds anyone back.

   Voices and the heard list: js/utsuroba-voice.js. Quest state, saving and
   music stay in js/utsuroba.js. Tests: tests/utsuroba-conversation.test.cjs.
   ============================================================ */
(function (root) {
  'use strict';

  // The breath between two lines belongs to the character.
  const GAP_MS = { ks: 750, nto: 280, cg: 950, bh: 550, bk: 480, ph: 420 };
  const FIRST_MS = 420;        // the Drifter arrives, then speaks
  const REACT_MS = 1100;       // a reaction is seen before the next words
  const TYPE_MS = 38;          // per letter, when there is no voice
  const SKIP_MS = 350;         // two skips are never closer than this
  const BUTTON_MS = 450;       // new buttons ignore a tap already on its way
  const ANGRY_MS = 3600;

  /* ── What is said, and what can be done ─────────────────────────────────
     Every week is a fresh start: a memory found before is asked for again like
     a new one. s: { id, quest, weekStatus: 'complete' | 'resting' | '',
     hasMemories }
     mode picks the greeting (idle, offer, restored; null = straight to the
     point), quest the line that follows it, actions the buttons. */
  function planFor(s) {
    const mine = !!(s.quest && s.quest.active === s.id);
    if (s.weekStatus === 'complete') return { mode: 'restored', quest: 'completed', actions: ['close'] };
    if (s.weekStatus === 'resting') return { mode: 'idle', quest: 'resting', actions: ['close'] };
    if (!s.hasMemories) return { mode: 'idle', quest: 'allFound', actions: ['close'] };
    if (mine && s.quest.state === 'reading') return { mode: null, quest: 'reading', actions: ['resume'] };
    if (mine && s.quest.state === 'collected') return { mode: null, quest: 'collected', actions: ['give', 'notYet', 'cancel'] };
    if (mine) return { mode: null, quest: 'waiting', actions: ['keepHelping', 'cancel'] };
    if (s.quest) return { mode: 'idle', quest: 'friendFirst', actions: ['close'] };
    return { mode: 'offer', quest: null, actions: ['yes', 'no'] };
  }

  /* Heard it all this week already? Then only the opening and the point, not
     the whole conversation again. */
  function shorten(lines, heard) {
    return lines.length > 2 && lines.every(heard) ? [lines[0], lines[lines.length - 1]] : lines;
  }

  function escapeHTML(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // How loud a decoded clip is, every 50 ms, 0 to 1. The figure sways with it.
  function loudness(buffer) {
    if (!buffer) return null;
    const data = buffer.getChannelData(0);
    const step = Math.max(1, Math.round(buffer.sampleRate * 0.05));
    const out = [];
    let top = 0;
    for (let i = 0; i < data.length; i += step) {
      let sum = 0;
      let n = 0;
      for (let j = i; j < Math.min(data.length, i + step); j += 8) { sum += data[j] * data[j]; n += 1; }
      const level = Math.sqrt(sum / n);
      out.push(level);
      if (level > top) top = level;
    }
    return top ? out.map(level => level / top) : null;
  }

  /* ── A living face ──────────────────────────────────────────────────────
     Two pictures lie exactly over the Drifter and are clear apart from one
     spot: an open mouth that fits the speaking pose (spriteTalk) and closed
     eyes that fit the standing pose (spriteBlink). Only that spot changes, so
     the figure never jumps. host holds the poses. */
  const MOUTH = { open: 0.36, shut: 0.22, holdMs: 75 };
  const BLINK_MS = 130;
  function createFace(host, drifter, calm) {
    const layer = src => {
      const image = document.createElement('img');
      image.className = 'us-face';
      image.alt = '';
      image.src = src;
      host.appendChild(image);
      return image;
    };
    const alive = !calm && drifter.spriteTalk && drifter.spriteBlink;
    const mouth = alive ? layer(drifter.spriteTalk) : null;
    const eyes = alive ? layer(drifter.spriteBlink) : null;
    let key = '';
    let open = false;
    let changed = 0;
    let timer = 0;
    function setMouth(on) {
      open = on;
      changed = performance.now();
      mouth.classList.toggle('is-on', on);
    }
    function blink() {
      timer = setTimeout(() => {
        if (key === 'sprite1') eyes.classList.add('is-on');
        timer = setTimeout(() => { eyes.classList.remove('is-on'); blink(); }, BLINK_MS);
      }, 1800 + Math.random() * 3600);
    }
    if (alive) blink();
    return {
      // The pose now on screen; '' while it changes.
      pose(next) {
        key = next;
        if (!alive) return;
        eyes.classList.remove('is-on');
        if (key !== 'spriteSpeaking') setMouth(false);
      },
      // How loud the voice is at this moment, 0 to 1.
      loud(level) {
        if (!alive || key !== 'spriteSpeaking' || performance.now() - changed < MOUTH.holdMs) return;
        if (open ? level < MOUTH.shut : level > MOUTH.open) setMouth(!open);
      },
      quiet() { if (alive) setMouth(false); },
      stop() { clearTimeout(timer); },
    };
  }

  /* ── The scene ──────────────────────────────────────────────────────────
     d: { el, voice, mash, loudnessFor(id, text), canHear(id, text),
          isHeard(id, text), markHeard(id, text), typeTick(), onMash(id),
          onClose(), calm }
     view: { drifter, nameJP, eyebrow, trackHTML,
             lines: [{ en, jpHTML, from, fx, fresh }]: from = whose recording it
             is when not this Drifter's, fx = an effect on the voice, fresh =
             always listened to again and never put on the heard list,
             shape: another Drifter's picture that shows through this one,
             actions: [{ html, yes, run }], pose, restPose, ring, glow,
             look: 'memory' (a clue in Karasuki) or 'return', typeMs,
             intro(el): plays first and returns its length in ms,
             calmTaps: a reward, where excited tapping is no mash }
     Poses are the Drifter's sprite keys: sprite1, sprite2, spriteSpeaking,
     spriteReacting. */
  function createScene(d) {
    const { el, voice } = d;
    const now = () => performance.now();
    let view = null;
    let run = 0;               // goes up when the view changes or closes
    let index = -1;
    let done = false;          // every line has been said
    let phase = 'idle';        // idle | speaking | typing | gap | paused
    let skipping = false;
    let lastSkip = -Infinity;
    let sway = 0;              // requestAnimationFrame handle
    let poseWanted = '';
    let poseKey = 'sprite1';
    let face = null;
    let replayTimer = 0;
    const art = new Map();     // src -> Image, for the Drifter on screen

    const $ = selector => el.querySelector(selector);
    const later = (fn, ms) => { const mine = run; setTimeout(() => { if (mine === run) fn(); }, ms); };
    const id = () => view.drifter.id;
    const who = line => line.from || id();
    const free = line => !d.canHear(who(line), line.en) || (!line.fresh && d.isHeard(id(), line.en));

    el.addEventListener('pointerdown', event => {
      if (!view || event.target.closest('.dp-close-x')) return;
      if (!view.calmTaps && d.mash.tap()) d.onMash(id());
    }, true);
    el.addEventListener('click', event => {
      if (!view) return;
      if (event.target.closest('.dp-close-x')) { d.onClose(); return; }
      const replay = event.target.closest('.us-replay');
      if (replay) { replayLine(Number(replay.dataset.line)); return; }
      if (event.target.closest('.us-continue')) { resume(); return; }
      if (!event.target.closest('button')) skip();
    });

    /* ── Poses ── */
    function load(src) {
      if (!src) return null;
      let image = art.get(src);
      if (!image) {
        image = new Image();
        image.src = src;
        art.set(src, image);
      }
      return image;
    }
    function pose(key) {
      const src = view.drifter[key] || view.drifter.sprite1;
      if (poseWanted === src) return;
      poseWanted = src;
      poseKey = key;
      face.pose('');
      const mine = run;
      const image = load(src);
      const swap = () => {
        if (mine !== run || poseWanted !== src) return;
        const [front, back] = [$('.us-pose.is-on'), $('.us-pose:not(.is-on)')];
        if (!back) return;
        back.src = src;
        back.classList.add('is-on');
        if (front) front.classList.remove('is-on');
        face.pose(key);
      };
      if (image.complete && image.naturalWidth) swap();
      else image.addEventListener('load', swap, { once: true });
    }

    function startSway(levels, seconds) {
      stopSway();
      if (d.calm || !levels) return;
      const from = now();
      const mine = run;
      let level = 0;
      const step = () => {
        const t = (now() - from) / 1000;
        if (mine !== run || t > seconds) { stopSway(); return; }
        const loud = levels[Math.floor(t / 0.05)] || 0;
        face.loud(loud);
        level += (loud - level) * 0.28;
        $('.us-sway').style.transform =
          `translateY(${(-level * 1.5).toFixed(2)}%) rotate(${(Math.sin(t * 2.6) * level * 1.3).toFixed(2)}deg)`;
        sway = requestAnimationFrame(step);
      };
      sway = requestAnimationFrame(step);
    }
    function stopSway() {
      cancelAnimationFrame(sway);
      if (face) face.quiet();
      const figure = $('.us-sway');
      if (figure) figure.style.transform = '';
    }

    /* ── Lines ── */
    const row = i => $(`.us-line[data-line="${i}"]`);

    function addRow(i) {
      const line = view.lines[i];
      const item = document.createElement('div');
      item.className = 'us-line is-now';
      item.dataset.line = i;
      const replay = d.canHear(who(line), line.en)
        ? `<button class="us-replay" type="button" data-line="${i}" aria-label="Listen again: ${escapeHTML(line.en)}">▶</button>` : '';
      item.innerHTML = `${replay}<div class="us-words"><p class="dp-line-en" aria-live="polite"></p></div>`;
      el.querySelectorAll('.us-line.is-now').forEach(old => old.classList.remove('is-now'));
      $('.us-lines').appendChild(item);
    }

    // The whole line, with its Japanese.
    function complete(i) {
      const item = row(i);
      const line = view.lines[i];
      if (!item || item.dataset.full) return;
      item.dataset.full = '1';
      item.querySelector('.dp-line-en').textContent = line.en;
      if (line.jpHTML) item.querySelector('.us-words').insertAdjacentHTML('beforeend', `<p class="dp-line-jp" lang="ja">${line.jpHTML}</p>`);
      toEnd();
    }
    function toEnd() { const box = $('.us-lines'); box.scrollTop = box.scrollHeight; }

    // Letters appear over ms; then() only when nothing else ends the line.
    function type(i, ms, tick, then) {
      const words = row(i).querySelector('.dp-line-en');
      const text = view.lines[i].en;
      const from = now();
      let shown = 0;
      (function step() {
        if (!row(i) || row(i).dataset.full) return;
        if (tick) face.loud(Math.sin(now() / 85) > 0 && text[shown - 1] !== ' ' ? 1 : 0);   // no voice: the mouth keeps time with the letters
        const next = Math.min(text.length, Math.ceil(((now() - from) / ms) * text.length));
        if (next !== shown) {
          shown = next;
          words.textContent = text.slice(0, shown);
          if (tick && text[shown - 1] !== ' ') d.typeTick();
          toEnd();
        }
        if (shown >= text.length) { if (then) then(); return; }
        later(step, 33);
      })();
    }

    function gapThenNext() {
      phase = 'gap';
      const wait = GAP_MS[id()] || 450;
      if (wait > 450) pose(view.restPose || 'sprite1');
      later(next, wait);
    }

    function next() {
      index += 1;
      if (index >= view.lines.length) { finish(); return; }
      addRow(index);
      speak(index);
    }

    function speak(i) {
      const line = view.lines[i];
      if (document.hidden) { pause(i); return; }
      phase = 'speaking';
      skipping = false;
      const mine = run;
      const following = view.lines[i + 1];
      const said = voice.say(who(line), line.en, {
        fx: line.fx,
        start(seconds) {
          if (mine !== run) return;
          pose('spriteSpeaking');
          startSway(d.loudnessFor(who(line), line.en), seconds);
          type(i, seconds * 920, false);
          if (following) voice.prepare(who(following), following.en);
        },
        end(result) {
          if (mine !== run) return;
          stopSway();
          if (result === 'heard' && !line.fresh) d.markHeard(id(), line.en);
          if (result === 'heard' || (result === 'stopped' && skipping)) { complete(i); gapThenNext(); return; }
          if (result === 'unavailable') {
            if (row(i)?.dataset.full) { gapThenNext(); return; }
            phase = 'typing';
            pose('spriteSpeaking');
            type(i, line.en.length * (view.typeMs || TYPE_MS), true, () => { face.quiet(); complete(i); gapThenNext(); });
            return;
          }
          pause(i);            // cut off: this line has to be played again
        },
      });
      if (!said) pause(i);
    }

    function skip() {
      if (phase !== 'speaking' || !free(view.lines[index]) || now() - lastSkip < SKIP_MS) return;
      lastSkip = now();
      skipping = true;
      voice.stop();
    }

    function pause(i) {
      phase = 'paused';
      complete(i);
      pose(view.restPose || 'sprite1');
      $('.us-continue').hidden = false;
    }
    function resume() {
      if (phase !== 'paused') return;
      $('.us-continue').hidden = true;
      speak(index);
    }

    function finish() {
      phase = 'idle';
      done = true;
      pose(view.restPose || 'sprite1');
      showActions();
      el.classList.add('can-replay');
      toEnd();               // the replay buttons narrow the words, so lines may wrap again
      const mine = run;
      clearInterval(replayTimer);
      replayTimer = setInterval(() => {
        if (mine !== run) { clearInterval(replayTimer); return; }
        el.classList.toggle('is-resting', !voice.canReplay());
      }, 150);
    }

    function replayLine(i) {
      if (!done || !view.lines[i]) return;
      const mine = run;
      const line = view.lines[i];
      voice.replay(who(line), line.en, {
        fx: line.fx,
        start(seconds) {
          if (mine !== run) return;
          el.querySelectorAll('.us-line').forEach(item => item.classList.toggle('is-now', item === row(i)));
          pose('spriteSpeaking');
          startSway(d.loudnessFor(who(line), line.en), seconds);
        },
        end() {
          if (mine !== run) return;
          stopSway();
          pose(view.restPose || 'sprite1');
        },
      });
    }

    function showActions() {
      const area = $('.us-actions');
      if (area.classList.contains('is-on')) return;
      area.classList.add('is-on');
      const buttons = [...area.querySelectorAll('.dp-btn')];
      later(() => buttons.forEach(button => { button.disabled = false; }), BUTTON_MS);
      buttons.forEach((button, i) => button.addEventListener('click', () => {
        if (button.disabled) return;
        buttons.forEach(other => { other.disabled = true; });
        view.actions[i].run();
      }));
    }

    /* ── Open, change, close ── */
    function show(nextView) {
      const same = view && view.drifter === nextView.drifter;
      run += 1;
      voice.stop();
      view = nextView;
      index = -1;
      done = false;
      phase = 'idle';
      const { drifter } = view;
      if (!same) poseKey = (!view.intro && (view.pose || view.restPose)) || 'sprite1';
      const standing = same ? poseWanted : drifter[(!view.intro && (view.pose || view.restPose)) || 'sprite1'];
      el.classList.remove('can-replay', 'is-resting');
      el.classList.toggle('is-memory', view.look === 'memory');
      el.classList.toggle('is-return', view.look === 'return');
      el.classList.toggle('is-intro', !!view.intro);
      el.classList.toggle('is-false', !!view.shape);
      el.style.setProperty('--card-ring', view.ring || '#c8b48a');
      el.style.setProperty('--card-glow', view.glow || 'transparent');
      el.innerHTML = `
        <div class="us-figure is-${drifter.id}" aria-hidden="true"><div class="us-breath"><div class="us-sway">
          <img class="us-pose is-on" alt="" src="${escapeHTML(standing)}"><img class="us-pose" alt="">${view.shape ? `<img class="us-shape" alt="" src="${escapeHTML(view.shape)}">` : ''}
        </div></div></div>
        <div class="us-card${view.lines.length > 2 ? ' is-long' : ''}" style="--lines:${view.lines.length}">
          <button class="dp-close-x" type="button" aria-label="Close / 閉じる">✕</button>
          ${view.eyebrow ? `<p class="us-eyebrow">${view.eyebrow}</p>` : ''}
          <p class="dp-name-en">${escapeHTML(drifter.name)}</p>
          <p class="dp-name-kanji" lang="ja">${view.nameJP || ''}</p>
          ${view.trackHTML || ''}
          <div class="us-lines"></div>
          <button class="us-continue dp-btn yes" type="button" hidden>▶ Listen / <span lang="ja">きく</span></button>
          <div class="us-actions dp-btns">${view.actions.map(action =>
            `<button class="dp-btn ${action.yes ? 'yes' : 'no'}" type="button" disabled>${action.html}</button>`).join('')}</div>
        </div>`;
      poseWanted = standing;
      // A false memory has no life in its face: the voice speaks, the mouth doesn't.
      if (face) face.stop();
      face = createFace($('.us-sway'), drifter, d.calm || !!view.shape);
      face.pose(poseKey);
      if (!same) art.clear();
      ['spriteSpeaking', view.restPose || 'sprite1'].forEach(key => load(drifter[key]));
      const begin = () => {
        el.classList.remove('is-intro');
        if (view.pose) pose(view.pose);
        later(next, view.pose ? REACT_MS : FIRST_MS);
      };
      if (view.lines[0]) voice.prepare(who(view.lines[0]), view.lines[0].en);
      if (view.lines.every(free)) showActions();
      if (view.intro) later(begin, view.intro(el));
      else begin();
      later(() => load(drifter.spriteReacting), 1500);
      const close = $('.dp-close-x');
      if (close) try { close.focus({ preventScroll: true }); } catch (_) {}
    }

    function close() {
      run += 1;
      voice.stop();
      stopSway();
      clearInterval(replayTimer);
      if (face) face.stop();
      view = null;
      phase = 'idle';
      art.clear();
    }

    return {
      show,
      close,
      // The app went to the background: no voice from a hidden page. The line
      // waits behind a Listen button, because iPads may want a tap for sound.
      hidden() { if (view) voice.stop(); },
      isOpen: () => !!view,
    };
  }

  /* ── Booha is angry ─────────────────────────────────────────────────────
     Covers the world for a moment, so the last taps of a mash go nowhere. */
  function showAngry(questEnded, boohaSrc, then) {
    const box = document.createElement('div');
    box.className = 'us-angry';
    box.setAttribute('role', 'alert');
    box.innerHTML = `<img src="${escapeHTML(boohaSrc)}" alt=""><div class="us-angry-words">
      <p lang="ja">ブーハーが おこってるよ！ ゆっくりね。</p><p class="us-angry-en">Booha is angry! Slow down.</p>
      ${questEnded ? '<p lang="ja">クエストは おしまい。はじめから やってみよう。</p><p class="us-angry-en">The quest is over. Start again.</p>' : ''}</div>`;
    document.body.appendChild(box);
    setTimeout(() => { box.remove(); then(); }, ANGRY_MS);
  }

  const CSS = `
    .us-scene{position:fixed;inset:0;z-index:10000;overflow:hidden;font-family:'Georgia',serif;
      background:radial-gradient(ellipse at 28% 70%,rgba(8,4,16,.35),rgba(8,4,16,.78));
      opacity:0;visibility:hidden;pointer-events:none;transition:opacity .28s ease,visibility 0s linear .28s;
      -webkit-user-select:none;user-select:none;touch-action:manipulation;}
    .us-scene.open{opacity:1;visibility:visible;pointer-events:auto;transition-delay:0s;}
    .us-figure{position:absolute;left:0;bottom:0;width:42%;height:92%;pointer-events:none;
      transform:translateY(7%);opacity:0;transition:transform .5s cubic-bezier(.22,1,.36,1),opacity .35s ease;}
    .open .us-figure{transform:none;opacity:1;}
    .us-figure::before{content:'';position:absolute;left:50%;bottom:4%;width:115%;height:70%;transform:translateX(-50%);
      background:radial-gradient(ellipse,var(--card-glow,transparent),transparent 68%);opacity:.8;}
    .us-breath,.us-sway{position:absolute;inset:0;transform-origin:50% 100%;}
    .us-breath{animation:usBreath 4.2s ease-in-out infinite;}
    @keyframes usBreath{0%,100%{transform:scale(1)}50%{transform:scale(1.004,1.014)}}
    .us-pose{position:absolute;left:50%;bottom:0;height:100%;width:auto;max-width:none;transform:translateX(-50%);
      opacity:0;transition:opacity .16s ease .09s;filter:drop-shadow(0 10px 18px rgba(0,0,0,.5));}
    .us-pose.is-on{opacity:1;transition-delay:0s;z-index:1;}
    .us-pose:not([src]){display:none;}
    .us-face{position:absolute;left:50%;bottom:0;height:100%;width:auto;max-width:none;transform:translateX(-50%);z-index:2;pointer-events:none;opacity:0;transition:opacity .04s linear;}
    .us-face.is-on{opacity:1;}
    .us-card{position:absolute;right:max(3%,env(safe-area-inset-right,0px));top:50%;transform:translateY(-50%);
      width:min(54%,620px);max-height:calc(100% - 24px);box-sizing:border-box;display:flex;flex-direction:column;
      padding:16px 20px 16px;border-radius:18px;border:2px solid var(--card-ring,#c8b48a);
      background:linear-gradient(180deg,#f7f2e8 0%,#ede5d0 100%);
      box-shadow:0 14px 40px rgba(0,0,0,.55),0 0 26px var(--card-glow,transparent);}
    .us-card.is-long{height:min(calc(100% - 24px),660px,calc(var(--lines) * 86px + 200px));}  /* doesn't grow line by line */
    .us-card>*{flex:0 0 auto;}
    .us-card .dp-close-x{position:absolute;top:4px;right:4px;width:48px;height:48px;font-size:1.15rem;color:#7a5a30;z-index:2;}
    .us-card .us-eyebrow{margin:0 40px 6px 0;font-size:.8rem;letter-spacing:.06em;color:#7a5a30;}
    .us-card .dp-name-en,.us-card .dp-name-kanji{margin-right:44px;}
    .us-card .dp-name-en{font-size:.78rem;color:#7a5a30;}
    .us-lines{flex:1 1 auto;min-height:92px;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;margin:8px 0 4px;}
    .us-line{display:flex;align-items:flex-start;gap:8px;padding:5px 0;opacity:.62;transition:opacity .25s ease;}
    .us-line.is-now,.can-replay .us-line{opacity:1;}
    .us-words{flex:1;min-width:0;}
    .us-line .dp-line-en{font-size:clamp(1.02rem,2.2vw,1.32rem);font-weight:700;line-height:1.35;margin:0;min-height:1.35em;}
    .us-line .dp-line-jp{font-size:clamp(.82rem,1.6vw,.95rem);line-height:1.6;margin:2px 0 0;color:#5a4224;}
    .us-replay{display:none;flex:0 0 44px;width:44px;height:44px;border-radius:50%;border:1px solid var(--card-ring,#c8b48a);
      background:#fffaf0;color:#4a3010;font-size:.95rem;cursor:pointer;padding:0 0 0 3px;transition:opacity .2s ease;}
    .can-replay .us-replay{display:block;}
    .is-resting .us-replay{opacity:.35;}
    .us-actions{visibility:hidden;opacity:0;transition:opacity .3s ease;}
    .us-actions.is-on{visibility:visible;opacity:1;}
    .us-card .dp-btn{font-size:clamp(.86rem,1.7vw,1rem);padding:9px 18px;}
    .us-card .dp-btn rt{color:inherit;}
    .us-continue{align-self:flex-start;}
    .us-continue[hidden]{display:none;}
    @media (orientation:portrait){
      .us-figure{width:100%;height:50%;top:3%;bottom:auto;}
      .us-card{left:3%;right:3%;top:auto;bottom:max(14px,env(safe-area-inset-bottom,0px));transform:none;width:auto;max-width:none;max-height:46%;}
      .us-card.is-long{height:46%;}
    }
    @media (max-height:480px){
      .us-card{width:min(60%,560px);max-height:calc(100% - 12px);padding:9px 14px 9px;}
      .us-card.is-long{height:calc(100% - 12px);}
      .us-card .dp-quest-track{margin:3px 0 4px;padding:3px 6px;}
      .us-lines{min-height:74px;margin:3px 0 2px;}
      .us-line{padding:3px 0;}
      .us-card .dp-btns{margin-top:4px;}
    }
    /* A clue: the Drifter is only a memory, the sentence is everything. Name
       and title arrive when it has been said. */
    .is-memory .us-figure{-webkit-mask-image:linear-gradient(180deg,#000 55%,transparent 96%);mask-image:linear-gradient(180deg,#000 55%,transparent 96%);}
    .us-scene.is-memory{background:radial-gradient(ellipse at 60% 60%,rgba(8,4,16,.82),rgba(8,4,16,.95));}  /* the trail signs must not show through a face */
    .is-memory.open .us-figure{opacity:.74;transition-duration:.9s;}
    .is-memory .us-breath{animation:usDrift 6.5s ease-in-out infinite;}
    @keyframes usDrift{0%,100%{transform:translateY(0)}50%{transform:translateY(-2.2%)}}
    .is-memory .dp-name-en,.is-memory .dp-name-kanji,.is-memory .us-title{opacity:0;transition:opacity .5s ease;}
    .is-memory.can-replay .dp-name-en,.is-memory.can-replay .dp-name-kanji,.is-memory.can-replay .us-title{opacity:1;}
    .is-memory .us-eyebrow{font-size:clamp(.98rem,1.9vw,1.12rem);font-weight:700;letter-spacing:0;color:#5a3c18;}
    .is-memory .us-card .dp-btn.no{border:2px solid #4a3010;color:#2a1a06;opacity:1;}   /* leaving is as good a choice as taking */
    .is-memory .us-title{margin:4px 44px 0 0;color:#6a4c26;font-size:clamp(.86rem,1.7vw,1rem);line-height:1.5;}
    .is-memory .us-title span{margin-left:.7em;}
    .is-memory .us-line .dp-line-en{font-size:clamp(1.35rem,3.1vw,1.95rem);line-height:1.42;}
    /* A false memory wears this Drifter's face. Every few seconds it slips, and
       the one it was taken from shows through. Quiet on purpose. */
    .us-shape{position:absolute;left:50%;bottom:0;height:100%;width:auto;max-width:none;z-index:2;transform:translateX(-50%);opacity:0;animation:usShape 4.6s ease-in-out 1.4s infinite;}
    .is-false .us-pose.is-on{animation:usSlip 4.6s ease-in-out 1.4s infinite;}
    @keyframes usShape{0%,58%,100%{opacity:0;transform:translateX(-50%)}66%{opacity:.2;transform:translateX(-48.6%)}72%{opacity:.07;transform:translateX(-51%)}79%{opacity:.17;transform:translateX(-50%)}}
    @keyframes usSlip{0%,58%,100%{opacity:1;transform:translateX(-50%)}66%{opacity:.88;transform:translateX(-51.6%) skewX(1.4deg)}72%{opacity:.97;transform:translateX(-49.2%) skewX(-.8deg)}79%{opacity:.9;transform:translateX(-50.6%) scaleX(1.018)}}
    .us-angry{position:fixed;inset:0;z-index:10010;display:flex;align-items:center;justify-content:center;gap:18px;
      background:rgba(20,2,6,.72);animation:usAngryIn .2s ease-out;touch-action:none;-webkit-user-select:none;user-select:none;}
    .us-angry img{width:clamp(110px,22vw,210px);filter:drop-shadow(0 0 26px #ff3b1f) drop-shadow(0 0 8px #ff3b1f);animation:usShake .12s linear infinite;}
    .us-angry-words{padding:16px 22px;border-radius:16px;border:2px solid #ff6a4a;background:#fff6ee;color:#3a120a;font-family:sans-serif;font-weight:700;}
    .us-angry-words p{margin:0 0 2px;font-size:clamp(1rem,2.4vw,1.3rem);line-height:1.5;}
    .us-angry-words .us-angry-en{margin-bottom:8px;font-size:clamp(.86rem,1.9vw,1.02rem);font-weight:400;}
    @keyframes usAngryIn{from{opacity:0}to{opacity:1}}
    @keyframes usShake{0%,100%{transform:translate(-5px,1px) rotate(-3deg)}50%{transform:translate(5px,-2px) rotate(3deg)}}
    @media (prefers-reduced-motion:reduce){
      .us-breath,.is-memory .us-breath,.us-angry img,.us-angry,.us-shape,.is-false .us-pose.is-on{animation:none;}
      .us-shape{opacity:.12;}
      .us-figure{transform:none;transition:opacity .2s ease;}
    }`;

  if (typeof document !== 'undefined' && document.head) {
    const style = document.createElement('style');
    style.id = 'utsuroba-conversation-style';
    style.textContent = CSS;
    document.head.appendChild(style);
  }

  const api = Object.freeze({ GAP_MS, planFor, shorten, loudness, createFace, createScene, showAngry });
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.UtsurobaConversation = api;
})(typeof window !== 'undefined' ? window : globalThis);
