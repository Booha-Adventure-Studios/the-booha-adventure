/**
 * talk-time.js
 * The Booha Adventure: Talk Time, optional home prep for the opening talk of
 * class (Dec 2026). A student picks one thing from their week and gets it
 * ready to say. Students who already come in ready to talk can skip it.
 *
 * Pass 1: the entry button beside Daily Check opens the drawer screen
 * (nine news tiles on the writing desk, museum tags, prep note) and plays
 * "What's your news this week?". Picking a tile only marks it for now;
 * building the news, saving and the profile line come in later passes.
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
  function playClip(clip) {
    if (!clip) return;
    try {
      if (!voice) { voice = new Audio(); voice.preload = 'auto'; }
      voice.pause();
      voice.src = clipUrl(clip);
      const p = voice.play();
      if (p && p.catch) p.catch(() => {});
    } catch (e) {}
  }
  function stopClip() { try { if (voice) voice.pause(); } catch (e) {} }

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
    .tt-root button{touch-action:manipulation;-webkit-user-select:none;user-select:none;font:inherit;color:inherit;}
    .tt-close{position:absolute;top:calc(10px + var(--safe-top,0px));right:12px;width:44px;height:44px;
      border-radius:50%;border:1px solid rgba(234,220,194,.35);background:rgba(18,10,6,.55);
      font-size:1.5rem;line-height:1;cursor:pointer;}
    .tt-head{display:flex;flex-direction:column;align-items:center;margin:clamp(72px,13svh,112px) 0 14px;text-align:center;}
    .tt-title{font-family:'Hiragino Mincho ProN','Yu Mincho','YuMincho','Noto Serif JP',serif;font-size:1.55rem;
      font-weight:600;letter-spacing:.08em;color:#f3e6cc;text-shadow:0 2px 10px rgba(0,0,0,.8);}
    .tt-title rt{font-size:.42em;letter-spacing:0;color:#d9c6a2;}
    .tt-title-en{font-family:'Cinzel',Georgia,serif;font-size:.82rem;letter-spacing:.24em;text-transform:uppercase;
      color:#c9a86a;margin-top:4px;}
    .tt-say{margin-top:10px;display:inline-flex;align-items:center;gap:8px;padding:7px 14px 7px 10px;border-radius:999px;
      border:1px solid rgba(201,168,106,.55);background:rgba(18,10,6,.6);font-family:Georgia,serif;font-size:.88rem;
      cursor:pointer;color:#eadcc2;}
    .tt-say svg{width:20px;height:20px;fill:#c9a86a;}
    .tt-say.playing{border-color:#c9a86a;}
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
    @media (orientation:landscape){.tt-head{margin-bottom:10px;}.tt-say{margin-top:6px;}}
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

  function renderDrawer(data) {
    if (!rootEl) return;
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
    if (say) say.addEventListener('click', () => playClip(prompt));
    body.querySelectorAll('.tt-tile').forEach((btn) => {
      btn.addEventListener('click', () => pick(btn.dataset.group));
    });
    setTimeout(() => playClip(prompt), 450);
  }

  function renderError() {
    const body = rootEl && rootEl.querySelector('.tt-body');
    if (!body) return;
    body.innerHTML = `<p class="tt-msg"><span lang="ja">${ruby('読[よ]み込[こ]めませんでした。もう一度[いちど]ためしてね。')}</span><br>Talk Time could not load. Please try again.</p>`;
  }

  // Pass 1: marks the tile. The building screen (pass 2) listens for this.
  function pick(groupId) {
    if (!rootEl) return;
    sfx('paper');
    rootEl.querySelectorAll('.tt-tile').forEach((b) => b.classList.toggle('picked', b.dataset.group === groupId));
    try { document.dispatchEvent(new CustomEvent('booha:talkTimePick', { detail: { group: groupId } })); } catch (e) {}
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
    requestAnimationFrame(() => { if (rootEl) rootEl.classList.add('show'); });
    onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    loadContent().then(renderDrawer, renderError);
  }

  function close() {
    if (!rootEl) return;
    stopClip();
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
  });
})(typeof window !== 'undefined' ? window : globalThis);
