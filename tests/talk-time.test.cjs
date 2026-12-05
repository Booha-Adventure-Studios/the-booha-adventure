#!/usr/bin/env node
'use strict';

// Talk Time (Dec 2026): optional home prep for the opening talk of class.
// Pass 1: the talk_time/ audio URL helper, furigana markup, the news bank in
// content/talk_time/news.json, the art on disk, the entry button in
// index.html, and the drawer screen on a small fake DOM.
// Pass 2: the building steps (main, one or two details, feeling), plans'
// own prompts and lines, the quiet-week example, and the notebook playback.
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
    _q: {},
    querySelector(sel) { return el._q[sel] || (el._q[sel] = fakeEl('stub')); },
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
  const runTimers = () => { while (timers.length) timers.shift()(); };
  const played = [];
  class FakeAudio {
    constructor() { this.src = ''; FakeAudio.last = this; }
    pause() {}
    play() { played.push(this.src); return Promise.resolve(); }
  }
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
    clearTimeout: () => {},
    fetch: (url) => {
      fetched.push(url);
      if (fetchFails) return Promise.resolve({ ok: false, status: 404 });
      return Promise.resolve({ ok: true, json: () => Promise.resolve(news) });
    },
  };
  vm.runInNewContext(SRC, sandbox, { filename: 'js/talk-time.js' });
  return { api: window.BoohaTalkTime, document, body, entry, fetched, timers, runTimers, played, FakeAudio };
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
  const html0 = () => overlay._q['.tt-body'].innerHTML;
  assert(overlay, 'overlay added to the page');
  assert(overlay.classList.contains('show'), 'overlay fades in');
  assert.strictEqual(overlay.attrs.translate, 'no', 'no automatic translation');
  assert.deepStrictEqual(env.fetched, ['content/talk_time/news.json']);
  const html = html0();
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
  assert(badOverlay._q['.tt-body'].innerHTML.includes('tt-msg'), 'load failure message');

  const reopened = load({ news });
  reopened.api.open();
  reopened.api.close();
  reopened.api.open();
  await new Promise((r) => setImmediate(r));
  reopened.runTimers();
  assert.strictEqual(reopened.fetched.length, 1, 'reopening shares the in-flight content request');
  assert.strictEqual(reopened.played.length, 1, 'only the current drawer plays its opening prompt');

  // Arrays made inside the vm sandbox have another realm's prototype.
  const eq = (a, b, m) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)), m);
  /* 6. Pass 2: the building flow (pure helpers). */
  const F = api._flow;
  const group = (id) => news.groups.find((g) => g.id === id);
  const went = F.stepsFor(news, group('went'));
  eq(went.map((s) => s.key), ['main', 'detail', 'feeling']);
  eq(went.map((s) => [s.min, s.max]), [[1, 1], [1, 2], [1, 1]], 'one main, one or two details, one feeling');
  assert.strictEqual(went[0].prompt.id, 'prompts-prompt-pick-one-thing-that-happened');
  assert.strictEqual(went[0].options.length, 5);
  assert.strictEqual(went[1].options.length, 2 + news.shared.when.length + news.shared.who.length, 'own details, then when, then who');
  assert.strictEqual(went[1].options[0].id, group('went').detail[0].id, 'the group\'s own details come first');
  assert.strictEqual(went[2].options.length, news.shared.feeling.length);
  assert.strictEqual(went[2].prompt.id, 'prompts-prompt-how-did-you-feel-about-it');
  const planSteps = F.stepsFor(news, group('plans'));
  assert.strictEqual(planSteps[0].prompt.id, 'prompts-prompt-pick-something-youre-going-to-do', 'plans asks what you are going to do');
  assert.strictEqual(planSteps[2].prompt.id, 'prompts-prompt-how-do-you-feel-about-it', 'plans asks how you feel now');
  assert.strictEqual(planSteps[1].options.length, 2, 'plans hides the past-tense when/who lines');
  eq(planSteps[2].options.map((o) => o.id), group('plans').feeling.map((o) => o.id), 'plans uses its own feelings only');
  planSteps.forEach((st) => st.options.forEach((o) => assert(!/^(It was|I was)\b/.test(o.text), `plans offers no past-tense shared line: ${o.text}`)));
  // Choices: single steps swap, two-choice steps keep the latest two.
  eq(F.toggleChoice([], 'a', 1), ['a']);
  eq(F.toggleChoice(['a'], 'b', 1), ['b']);
  eq(F.toggleChoice(['a'], 'a', 1), [], 'tapping a picked slip unpicks it');
  eq(F.toggleChoice(['a', 'b'], 'c', 2), ['b', 'c']);
  // Speaking order: main, details, feeling.
  const picks = { main: [went[0].options[0].id], detail: [went[1].options[2].id, went[1].options[0].id], feeling: [went[2].options[0].id] };
  eq(F.newsLines(went, picks).map((o) => o.id),
    [picks.main[0], picks.detail[0], picks.detail[1], picks.feeling[0]]);
  eq(F.exampleLines(group('nothing')).map((o) => o.id), group('nothing').example);

  /* 7. Pass 2: the screen. */
  const S = env.api._screen;
  const screenHtml = () => html0();
  S.pick('went');
  assert.strictEqual(S.state().view, 'step');
  assert.strictEqual((screenHtml().match(/class="tt-slip"/g) || []).length, 5, 'five main slips');
  assert(screenHtml().includes('<ruby>一<rt>ひと</rt></ruby>つえらぼう'), 'step cue with furigana');
  env.played.length = 0;
  S.next();
  assert.strictEqual(S.state().step, 0, 'Next does nothing until a slip is picked');
  const mainId = S.state().steps[0].options[1].id;
  S.choose(mainId);
  assert(env.played.some((u) => u.endsWith(`news/went/${mainId}.mp3`)), 'a picked slip plays its line');
  S.next();
  assert.strictEqual(S.state().step, 1);
  assert(screenHtml().includes('Pick one or two'), 'detail step says one or two');
  const d = S.state().steps[1].options;
  S.choose(d[0].id); S.choose(d[3].id); S.choose(d[5].id);
  eq(S.state().picks.detail, [d[3].id, d[5].id], 'a third detail replaces the oldest');
  S.next();
  S.choose(S.state().steps[2].options[0].id);
  S.back();
  assert.strictEqual(S.state().step, 1, 'Back goes to the previous step');
  eq(S.state().picks.detail, [d[3].id, d[5].id], 'Back keeps earlier picks');
  S.next();
  env.timers.length = 0;   // drop earlier cues; the fake clearTimeout keeps them
  S.next();
  assert.strictEqual(S.state().view, 'news', 'the notebook page');
  assert.strictEqual((screenHtml().match(/class="tt-line"/g) || []).length, 4, 'four lines on the page');
  assert(screenHtml().includes('tt-done') && screenHtml().includes('tt-redo'), 'Done and Start over');
  // Playback: the "say it all together" cue, then each line in order.
  env.played.length = 0;
  for (let i = 0; i < 6; i++) {
    env.runTimers();
    const a = env.FakeAudio.last;
    if (a && a.onended) a.onended();
  }
  const order = env.played.map((u) => u.split('/').pop().replace('.mp3', ''));
  eq(order.slice(0, 5), ['prompts-prompt-now-say-it-all-together', mainId, d[3].id, d[5].id, S.state().lines[3].id],
    'cue, then main, details and feeling in order');
  S.back();
  assert.strictEqual(S.state().view, 'step');
  assert.strictEqual(S.state().step, 2, 'Back from the page returns to the feeling step');

  // Plans: its own pick cue on the first step.
  S.back(); S.back(); S.back();
  assert.strictEqual(S.state().view, 'drawer', 'Back from the first step returns to the drawer');
  S.pick('plans');
  assert(screenHtml().includes("Pick something you&#39;re going to do."), 'plans pick cue');

  // The quiet week opens on its example, with Make my own.
  S.back();
  S.pick('nothing');
  assert.strictEqual(S.state().view, 'news');
  assert.strictEqual(S.state().example, true);
  assert(screenHtml().includes('I stayed home all weekend.') && screenHtml().includes('tt-make'), 'quiet-week example with Make my own');
  assert(!screenHtml().includes('tt-done'), 'the example is not something to finish');

  console.log('Talk Time passed: audio root, furigana, 94-clip news bank, art, entry button, drawer, building steps, plans, quiet week, playback.');
})().catch((e) => { console.error(e); process.exit(1); });
