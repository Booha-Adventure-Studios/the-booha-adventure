#!/usr/bin/env node
'use strict';

// Talk Time pass 1 (Dec 2026): optional home prep for the opening talk of
// class. Checks the talk_time/ audio URL helper, furigana markup, the news
// bank in content/talk_time/news.json, the art on disk, the entry button in
// index.html, and that the drawer screen renders nine tiles and the opening
// prompt on a small fake DOM.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const exists = (f) => fs.existsSync(path.join(root, f));
const SRC = read('js/talk-time.js');
const GROUPS = ['went', 'played', 'watched', 'ate', 'got', 'funny', 'tough', 'plans', 'nothing'];

/* ── Fake DOM, just enough for open() and the drawer render ── */
function fakeEl(tag) {
  const el = {
    tagName: tag, className: '', dataset: {}, children: [], attrs: {}, listeners: {},
    _html: '', removed: false,
    classList: {
      set: new Set(),
      add(c) { this.set.add(c); }, remove(c) { this.set.delete(c); },
      toggle(c, on) { if (on) this.set.add(c); else this.set.delete(c); }, contains(c) { return this.set.has(c); },
    },
    setAttribute(k, v) { this.attrs[k] = String(v); },
    addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); },
    appendChild(c) { this.children.push(c); return c; },
    remove() { this.removed = true; },
    querySelector(sel) {
      if (sel === '.tt-body') return el._body || (el._body = fakeEl('div'));
      if (sel === '.tt-close') return el._close || (el._close = fakeEl('button'));
      return null;
    },
    querySelectorAll() { return []; },
  };
  Object.defineProperty(el, 'innerHTML', { get() { return el._html; }, set(v) { el._html = String(v); } });
  return el;
}

function load({ audioRoot, news, fetchFails } = {}) {
  const docListeners = {};
  const head = fakeEl('head');
  const body = fakeEl('body');
  const entry = fakeEl('button');
  const fetched = [];
  const timers = [];
  const played = [];
  class FakeAudio { constructor() { this.src = ''; } pause() {} play() { played.push(this.src); return Promise.resolve(); } }
  const document = {
    readyState: 'complete', head, body,
    createElement: (t) => fakeEl(t),
    querySelector: () => null,
    getElementById: (id) => (id === 'talkTimeBtn' ? entry : null),
    addEventListener(t, fn) { (docListeners[t] = docListeners[t] || []).push(fn); },
    removeEventListener() {},
    dispatchEvent() { return true; },
  };
  const window = {
    BOOHA_MEDIA: { audioRoot: audioRoot === undefined ? 'https://example.test/audio-2027' : audioRoot },
    Audio: FakeAudio,
  };
  const sandbox = {
    window, document, URL, console,
    Audio: FakeAudio,
    CustomEvent: function CustomEvent(type, init) { this.type = type; this.detail = init && init.detail; },
    requestAnimationFrame: (fn) => fn(),
    setTimeout: (fn) => { timers.push(fn); return timers.length; },
    fetch: (url) => {
      fetched.push(url);
      if (fetchFails) return Promise.resolve({ ok: false, status: 404 });
      return Promise.resolve({ ok: true, json: () => Promise.resolve(news) });
    },
  };
  vm.runInNewContext(SRC, sandbox, { filename: 'js/talk-time.js' });
  return { api: window.BoohaTalkTime, document, body, entry, fetched, timers, played };
}

(async () => {
  /* 1. Audio URLs: beside audio-2027/, from the shared root. */
  const { api } = load();
  assert.strictEqual(api.talkTimeRoot('https://example.test/audio-2027'), 'https://example.test/talk_time/');
  assert.strictEqual(api.talkTimeRoot('https://example.test/audio-2027/'), 'https://example.test/talk_time/',
    'a trailing slash on the root changes nothing');
  assert.strictEqual(api.talkTimeRoot('https://example.test/audio-2027///'), 'https://example.test/talk_time/');
  const clip = api.clipUrl({ audio: 'news/went/went-main-i-went-to-the-park.mp3' });
  assert.strictEqual(clip, 'https://example.test/talk_time/news/went/went-main-i-went-to-the-park.mp3');
  assert(!clip.includes('/audio-2027/'), 'Talk Time clips must never resolve under audio-2027/');
  assert.strictEqual(api.clipUrl('news/prompts/x.mp3', 'https://cdn.test/a/audio-2027'), 'https://cdn.test/a/talk_time/news/prompts/x.mp3');
  assert(!/r2\.dev/.test(SRC), 'the audio host is not copied into talk-time.js');

  /* 2. Furigana markup. */
  assert.strictEqual(api.ruby('今週[こんしゅう]のニュースは？'), '<ruby>今週<rt>こんしゅう</rt></ruby>のニュースは？');
  assert.strictEqual(api.ruby('気持[きも]ち'), '<ruby>気持<rt>きも</rt></ruby>ち');
  assert.strictEqual(api.ruby('いつもどおりの一週間[いっしゅうかん]'), 'いつもどおりの<ruby>一週間<rt>いっしゅうかん</rt></ruby>');
  assert.strictEqual(api.ruby('<b>&'), '&lt;b&gt;&amp;', 'text is escaped before ruby is added');

  /* 3. The news bank. */
  const news = JSON.parse(read('content/talk_time/news.json'));
  const folders = new Set(['prompts', 'shared', ...GROUPS]);
  const ids = new Set();
  const all = [];
  const add = (item, where) => {
    assert(item && item.id && item.text && item.audio, `${where}: id, text and audio`);
    assert(!ids.has(item.id), `duplicate id ${item.id}`);
    ids.add(item.id);
    const m = /^news\/([a-z]+)\/([a-z0-9-]+)\.mp3$/.exec(item.audio);
    assert(m && folders.has(m[1]), `${item.id}: audio path ${item.audio} sits under news/<known folder>/`);
    assert.strictEqual(m[2], item.id, `${item.id}: file name matches its id`);
    all.push(item);
  };
  news.prompts.forEach((p) => {
    add(p, 'prompt');
    assert(['news', 'pick', 'detail', 'feeling', 'together'].includes(p.step), `prompt step ${p.step}`);
    assert(p.ja, `${p.id} has Japanese`);
  });
  ['news', 'pick', 'detail', 'feeling', 'together'].forEach((step) => {
    assert.strictEqual(news.prompts.filter((p) => p.step === step && !p.override_only).length, 1, `one default ${step} prompt`);
  });
  Object.entries(news.shared).forEach(([slot, items]) => {
    assert(['when', 'who', 'feeling'].includes(slot), `shared slot ${slot}`);
    items.forEach((i) => add(i, `shared ${slot}`));
  });
  assert.deepStrictEqual(news.groups.map((g) => g.id).sort(), GROUPS.slice().sort(), 'the nine groups');
  news.groups.forEach((g) => {
    assert(g.label && g.label_ja, `${g.id} has both labels`);
    assert(g.main.length >= 3 && g.detail.length >= 1, `${g.id} has main and detail lines`);
    [...g.main, ...g.detail, ...(g.feeling || [])].forEach((i) => {
      add(i, g.id);
      assert(i.audio.startsWith(`news/${g.id}/`), `${i.id} lives in its own group folder`);
    });
    assert(exists(`assets/talk_time/news/${g.id}.webp`), `tile art for ${g.id}`);
  });
  const plans = news.groups.find((g) => g.id === 'plans');
  assert.deepStrictEqual(plans.uses_shared, [], 'plans hides the past-tense shared lines');
  Object.values(plans.prompt_overrides).forEach((id) => {
    const p = news.prompts.find((x) => x.id === id);
    assert(p && p.override_only, `plans override ${id} is an override-only prompt`);
  });
  news.groups.filter((g) => g.id !== 'plans').forEach((g) => assert.deepStrictEqual(g.uses_shared, ['when', 'who', 'feeling']));
  const quiet = news.groups.find((g) => g.id === 'nothing');
  quiet.example.forEach((id) => assert(quiet.main.concat(quiet.detail).some((i) => i.id === id), `quiet-week example ${id} exists`));
  assert(news.prep_note && news.prep_note.ja && news.prep_note.text, 'prep note in both languages');
  assert.strictEqual(all.length, 94, '94 clips');
  const text = JSON.stringify(news);
  assert(!/—/.test(text), 'no em dashes in Talk Time content');
  assert(!/[\u{1F300}-\u{1FAFF}☀-➿]/u.test(text), 'no emoji in Talk Time content');
  // Readings are kana only, and every bracket follows kanji.
  const jaStrings = [...news.prompts.map((p) => p.ja), ...news.groups.map((g) => g.label_ja), news.prep_note.ja];
  jaStrings.forEach((s) => {
    (s.match(/\[[^\]]*\]/g) || []).forEach((r) => assert(/^\[[ぁ-ゟー]+\]$/.test(r), `reading ${r} in "${s}" is hiragana`));
    assert(!/[^々一-鿿]\[/.test(s) && !/^\[/.test(s), `every reading in "${s}" follows kanji`);
  });

  /* 4. Entry button and art. */
  const index = read('index.html');
  assert(/<button id="talkTimeBtn"[^>]*>[\s\S]*?assets\/talk_time\/entry-microphone\.webp/.test(index), 'entry button with the microphone');
  assert(index.indexOf('id="talkTimeBtn"') > index.indexOf('id="dailyCheckBtn"'), 'Talk Time sits after Daily Check');
  assert(index.indexOf('<script src="js/talk-time.js">') > index.indexOf('<script src="js/daily-check.js">'), 'script after daily-check.js');
  ['assets/talk_time/entry-microphone.webp', 'assets/talk_time/desk.webp'].forEach((f) => assert(exists(f), `${f} on disk`));
  assert(/\.talkTimeBtn\{/.test(read('theme/hub.css')), 'entry button styled in theme/hub.css');

  /* 5. The drawer screen. */
  const env = load({ news });
  assert(env.entry.listeners.click && env.entry.listeners.click.length === 1, 'entry button opens Talk Time');
  env.entry.listeners.click[0]();
  await new Promise((r) => setImmediate(r));
  await new Promise((r) => setImmediate(r));
  const overlay = env.body.children.find((c) => c.className === 'tt-root');
  assert(overlay, 'overlay added to the page');
  assert(overlay.classList.contains('show'), 'overlay fades in');
  assert.strictEqual(overlay.attrs.translate, 'no', 'no automatic translation');
  assert.deepStrictEqual(env.fetched, ['content/talk_time/news.json']);
  const html = overlay._body.innerHTML;
  assert.strictEqual((html.match(/class="tt-tile"/g) || []).length, 9, 'nine tiles');
  GROUPS.forEach((g) => assert(html.includes(`assets/talk_time/news/${g}.webp`), `tile ${g}`));
  assert(html.indexOf('data-group="went"') < html.indexOf('data-group="nothing"'), 'quiet week last, in the drawer order');
  assert(html.includes('<ruby>今週<rt>こんしゅう</rt></ruby>'), 'title with furigana');
  assert(html.includes('<ruby>一週間<rt>いっしゅうかん</rt></ruby>'), 'quiet-week tag with furigana');
  assert(html.includes('tt-note'), 'prep note shown');
  env.timers.forEach((fn) => fn());
  assert(env.played.includes('https://example.test/talk_time/news/prompts/prompts-prompt-whats-your-news-this-week.mp3'),
    'opening prompt plays from talk_time/');

  // A failed load shows a plain message, not an empty screen.
  const bad = load({ fetchFails: true });
  bad.entry.listeners.click[0]();
  await new Promise((r) => setImmediate(r));
  await new Promise((r) => setImmediate(r));
  const badOverlay = bad.body.children.find((c) => c.className === 'tt-root');
  assert(badOverlay._body.innerHTML.includes('tt-msg'), 'load failure message');

  console.log('Talk Time pass 1 passed: audio root, furigana, 94-clip news bank, art, entry button, drawer screen.');
})().catch((e) => { console.error(e); process.exit(1); });
