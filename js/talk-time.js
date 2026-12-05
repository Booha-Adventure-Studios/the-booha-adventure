/**
 * talk-time.js
 * The Booha Adventure: Talk Time, optional home prep for the opening talk of
 * class (Dec 2026). A student picks one thing from their week and gets it
 * ready to say. Students who already come in ready to talk can skip it.
 *
 * Pass 1: the entry button beside Daily Check opens the drawer screen
 * (nine news tiles on the writing desk, museum tags, prep note) and plays
 * "What's your news this week?".
 * Pass 2: picking a tile opens the building steps (one main line, one or
 * two details, one feeling, each a paper slip that plays when tapped), then
 * "your news" on a notebook page, played back line by line. The quiet week
 * opens straight on its example with a way to make your own. Saving, the
 * activity record and the profile line come in pass 3.
 *
 * Content: content/talk_time/news.json. Audio lives in R2 at talk_time/,
 * a sibling of the curriculum audio folder, so its URL is derived from
 * window.BOOHA_MEDIA.audioRoot (js/core/media-config.js), never copied.
 * Japanese text marks readings as 漢字[よみ]; ruby() turns that into <ruby>.
 */
(function (root) {
  'use strict';

  const CONTENT_URL = 'content/talk_time/news.json';
  const ART = 'assets/talk_time/';
  const FONT_URL = 'https://fonts.googleapis.com/css2?family=Cinzel:wght@500;700&display=swap';
  const GROUP_ORDER = ['went', 'played', 'watched', 'ate', 'got', 'funny', 'tough', 'plans', 'nothing'];

  /* ── Audio URLs ─────────────────────────────────────────── */
  // The trailing slash makes URL treat audio-2027/ as a directory, so
  // ../talk_time/ lands beside it instead of inside it.
  function talkTimeRoot(audioRoot) {
    const base = String(audioRoot || '').replace(/\/+$/, '') + '/';
    return new URL('../talk_time/', base).href;
  }
  function clipUrl(clip, audioRoot) {
    const rootUrl = audioRoot === undefined
      ? (root.BOOHA_MEDIA && root.BOOHA_MEDIA.audioRoot) || ''
      : audioRoot;
    const rel = typeof clip === 'string' ? clip : clip && clip.audio;
    return new URL(rel, talkTimeRoot(rootUrl)).href;
  }

  /* ── Furigana ───────────────────────────────────────────── */
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  // 今週[こんしゅう] → <ruby>今週<rt>こんしゅう</rt></ruby>; the reading goes
  // over the run of kanji just before the brackets.
  function ruby(text) {
    return escapeHtml(text).replace(/([々一-鿿]+)\[([^\]]+)\]/g, '<ruby>$1<rt>$2</rt></ruby>');
  }

  // Japanese has no spaces, so a narrow tag can break mid-word
  // (おもしろかっ/たこと). Keep each phrase whole and allow breaks only
  // after ・ and の.
  // (No regex lookbehind: older iPad Safari cannot parse it.)
  function splitAfter(text, marks) {
    const out = [];
    let cur = '';
    const s = String(text);
    for (let i = 0; i < s.length; i++) {
      cur += s[i];
      if (marks.includes(s[i]) && s[i + 1] !== '・' && i < s.length - 1) { out.push(cur); cur = ''; }
    }
    if (cur) out.push(cur);
    return out;
  }
  function phrases(text) {
    return splitAfter(text, '・の').map((p) => `<span class="nw">${ruby(p)}</span>`).join('<wbr>');
  }

  /* ── Content ────────────────────────────────────────────── */
  let contentPromise = null;
  function loadContent() {
    if (!contentPromise) {
      contentPromise = fetch(CONTENT_URL, { cache: 'no-cache' })
        .then((r) => { if (!r.ok) throw new Error('talk time content ' + r.status); return r.json(); })
        .catch((e) => { contentPromise = null; throw e; });
    }
    return contentPromise;
  }
  function orderedGroups(data) {
    const byId = new Map((data.groups || []).map((g) => [g.id, g]));
    return GROUP_ORDER.map((id) => byId.get(id)).filter(Boolean);
  }
  function openingPrompt(data) {
    return (data.prompts || []).find((p) => p.step === 'news' && !p.override_only) || null;
  }

  /* ── Building flow (pure, tested in tests/talk-time.test.cjs) ── */
  // The prompt for a step: the group's own override (plans asks about what
  // you are going to do) or the default for that step.
  function promptFor(data, group, step) {
    const id = group && group.prompt_overrides && group.prompt_overrides[step];
    const prompts = data.prompts || [];
    return (id && prompts.find((p) => p.id === id)) || prompts.find((p) => p.step === step && !p.override_only) || null;
  }
  function sharedFor(data, group, slot) {
    return (group.uses_shared || []).includes(slot) ? ((data.shared || {})[slot] || []) : [];
  }
  // Three steps: one main line, then one or two details (the group's own
  // first, then when and who), then one feeling.
  function stepsFor(data, group) {
    return [
      { key: 'main', prompt: promptFor(data, group, 'pick'), options: (group.main || []).slice(), min: 1, max: 1 },
      { key: 'detail', prompt: promptFor(data, group, 'detail'),
        options: [...(group.detail || []), ...sharedFor(data, group, 'when'), ...sharedFor(data, group, 'who')], min: 1, max: 2 },
      { key: 'feeling', prompt: promptFor(data, group, 'feeling'),
        options: [...(group.feeling || []), ...sharedFor(data, group, 'feeling')], min: 1, max: 1 },
    ];
  }
  // Single-choice steps swap; two-choice steps add, and a third pick
  // replaces the oldest.
  function toggleChoice(picked, id, max) {
    if (picked.includes(id)) return picked.filter((x) => x !== id);
    if (max === 1) return [id];
    const next = picked.concat(id);
    return next.length > max ? next.slice(next.length - max) : next;
  }
  // The finished news, in speaking order: main, details, feeling.
  function newsLines(steps, picks) {
    const out = [];
    steps.forEach((st) => {
      (picks[st.key] || []).forEach((id) => {
        const item = st.options.find((o) => o.id === id);
        if (item) out.push(item);
      });
    });
    return out;
  }
  function exampleLines(group) {
    const pool = [...(group.main || []), ...(group.detail || []), ...(group.feeling || [])];
    return (group.example || []).map((id) => pool.find((o) => o.id === id)).filter(Boolean);
  }

  /* ── Sounds (made in code: drawer, paper, close) ────────── */
  let ctx = null;
  function audioCtx() {
    const AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) { try { ctx = new AC(); } catch (e) { return null; } }
    if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
    return ctx;
  }
  function noise(c, seconds) {
    const buf = c.createBuffer(1, Math.ceil(c.sampleRate * seconds), c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource();
    src.buffer = buf;
    return src;
  }
  function sfx(name) {
    const c = audioCtx();
    if (!c) return;
    try {
      const t = c.currentTime + 0.01;
      if (name === 'drawer' || name === 'close') {
        // Wood sliding on wood, then a soft stop.
        const len = name === 'drawer' ? 0.42 : 0.26;
        const n = noise(c, len);
        const f = c.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.setValueAtTime(name === 'drawer' ? 900 : 500, t);
        f.frequency.linearRampToValueAtTime(name === 'drawer' ? 320 : 260, t + len);
        const g = c.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.22, t + 0.05);
        g.gain.linearRampToValueAtTime(0.12, t + len * 0.8);
        g.gain.exponentialRampToValueAtTime(0.0001, t + len);
        n.connect(f); f.connect(g); g.connect(c.destination);
        n.start(t); n.stop(t + len);
        const o = c.createOscillator();
        const og = c.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(95, t + len - 0.04);
        o.frequency.exponentialRampToValueAtTime(55, t + len + 0.12);
        og.gain.setValueAtTime(0.0001, t + len - 0.04);
        og.gain.linearRampToValueAtTime(0.25, t + len);
        og.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.16);
        o.connect(og); og.connect(c.destination);
        o.start(t + len - 0.04); o.stop(t + len + 0.2);
      } else if (name === 'paper') {
        const len = 0.16;
        const n = noise(c, len);
        const f = c.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.setValueAtTime(3200, t);
        f.Q.value = 0.8;
        const g = c.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.16, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + len);
        n.connect(f); f.connect(g); g.connect(c.destination);
        n.start(t); n.stop(t + len);
      }
    } catch (e) {}
  }

  /* ── Voice clips ────────────────────────────────────────── */
  let voice = null;
  let seqToken = 0;
  // onEnd fires once: on the real end, on an error, or after a safety
  // timer, so a played-back sequence can never stall on one bad clip.
  function playClip(clip, onEnd) {
    if (!clip) { if (onEnd) onEnd(); return; }
    let done = false;
    const finish = () => { if (done) return; done = true; if (onEnd) onEnd(); };
    try {
      if (!voice) { voice = new Audio(); voice.preload = 'auto'; }
      voice.pause();
      voice.onended = finish;
      voice.onerror = finish;
      voice.src = clipUrl(clip);
      const p = voice.play();
      if (p && p.catch) p.catch(finish);
      if (onEnd) setTimeout(finish, 9000);
    } catch (e) { finish(); }
  }
  // A tap always wins: it cancels any playback sequence and pending cue.
  function playNow(clip) { cancelPlayback(); playClip(clip); }
  function stopClip() { try { if (voice) { voice.onended = null; voice.onerror = null; voice.pause(); } } catch (e) {} }
  function cancelPlayback() { seqToken++; clearPending(); stopClip(); }
  // Plays items in order with a short breath between them; onIndex(i) marks
  // the line being spoken, and onIndex(-1) the end.
  function playSequence(items, onIndex) {
    cancelPlayback();
    const token = seqToken;
    let i = 0;
    const next = () => {
      if (token !== seqToken) return;
      if (i >= items.length) { if (onIndex) onIndex(-1); return; }
      const at = i++;
      if (onIndex) onIndex(at);
      playClip(items[at], () => { if (token === seqToken) later(next, 280); });
    };
    next();
  }
  let pending = [];
  function later(fn, ms) { pending.push(setTimeout(fn, ms)); }
  function clearPending() { pending.forEach((t) => { try { clearTimeout(t); } catch (e) {} }); pending = []; }

  /* ── Styles ─────────────────────────────────────────────── */
  let styled = false;
  function injectStyles() {
    if (styled) return;
    styled = true;
    if (!document.querySelector('link[data-tt-font]')) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = FONT_URL;
      link.dataset.ttFont = '1';
      document.head.appendChild(link);
    }
    const css = `
    .tt-root{position:fixed;inset:0;z-index:10000;display:flex;flex-direction:column;align-items:center;
      padding:calc(14px + var(--safe-top,0px)) 14px calc(16px + var(--safe-bottom,0px));
      background:#120a06 url('${ART}desk.webp') center top/cover no-repeat;color:#eadcc2;
      overflow-x:hidden;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;
      touch-action:pan-y;-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none;
      --tile:max(84px,min(27vw,170px,calc((100svh - 460px) / 3)));
      opacity:0;transition:opacity .35s ease;}
    .tt-root.show{opacity:1;}
    .tt-root *{box-sizing:border-box;}
    /* Talk Time button classes are written .tt-root .x so they win over this base rule. */
    .tt-root button{touch-action:manipulation;-webkit-user-select:none;user-select:none;font:inherit;color:inherit;}
    .tt-root .tt-close{position:absolute;top:calc(10px + var(--safe-top,0px));right:12px;width:44px;height:44px;
      border-radius:50%;border:1px solid rgba(234,220,194,.35);background:rgba(18,10,6,.55);
      font-size:1.5rem;line-height:1;cursor:pointer;}
    .tt-head{display:flex;flex-direction:column;align-items:center;margin:clamp(72px,13svh,112px) 0 14px;text-align:center;}
    .tt-title{font-family:'Hiragino Mincho ProN','Yu Mincho','YuMincho','Noto Serif JP',serif;font-size:1.55rem;
      font-weight:600;letter-spacing:.08em;color:#f3e6cc;text-shadow:0 2px 10px rgba(0,0,0,.8);}
    .tt-title rt{font-size:.42em;letter-spacing:0;color:#d9c6a2;}
    .tt-title-en{font-family:'Cinzel',Georgia,serif;font-size:.82rem;letter-spacing:.24em;text-transform:uppercase;
      color:#c9a86a;margin-top:4px;}
    .tt-root .tt-say{margin-top:10px;display:inline-flex;align-items:center;gap:8px;padding:7px 14px 7px 10px;border-radius:999px;
      border:1px solid rgba(201,168,106,.55);background:rgba(18,10,6,.6);font-family:Georgia,serif;font-size:.88rem;
      cursor:pointer;color:#eadcc2;}
    .tt-root .tt-say svg{width:20px;height:20px;fill:#c9a86a;}
    .tt-root .tt-say.playing{border-color:#c9a86a;}
    .tt-body{display:flex;flex-direction:column;align-items:center;width:100%;}
    .tt-drawer{width:max-content;display:grid;grid-template-columns:repeat(3,var(--tile));gap:12px;padding:14px;border-radius:6px;
      background:linear-gradient(#2b1a0f,#1d1209);border:1px solid #4a3220;
      box-shadow:inset 0 2px 10px rgba(0,0,0,.75),0 18px 40px rgba(0,0,0,.6);}
    .tt-tile{display:flex;flex-direction:column;align-items:stretch;gap:0;padding:0;border:0;background:none;cursor:pointer;height:100%;
      transition:transform .18s ease;}
    .tt-tile:active{transform:translateY(1px) scale(.985);}
    .tt-pic{display:block;width:var(--tile);height:var(--tile);border-radius:3px;overflow:hidden;
      box-shadow:inset 0 0 0 1px rgba(0,0,0,.6),0 4px 10px rgba(0,0,0,.6);background:#1a0f08;}
    .tt-pic img{display:block;width:100%;height:100%;object-fit:cover;pointer-events:none;-webkit-user-drag:none;}
    .tt-tag{position:relative;flex:1;display:flex;flex-direction:column;justify-content:center;margin:-14px 2px 0;padding:9px 3px 6px;border-radius:2px;background:#e9dcc0;color:#2b1c10;
      box-shadow:0 3px 8px rgba(0,0,0,.55);text-align:center;line-height:1.25;transition:box-shadow .2s,background .2s;}
    .tt-tag::before{content:'';position:absolute;top:4px;left:50%;width:7px;height:7px;margin-left:-3.5px;border-radius:50%;
      background:radial-gradient(circle at 35% 35%,#f2d58f,#9a7432 70%);box-shadow:0 1px 2px rgba(0,0,0,.5);}
    .tt-ja{display:block;margin-top:5px;font-family:'Hiragino Mincho ProN','Yu Mincho','YuMincho','Noto Serif JP',serif;
      font-size:min(.86rem,calc(var(--tile) * .093));font-weight:600;}
    .tt-ja .nw{white-space:nowrap;}
    .tt-ja rt{font-size:.55em;font-weight:400;}
    .tt-en{display:block;font-family:Georgia,serif;font-style:italic;font-size:min(.72rem,calc(var(--tile) * .078));color:#5a4630;}
    .tt-tile.picked .tt-tag{background:#f6ecd4;box-shadow:0 0 0 2px #c9a86a,0 3px 10px rgba(0,0,0,.6);}
    .tt-tile.picked .tt-pic{box-shadow:0 0 0 2px #c9a86a,0 6px 16px rgba(0,0,0,.7);}
    .tt-note{max-width:min(92vw,560px);margin:16px 0 4px;padding:0 6px;text-align:center;}
    .tt-note-ja{display:block;}
    .tt-note-ja .ln{display:block;font-family:'Hiragino Mincho ProN','Yu Mincho','YuMincho','Noto Serif JP',serif;font-size:.86rem;
      color:#e2d2b2;line-height:1.9;}
    .tt-note-ja rt{font-size:.55em;color:#bfa984;}
    .tt-note-en{display:block;font-family:Georgia,serif;font-style:italic;font-size:.76rem;color:#b9a27c;margin-top:2px;}
    .tt-msg{margin-top:40px;padding:16px 18px;max-width:min(90vw,420px);border-radius:4px;background:#e9dcc0;color:#2b1c10;
      text-align:center;font-family:Georgia,serif;line-height:1.6;}
    .tt-bar{position:relative;width:min(94vw,720px);min-height:44px;display:flex;align-items:center;justify-content:center;margin-bottom:6px;}
    .tt-root .tt-back{position:absolute;left:0;top:0;height:44px;padding:0 14px;border-radius:999px;border:1px solid rgba(234,220,194,.35);
      background:rgba(18,10,6,.55);cursor:pointer;font-family:Georgia,serif;font-size:.9rem;display:inline-flex;align-items:center;gap:6px;}
    .tt-root .tt-back small{font-style:italic;color:#c9a86a;font-size:.72rem;}
    .tt-dots{display:flex;gap:8px;}
    .tt-dot{width:9px;height:9px;border-radius:50%;background:rgba(234,220,194,.22);}
    .tt-dot.on{background:#c9a86a;box-shadow:0 0 10px rgba(201,168,106,.7);}
    .tt-dot.done{background:#8d7447;}
    .tt-obj{display:flex;align-items:center;gap:12px;margin:clamp(18px,5svh,52px) 0 10px;}
    .tt-obj img{width:84px;height:84px;border-radius:3px;object-fit:cover;box-shadow:0 0 0 1px rgba(0,0,0,.6),0 6px 14px rgba(0,0,0,.6);}
    .tt-obj .tt-tag{flex:0 0 auto;margin:0;padding:10px 14px 8px;--tile:150px;}
    .tt-cue{text-align:center;margin:4px 0 12px;}
    .tt-cue-ja{font-family:'Hiragino Mincho ProN','Yu Mincho','YuMincho','Noto Serif JP',serif;font-size:1.3rem;font-weight:600;
      color:#f3e6cc;text-shadow:0 2px 10px rgba(0,0,0,.8);line-height:1.7;}
    .tt-cue-ja rt{font-size:.45em;color:#d9c6a2;}
    .tt-hint{display:block;font-family:'Hiragino Mincho ProN','Yu Mincho','YuMincho','Noto Serif JP',serif;font-size:.85rem;color:#c9a86a;margin-top:6px;}
    .tt-hint rt{font-size:.5em;}
    .tt-slips{width:min(94vw,560px);display:grid;grid-template-columns:1fr;gap:10px;}
    @media (min-width:760px){.tt-slips{width:min(94vw,760px);grid-template-columns:1fr 1fr;}}
    .tt-root .tt-slip{position:relative;display:flex;align-items:center;gap:10px;min-height:52px;padding:10px 14px 10px 40px;border:0;border-radius:2px;
      background:#e9dcc0;color:#2b1c10;text-align:left;cursor:pointer;font-family:Georgia,serif;font-size:1.06rem;line-height:1.3;
      box-shadow:0 3px 8px rgba(0,0,0,.55);transform:rotate(-.35deg);transition:transform .15s ease,background .2s,box-shadow .2s;}
    .tt-root .tt-slip:nth-child(2n){transform:rotate(.3deg);}
    .tt-root .tt-slip svg{position:absolute;left:12px;top:50%;width:18px;height:18px;margin-top:-9px;fill:#9a7a48;opacity:.75;}
    .tt-root .tt-slip.on{background:#f6ecd4;transform:translateX(6px) rotate(0);box-shadow:0 0 0 2px #c9a86a,0 5px 12px rgba(0,0,0,.6);}
    .tt-root .tt-slip.on::after{content:'';position:absolute;left:-7px;top:-6px;width:16px;height:30px;border-radius:5px;
      border:3px solid #b58f4a;border-bottom-width:4px;box-shadow:0 1px 3px rgba(0,0,0,.6);}
    .tt-root .tt-slip.speaking{background:#fff4dc;}
    .tt-foot{position:sticky;bottom:calc(-16px - var(--safe-bottom,0px));width:calc(100% + 28px);margin-left:-14px;margin-right:-14px;display:flex;flex-direction:column;align-items:center;gap:8px;
      margin-top:14px;padding:16px 0 calc(16px + var(--safe-bottom,0px));background:linear-gradient(rgba(18,10,6,0),rgba(18,10,6,.88) 55%);}
    .tt-sofar{max-width:min(92vw,560px);text-align:center;font-family:Georgia,serif;font-style:italic;font-size:.88rem;color:#d9c6a2;min-height:1.2em;}
    .tt-root .tt-btn{min-width:170px;padding:12px 26px;border-radius:999px;border:1px solid #c9a86a;cursor:pointer;
      background:linear-gradient(#3a2716,#24170c);color:#f3e6cc;font-family:'Hiragino Mincho ProN','Yu Mincho','YuMincho','Noto Serif JP',serif;
      font-size:1.02rem;font-weight:600;display:inline-flex;flex-direction:column;align-items:center;line-height:1.25;
      box-shadow:0 6px 16px rgba(0,0,0,.55);transition:opacity .2s,transform .12s;}
    .tt-root .tt-btn small{font-family:Georgia,serif;font-style:italic;font-weight:400;font-size:.72rem;color:#c9a86a;}
    .tt-root .tt-btn rt{font-size:.5em;}
    .tt-root .tt-btn:active{transform:translateY(1px);}
    .tt-root .tt-btn[disabled]{opacity:.35;cursor:default;}
    .tt-root .tt-btn.quiet{background:rgba(18,10,6,.55);border-color:rgba(234,220,194,.35);}
    .tt-page{position:relative;width:min(92vw,560px);margin:8px 0 6px;padding:22px 20px 26px 58px;border-radius:2px;background-color:#efe4cb;
      background-image:linear-gradient(90deg,transparent 44px,rgba(170,60,50,.45) 44px,rgba(170,60,50,.45) 46px,transparent 46px),
        repeating-linear-gradient(transparent 0,transparent 37px,rgba(70,90,130,.28) 37px,rgba(70,90,130,.28) 38px);
      background-position:0 0,0 22px;box-shadow:0 10px 28px rgba(0,0,0,.65);transform:rotate(-.4deg);color:#2b1c10;}
    .tt-line{margin:0;min-height:38px;padding:2px 6px;font-family:Georgia,serif;font-size:1.22rem;line-height:38px;border-radius:2px;
      transition:background .2s,color .2s;}
    .tt-line.speaking{background:rgba(201,168,106,.35);}
    .tt-page-hint{display:block;margin-top:4px;font-family:Georgia,serif;font-style:italic;font-size:.82rem;color:#d9c6a2;}
    .tt-actions{display:flex;flex-wrap:wrap;justify-content:center;gap:10px;margin:16px 0 8px;}
    @media (orientation:landscape){.tt-head{margin-bottom:10px;}.tt-root .tt-say{margin-top:6px;}.tt-obj{margin-top:4px;}}
    @media (prefers-reduced-motion:reduce){.tt-root{transition:none;}.tt-tile{transition:none;}}
    `;
    const style = document.createElement('style');
    style.id = 'tt-styles';
    style.textContent = css;
    document.head.appendChild(style);
  }

  const SPEAKER_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4zm12.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z"/></svg>';

  /* ── Screen ─────────────────────────────────────────────── */
  let rootEl = null;
  let onKey = null;

  function tileHtml(g) {
    return `<button class="tt-tile" type="button" data-group="${escapeHtml(g.id)}">
        <span class="tt-pic"><img src="${ART}news/${escapeHtml(g.id)}.webp" alt="" width="512" height="512" decoding="async" draggable="false"></span>
        <span class="tt-tag"><span class="tt-ja" lang="ja">${phrases(g.label_ja)}</span><span class="tt-en">${escapeHtml(g.label)}</span></span>
      </button>`;
  }

  // state for the open screen; reset on open and on Start over.
  let state = null;
  function body() { return rootEl && rootEl.querySelector('.tt-body'); }
  function scrollTop() { try { rootEl.scrollTop = 0; } catch (e) {} }
  function stepCue(st) {
    return `<div class="tt-cue">
        <div class="tt-cue-ja" lang="ja">${st.prompt ? ruby(st.prompt.ja) : ''}</div>
        ${st.prompt ? `<button class="tt-say" type="button">${SPEAKER_SVG}<span>${escapeHtml(st.prompt.text)}</span></button>` : ''}
        ${st.max > 1 ? `<span class="tt-hint" lang="ja">${ruby('一[ひと]つか二[ふた]つえらんでね')} <em>Pick one or two</em></span>` : ''}
      </div>`;
  }
  function objectHtml(group) {
    return `<div class="tt-obj"><img src="${ART}news/${escapeHtml(group.id)}.webp" alt="" width="512" height="512" decoding="async" draggable="false">
        <span class="tt-tag"><span class="tt-ja" lang="ja">${phrases(group.label_ja)}</span><span class="tt-en">${escapeHtml(group.label)}</span></span></div>`;
  }
  function dotsHtml(index) {
    return `<div class="tt-dots" aria-hidden="true">${[0, 1, 2, 3].map((i) => `<span class="tt-dot${i === index ? ' on' : i < index ? ' done' : ''}"></span>`).join('')}</div>`;
  }
  const BACK = `<button class="tt-back" type="button">&lsaquo; <span lang="ja">もどる</span><small>Back</small></button>`;

  function renderDrawer(data, quiet) {
    if (!rootEl) return;
    cancelPlayback();
    state = { data, view: 'drawer' };
    const prompt = openingPrompt(data);
    const note = data.prep_note;
    const body = rootEl.querySelector('.tt-body');
    body.innerHTML = `
      <header class="tt-head">
        <div class="tt-title" lang="ja">${prompt ? ruby(prompt.ja) : ''}</div>
        <div class="tt-title-en">This week's news</div>
        ${prompt ? `<button class="tt-say" type="button">${SPEAKER_SVG}<span>${escapeHtml(prompt.text)}</span></button>` : ''}
      </header>
      <div class="tt-drawer">${orderedGroups(data).map(tileHtml).join('')}</div>
      ${note ? `<p class="tt-note"><span class="tt-note-ja" lang="ja">${splitAfter(note.ja, '。').map((l) => `<span class="ln">${ruby(l)}</span>`).join('')}</span><span class="tt-note-en">${escapeHtml(note.text)}</span></p>` : ''}`;
    const say = body.querySelector('.tt-say');
    if (say) say.addEventListener('click', () => playNow(prompt));
    body.querySelectorAll('.tt-tile').forEach((btn) => {
      btn.addEventListener('click', () => pick(btn.dataset.group));
    });
    scrollTop();
    if (!quiet) later(() => playClip(prompt), 450);
  }

  // One building step: the object, the cue, the slips, and Next.
  function renderStep() {
    const b = body();
    if (!b || !state) return;
    cancelPlayback();
    const st = state.steps[state.step];
    state.view = 'step';
    b.innerHTML = `
      <div class="tt-bar">${BACK}${dotsHtml(state.step)}</div>
      ${objectHtml(state.group)}
      ${stepCue(st)}
      <div class="tt-slips">${st.options.map((o) => `<button class="tt-slip" type="button" data-id="${escapeHtml(o.id)}">${SPEAKER_SVG}<span>${escapeHtml(o.text)}</span></button>`).join('')}</div>
      <div class="tt-foot"><div class="tt-sofar"></div>
        <button class="tt-btn tt-next" type="button" disabled><span lang="ja">つぎへ</span><small>Next</small></button></div>`;
    b.querySelector('.tt-back').addEventListener('click', back);
    const say = b.querySelector('.tt-say');
    if (say) say.addEventListener('click', () => playNow(st.prompt));
    b.querySelectorAll('.tt-slip').forEach((el) => el.addEventListener('click', () => choose(el.dataset.id)));
    b.querySelector('.tt-next').addEventListener('click', next);
    refreshStep();
    scrollTop();
    later(() => playClip(st.prompt), 350);
  }
  function refreshStep() {
    const b = body();
    if (!b || !state || state.view !== 'step') return;
    const st = state.steps[state.step];
    const picked = state.picks[st.key];
    b.querySelectorAll('.tt-slip').forEach((el) => el.classList.toggle('on', picked.includes(el.dataset.id)));
    const sofar = b.querySelector('.tt-sofar');
    if (sofar) sofar.textContent = newsLines(state.steps, state.picks).map((o) => o.text).join(' ');
    const nx = b.querySelector('.tt-next');
    if (nx) nx.disabled = picked.length < st.min;
  }
  function choose(id) {
    if (!state || state.view !== 'step') return;
    const st = state.steps[state.step];
    const item = st.options.find((o) => o.id === id);
    const was = state.picks[st.key].includes(id);
    state.picks[st.key] = toggleChoice(state.picks[st.key], id, st.max);
    sfx('paper');
    if (!was && item) playNow(item);
    refreshStep();
  }
  function next() {
    if (!state || state.view !== 'step') return;
    const st = state.steps[state.step];
    if (state.picks[st.key].length < st.min) return;
    sfx('paper');
    if (state.step < state.steps.length - 1) { state.step++; renderStep(); }
    else renderNews(newsLines(state.steps, state.picks), false);
  }
  function back() {
    if (!state) return;
    sfx('paper');
    if (state.view === 'news' && !state.example) { state.step = state.steps.length - 1; renderStep(); return; }
    if (state.view === 'step' && state.step > 0) { state.step--; renderStep(); return; }
    renderDrawer(state.data, true);
  }

  // The notebook page: the finished news (or the quiet-week example),
  // played back line by line with the line being spoken marked.
  function renderNews(lines, example) {
    const b = body();
    if (!b || !state) return;
    cancelPlayback();
    state.view = 'news';
    state.example = example;
    state.lines = lines;
    const together = promptFor(state.data, state.group, 'together');
    const head = example
      ? `<div class="tt-cue"><div class="tt-cue-ja" lang="ja">${ruby('こんなふうに言[い]えるよ')}</div><span class="tt-page-hint">You could say it like this.</span></div>`
      : `<div class="tt-cue"><div class="tt-cue-ja" lang="ja">${together ? ruby(together.ja) : ''}</div><span class="tt-page-hint">${together ? escapeHtml(together.text) : ''}</span></div>`;
    b.innerHTML = `
      <div class="tt-bar">${BACK}${example ? '' : dotsHtml(3)}</div>
      ${objectHtml(state.group)}
      ${head}
      <div class="tt-page">${lines.map((o, i) => `<p class="tt-line" data-i="${i}">${escapeHtml(o.text)}</p>`).join('')}</div>
      <div class="tt-actions">
        <button class="tt-btn tt-play" type="button"><span lang="ja">${ruby('ぜんぶ聞[き]く')}</span><small>Listen to it all</small></button>
        ${example
          ? `<button class="tt-btn tt-make" type="button"><span lang="ja">${ruby('自分[じぶん]のを作[つく]る')}</span><small>Make my own</small></button>`
          : `<button class="tt-btn quiet tt-redo" type="button"><span lang="ja">やりなおす</span><small>Start over</small></button>
             <button class="tt-btn tt-done" type="button"><span lang="ja">できた</span><small>Done</small></button>`}
      </div>`;
    b.querySelector('.tt-back').addEventListener('click', back);
    b.querySelector('.tt-play').addEventListener('click', () => playNews(false));
    const make = b.querySelector('.tt-make');
    if (make) make.addEventListener('click', () => { sfx('paper'); startBuild(state.group); });
    const redo = b.querySelector('.tt-redo');
    if (redo) redo.addEventListener('click', () => { sfx('paper'); renderDrawer(state.data, true); });
    // Pass 3 saves the news here; for now Done closes Talk Time.
    const done = b.querySelector('.tt-done');
    if (done) done.addEventListener('click', close);
    scrollTop();
    later(() => playNews(!example), 400);
  }
  function playNews(withCue) {
    if (!state || state.view !== 'news') return;
    const together = promptFor(state.data, state.group, 'together');
    const items = (withCue && together ? [together] : []).concat(state.lines);
    const offset = items.length - state.lines.length;
    playSequence(items, (i) => {
      const b = body();
      if (!b) return;
      b.querySelectorAll('.tt-line').forEach((el) => el.classList.toggle('speaking', Number(el.dataset.i) === i - offset));
    });
  }

  function startBuild(group) {
    state = { data: state.data, group, steps: stepsFor(state.data, group), step: 0, picks: { main: [], detail: [], feeling: [] }, view: 'step' };
    renderStep();
  }

  function renderError() {
    const body = rootEl && rootEl.querySelector('.tt-body');
    if (!body) return;
    body.innerHTML = `<p class="tt-msg"><span lang="ja">${ruby('読[よ]み込[こ]めませんでした。もう一度[いちど]ためしてね。')}</span><br>Talk Time could not load. Please try again.</p>`;
  }

  // A tile opens its building steps; the quiet week opens on its example.
  function pick(groupId) {
    if (!rootEl || !state) return;
    const group = (state.data.groups || []).find((g) => g.id === groupId);
    if (!group) return;
    sfx('paper');
    if (groupId === 'nothing' && exampleLines(group).length) {
      state = { data: state.data, group, steps: stepsFor(state.data, group), step: 0, picks: { main: [], detail: [], feeling: [] } };
      renderNews(exampleLines(group), true);
    } else {
      startBuild(group);
    }
  }

  function open() {
    if (rootEl) return;
    injectStyles();
    sfx('drawer');
    rootEl = document.createElement('div');
    rootEl.className = 'tt-root';
    rootEl.setAttribute('role', 'dialog');
    rootEl.setAttribute('aria-modal', 'true');
    rootEl.setAttribute('aria-label', 'Talk Time');
    rootEl.setAttribute('translate', 'no');
    rootEl.innerHTML = '<button class="tt-close" type="button" aria-label="Close">×</button><div class="tt-body"></div>';
    rootEl.querySelector('.tt-close').addEventListener('click', close);
    document.body.appendChild(rootEl);
    const dialog = rootEl;
    requestAnimationFrame(() => { if (rootEl === dialog) dialog.classList.add('show'); });
    onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    loadContent().then(
      (data) => { if (rootEl === dialog) renderDrawer(data); },
      () => { if (rootEl === dialog) renderError(); }
    );
  }

  function close() {
    if (!rootEl) return;
    cancelPlayback();
    state = null;
    sfx('close');
    document.removeEventListener('keydown', onKey);
    const el = rootEl;
    rootEl = null;
    el.classList.remove('show');
    setTimeout(() => el.remove(), 360);
  }

  /* ── Entry button (index.html #talkTimeBtn, beside Daily Check) ── */
  function wireEntry() {
    const btn = document.getElementById('talkTimeBtn');
    if (!btn || btn.dataset.ttWired) return;
    btn.dataset.ttWired = '1';
    btn.addEventListener('click', open);
  }
  if (typeof document !== 'undefined' && document.addEventListener) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wireEntry);
    else wireEntry();
  }

  root.BoohaTalkTime = Object.freeze({
    open, close, loadContent, talkTimeRoot, clipUrl, ruby, GROUP_ORDER: GROUP_ORDER.slice(),
    // Pure flow helpers and screen actions, exposed for tests.
    _flow: Object.freeze({ promptFor, stepsFor, toggleChoice, newsLines, exampleLines }),
    _screen: Object.freeze({ pick: (id) => pick(id), choose: (id) => choose(id), next: () => next(), back: () => back(), state: () => state }),
  });
})(typeof window !== 'undefined' ? window : globalThis);
