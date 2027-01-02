#!/usr/bin/env node
'use strict';

// Talk Time (Dec 2026): optional home prep for the opening talk of class.
// Pass 1: the talk_time/ audio URL helper, furigana markup, the news bank in
// content/talk_time/news.json, the art on disk, the entry button in
// talk-time-house.html, and the drawer screen on a small fake DOM.
// Pass 2: the building steps (main, one or two details, feeling), plans'
// own prompts and lines, the quiet-week example, and the notebook playback.
// Pass 3: optional feeling, lines that clash are never offered together,
// the device store (saved news, practice days counted only from what the
// student chose), Done saving, the brain record, and the profile line.
// Pass 4: Japanese meanings on every slip, coaching at each step, the
// follow-up question the news has not answered yet, and "How about you?".
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const exists = (f) => fs.existsSync(path.join(root, f));
const SRC = read('js/talk-time.js');
const STORE_SRC = read('js/core/talk-time-store.js');
const PROFILE_SRC = read('js/ui/talk-time-profile.js');
// The first nine groups are always there; school, helped and special join
// once their lines and art are in news.json. GROUPS is what the file has.
const FIRST_NINE = ['went', 'played', 'watched', 'ate', 'got', 'funny', 'tough', 'plans', 'nothing'];
let GROUPS = FIRST_NINE.slice();

/* ── Fake DOM, just enough for open() and the drawer render ── */
let focusLog = null;   // set by a test to record focus() calls in order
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
    style: { _props: {}, setProperty(k, v) { this._props[k] = String(v); } },
    addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); },
    appendChild(c) { this.children.push(c); return c; },
    remove() { this.removed = true; },
    focus() { el.focused = (el.focused || 0) + 1; if (focusLog) focusLog.push(el); },
    _q: {},
    querySelector(sel) { return el._q[sel] || (el._q[sel] = fakeEl('stub')); },
    querySelectorAll() { return []; },
  };
  Object.defineProperty(el, 'innerHTML', { get() { return el._html; }, set(v) { el._html = String(v); } });
  return el;
}

function fakeStorage(map) {
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

function load({ audioRoot, news, fetchFails, store, userId } = {}) {
  const docListeners = {};
  const head = fakeEl('head');
  const body = fakeEl('body');
  const entry = fakeEl('button');
  const fetched = [];
  const timers = [];
  let timerSeq = 0;
  // Runs short timers (cues, gaps between lines, the stamp); the 9 s
  // safety timer on each clip stands in for real time and never fires here.
  const runTimers = () => {
    let guard = 0;
    while (timers.some((t) => t.ms < 5000) && guard++ < 200) {
      const i = timers.findIndex((t) => t.ms < 5000);
      timers.splice(i, 1)[0].fn();
    }
  };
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
  const saved = new Map(userId === null ? [] : [['booha_userid', userId || 'student-1']]);
  const events = [];
  document.dispatchEvent = (e) => { events.push(e && e.type); return true; };
  const window = {
    BOOHA_MEDIA: { audioRoot: audioRoot === undefined ? 'https://example.test/audio-2027' : audioRoot },
    Audio: FakeAudio,
    localStorage: fakeStorage(saved),
    document,
    CustomEvent: function CustomEvent(type, init) { this.type = type; this.detail = init && init.detail; },
  };
  const sandbox = {
    window, document, URL, console,
    Audio: FakeAudio,
    CustomEvent: function CustomEvent(type, init) { this.type = type; this.detail = init && init.detail; },
    requestAnimationFrame: (fn) => fn(),
    // Real ids, so a cleared timer really never runs (the weekly tips test needs it).
    setTimeout: (fn, ms) => { const id = ++timerSeq; timers.push({ fn, ms: ms || 0, id }); return id; },
    clearTimeout: (id) => { const i = timers.findIndex((t) => t.id === id); if (i >= 0) timers.splice(i, 1); },
    fetch: (url) => {
      fetched.push(url);
      if (fetchFails) return Promise.resolve({ ok: false, status: 404 });
      return Promise.resolve({ ok: true, json: () => Promise.resolve(news) });
    },
  };
  vm.createContext(sandbox);
  if (store) vm.runInContext(STORE_SRC, sandbox, { filename: 'js/core/talk-time-store.js' });
  vm.runInContext(SRC, sandbox, { filename: 'js/talk-time.js' });
  return { api: window.BoohaTalkTime, store: window.BoohaTalkTimeStore, saved, events, window, document, body, entry, fetched, timers, runTimers, played, FakeAudio };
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
  GROUPS = news.groups.map((g) => g.id);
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
    assert(['news', 'pick', 'detail', 'feeling', 'together', 'askback'].includes(p.step), `prompt step ${p.step}`);
    assert(p.ja, `${p.id} has Japanese`);
  });
  ['news', 'pick', 'detail', 'feeling', 'together', 'askback'].forEach((step) => {
    assert.strictEqual(news.prompts.filter((p) => p.step === step && !p.override_only).length, 1, `one default ${step} prompt`);
  });
  Object.entries(news.shared).forEach(([slot, items]) => {
    assert(['when', 'who', 'feeling'].includes(slot), `shared slot ${slot}`);
    items.forEach((i) => add(i, `shared ${slot}`));
  });
  FIRST_NINE.forEach((g) => assert(GROUPS.includes(g), `group ${g}`));
  GROUPS.forEach((g) => assert(api.GROUP_ORDER.includes(g), `${g} has a place in the drawer order`));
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
  // Past-tense groups use the shared lines; a newer group may use fewer
  // (school has no "who"), but always the shared feelings, in this order.
  news.groups.filter((g) => g.id !== 'plans').forEach((g) => {
    assert(g.uses_shared.includes('feeling'), `${g.id} uses the shared feelings`);
    assert.deepStrictEqual(g.uses_shared, ['when', 'who', 'feeling'].filter((k) => g.uses_shared.includes(k)), `${g.id} shared kinds`);
  });
  FIRST_NINE.filter((g) => g !== 'plans').forEach((id) => assert.deepStrictEqual(news.groups.find((g) => g.id === id).uses_shared, ['when', 'who', 'feeling']));
  const quiet = news.groups.find((g) => g.id === 'nothing');
  quiet.example.forEach((id) => assert(quiet.main.concat(quiet.detail).some((i) => i.id === id), `quiet-week example ${id} exists`));
  assert(news.prep_note && news.prep_note.ja && news.prep_note.text, 'prep note in both languages');
  assert(all.length >= 95, `at least the first 95 clips in the bank (${all.length})`);
  const text = JSON.stringify(news);
  assert(!/—/.test(text), 'no em dashes in Talk Time content');
  assert(!/[\u{1F300}-\u{1FAFF}☀-➿]/u.test(text), 'no emoji in Talk Time content');
  // Readings are kana only, and every bracket follows kanji.
  const lineJa = all.filter((o) => !/^prompts-/.test(o.id)).map((o) => o.ja);
  assert.strictEqual(lineJa.filter(Boolean).length, lineJa.length, 'every slip has a Japanese meaning');
  assert(lineJa.length >= 87);
  const fus = news.groups.flatMap((g) => g.main.flatMap((m) => m.followups || []));
  const coachJa = [...Object.values(news.coaching).map((c) => c.ja), ...news.groups.map((g) => g.coach_detail.ja)];
  const jaStrings = [...news.prompts.map((p) => p.ja), ...news.groups.map((g) => g.label_ja), news.prep_note.ja, ...lineJa, ...coachJa, ...fus.map((q) => q.ja)];
  jaStrings.forEach((s) => {
    (s.match(/\[[^\]]*\]/g) || []).forEach((r) => assert(/^\[[ぁ-ゟー]+\]$/.test(r), `reading ${r} in "${s}" is hiragana`));
    assert(!/[^々一-鿿]\[/.test(s) && !/^\[/.test(s), `every reading in "${s}" follows kanji`);
  });

  /* 4. Entry button and art. */
  const house = read('talk-time-house.html');
  assert(!/talkTimeBtn/.test(house), "the attic builds their news in the house's own look, not on this screen");
  assert(house.indexOf('js/talk-time.js"') > house.indexOf('js/core/talk-time-store.js"'), 'the record loads before Talk Time');
  assert(exists('assets/talk_time/desk.webp'));
  const index = read('index.html');
  assert(!/talkTimeBtn|talk-time/.test(index + read('theme/hub.css')), 'Talk Time is off the first screen');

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
  assert.strictEqual((html.match(/class="tt-tile"/g) || []).length, GROUPS.length, 'a tile per group');
  assert.strictEqual(overlay.style._props['--rows'], String(Math.ceil(GROUPS.length / 3)), 'rows of three tiles share the screen height');
  assert.strictEqual(overlay.style._props['--cols-wide'], GROUPS.length > 9 ? '4' : '3', 'wide landscape goes four across after nine');
  assert.strictEqual(overlay.style._props['--rows-wide'], '3', 'so it stays three rows');
  GROUPS.forEach((g) => assert(html.includes(`assets/talk_time/news/${g}.webp`), `tile ${g}`));
  assert(html.indexOf('data-group="went"') < html.indexOf('data-group="nothing"'), 'quiet week last, in the drawer order');
  assert(html.includes('<ruby>今週<rt>こんしゅう</rt></ruby>'), 'title with furigana');
  assert(html.includes('<ruby>一週間<rt>いっしゅうかん</rt></ruby>'), 'quiet-week tag with furigana');
  assert(!html.includes('tt-note') && !html.includes('tt-coach'), 'Pass 3: the prep note and topic tip moved behind ヒント');
  assert.strictEqual(JSON.stringify(env.api._screen.tips().map((t) => t.ja)), JSON.stringify([news.coaching.topic.ja, news.prep_note.ja]), 'the drawer tips: topic tip and prep note');
  assert(!html.includes("This week's news"), 'no second English title under the title');
  env.runTimers();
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
  eq(went.map((s) => [s.min, s.max]), [[1, 1], [1, 2], [0, 1]], 'one main, one or two details, an optional feeling');
  assert.strictEqual(went[0].prompt.id, 'prompts-prompt-pick-one-thing-that-happened');
  assert.strictEqual(went[0].options.length, group('went').main.length);
  assert.strictEqual(went[1].options.length, group('went').detail.length + news.shared.when.length + news.shared.who.length, 'own details, then when, then who');
  assert.strictEqual(went[1].options[0].id, group('went').detail[0].id, 'the group\'s own details come first');
  assert.strictEqual(went[2].options.length, news.shared.feeling.length);
  assert.strictEqual(went[2].prompt.id, 'prompts-prompt-how-did-you-feel-about-it');
  const planSteps = F.stepsFor(news, group('plans'));
  assert.strictEqual(planSteps[0].prompt.id, 'prompts-prompt-pick-something-youre-going-to-do', 'plans asks what you are going to do');
  assert.strictEqual(planSteps[2].prompt.id, 'prompts-prompt-how-do-you-feel-about-it', 'plans asks how you feel now');
  assert.strictEqual(planSteps[1].options.length, group('plans').detail.length, 'plans hides the past-tense when/who lines');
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

  /* 6b. Long lists: SLIP_PAGE slips at a time, in the file's order. */
  assert.strictEqual(F.SLIP_PAGE, 6);
  const longList = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((id) => ({ id, text: id }));
  const p0 = F.slipPage(longList, [], 0);
  eq(p0.items.map((o) => o.id), ['a', 'b', 'c', 'd', 'e', 'f'], 'page one: the first six, in order');
  assert.strictEqual(p0.pages, 2);
  eq(F.slipPage(longList, [], 1).items.map((o) => o.id), ['g', 'h'], 'page two has the rest');
  assert.strictEqual(F.slipPage(longList, [], 2).page, 0, 'More after the last page goes back to the first');
  eq(F.slipPage(longList, ['b'], 1).items.map((o) => o.id), ['b', 'g', 'h'], 'a picked slip from another page stays in front');
  eq(F.slipPage(longList.slice(0, 4), [], 0).pages, 1, 'a short list is one page');

  /* 7. Pass 2: the screen. */
  const S = env.api._screen;
  // Slips render into their own container (.tt-slips), refreshed on each pick.
  const screenHtml = () => html0() + ((overlay._q['.tt-body']._q['.tt-slips'] || {}).innerHTML || '');
  S.pick('went');
  assert.strictEqual(S.state().view, 'step');
  assert.strictEqual((screenHtml().match(/class="tt-slip"/g) || []).length, Math.min(group('went').main.length, F.SLIP_PAGE), 'the first page of main slips');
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
  // The detail step is long (own details, when, who): More turns the page.
  const dPages = Math.ceil(S.state().steps[1].options.length / F.SLIP_PAGE);
  assert.strictEqual(S.state().pages, dPages, 'detail slips come in pages');
  assert.strictEqual(S.state().page, 0, 'a step opens on its first page');
  if (dPages > 1) {
    const firstPage = (overlay._q['.tt-body']._q['.tt-slips'] || {}).innerHTML;
    S.more();
    assert.strictEqual(S.state().page, 1, 'More shows the next page');
    assert.notStrictEqual((overlay._q['.tt-body']._q['.tt-slips'] || {}).innerHTML, firstPage, 'new slips on the next page');
    for (let i = 1; i < dPages; i++) S.more();
    assert.strictEqual(S.state().page, 0, 'and wraps back to the first');
  }
  const d = S.state().steps[1].options;
  // d: the group's two details, then the when lines, then the who lines.
  S.choose(d[0].id); S.choose(d[1].id); S.choose(d[3].id);
  eq(S.state().picks.detail, [d[1].id, d[3].id], 'a third detail replaces the oldest');
  S.next();
  S.choose(S.state().steps[2].options[0].id);
  S.back();
  assert.strictEqual(S.state().step, 1, 'Back goes to the previous step');
  eq(S.state().picks.detail, [d[1].id, d[3].id], 'Back keeps earlier picks');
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
  eq(order.slice(0, 5), ['prompts-prompt-now-say-it-all-together', mainId, d[1].id, d[3].id, S.state().lines[3].id],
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
  assert.strictEqual(S.state().mode, 'example');
  assert(screenHtml().includes('I stayed home all weekend.') && screenHtml().includes('tt-make'), 'quiet-week example with Make my own');
  assert(!screenHtml().includes('tt-done'), 'the example is not something to finish');

  /* 8. Pass 3: lines that clash, and the optional feeling. */
  const allIds = new Set();
  news.prompts.forEach((p) => allIds.add(p.id));
  Object.values(news.shared).forEach((l) => l.forEach((o) => allIds.add(o.id)));
  news.groups.forEach((g) => [...g.main, ...g.detail, ...(g.feeling || [])].forEach((o) => allIds.add(o.id)));
  assert(Array.isArray(news.conflicts) && news.conflicts.length > 0, 'conflicts listed');
  news.conflicts.forEach((pair) => {
    assert(Array.isArray(pair) && pair.length === 2 && pair[0] !== pair[1], `conflict pair ${pair}`);
    pair.forEach((id) => assert(allIds.has(id), `conflict id ${id} exists`));
  });
  const sharedIds = new Set(Object.values(news.shared).flat().map((o) => o.id));
  news.groups.forEach((g) => (g.hide || []).forEach((id) => assert(sharedIds.has(id), `${g.id} hides only shared lines (${id})`)));
  const tough = F.stepsFor(news, group('tough'));
  ['shared-feeling-it-was-really-fun', 'shared-feeling-it-was-so-funny', 'shared-feeling-i-want-to-do-it-again', 'shared-feeling-i-was-really-happy']
    .forEach((id) => assert(!tough[2].options.some((o) => o.id === id), `something hard never offers ${id}`));
  assert(!F.stepsFor(news, group('funny'))[2].options.some((o) => o.id === 'shared-feeling-i-was-a-little-sad'), 'funny never offers sad');
  assert(!F.stepsFor(news, group('nothing'))[1].options.some((o) => /^shared-when-/.test(o.id)), 'a quiet week offers no when lines');
  const got = F.stepsFor(news, group('got'));
  const grandpa = { main: ['got-main-i-got-a-present-from-my-grandpa'], detail: [], feeling: [] };
  assert(!F.availableOptions(news, got, 1, grandpa).some((o) => o.id === 'got-detail-i-bought-it-with-my-own-money'),
    'a present is not bought with your own money');
  assert(F.availableOptions(news, got, 1, grandpa).some((o) => o.id === 'got-detail-i-wanted-it-for-a-long-time'));
  const wentAlone = { main: ['went-main-i-went-to-the-park'], detail: ['shared-who-i-was-by-myself'], feeling: [] };
  const wentDetails = F.availableOptions(news, went, 1, wentAlone).map((o) => o.id);
  assert(wentDetails.includes('shared-who-i-was-by-myself'), 'a picked slip stays');
  assert(!wentDetails.includes('went-detail-we-got-ice-cream-after'), 'by myself rules out "we"');
  assert(F.availableOptions(news, got, 0, { main: [], detail: ['got-detail-i-bought-it-with-my-own-money'], feeling: [] })
    .some((o) => o.id === 'got-main-i-got-a-present-from-my-grandpa'), 'a later pick never hides an earlier step');
  eq(F.prunePicks(news, got, { main: ['got-main-i-got-a-present-from-my-grandpa'], detail: ['got-detail-i-bought-it-with-my-own-money', 'got-detail-i-wanted-it-for-a-long-time'], feeling: [] }),
    { main: ['got-main-i-got-a-present-from-my-grandpa'], detail: ['got-detail-i-wanted-it-for-a-long-time'], feeling: [] },
    'changing the main line drops a detail that no longer fits');

  // At most one shared time and one shared company line among the details.
  eq(F.toggleChoice(['shared-when-it-was-on-saturday'], 'shared-when-it-was-on-sunday-morning', 2), ['shared-when-it-was-on-sunday-morning'],
    'a second time line swaps out the first');
  eq(F.toggleChoice(['shared-who-i-was-with-my-mom'], 'shared-who-i-was-by-myself', 2), ['shared-who-i-was-by-myself'],
    'a second company line swaps out the first');
  eq(F.toggleChoice(['shared-when-it-was-on-saturday'], 'shared-who-i-was-with-my-mom', 2), ['shared-when-it-was-on-saturday', 'shared-who-i-was-with-my-mom'],
    'one time and one company together');
  eq(F.toggleChoice(['went-detail-we-got-ice-cream-after', 'shared-when-it-was-on-saturday'], 'shared-when-it-was-last-night', 2),
    ['went-detail-we-got-ice-cream-after', 'shared-when-it-was-last-night'], 'a group detail stays beside a swapped time');

  /* 9. Pass 3: the device store. */
  const T = (iso) => new Date(iso);
  const sEnv = load({ news, store: true });
  const ST = sEnv.store;
  const KEY = 'booha_talk_time:v1:student-1';
  assert.strictEqual(ST.key(), KEY, 'one record per student');
  assert.strictEqual(ST.today(T('2026-12-05T16:30:00Z')), '2026-12-06', 'days are Tokyo days');
  eq(ST.week(T('2026-12-05T03:00:00Z')), { start: '2026-11-29', end: '2026-12-05' }, 'Sunday to Saturday');
  eq(ST.weekSummary(T('2026-12-05T03:00:00Z')), { weekStart: '2026-11-29', weekEnd: '2026-12-05', prepared: false, savedThisWeek: 0, practiceDays: 0, latest: null });
  ST.recordListen('went-main-i-went-to-the-park', T('2026-12-01T03:00:00Z'));
  ST.recordListen('went-main-i-went-to-the-park', T('2026-12-01T04:00:00Z'));
  ST.recordEdit(T('2026-12-03T03:00:00Z'));
  ST.recordListen('ate-main-i-ate-ramen', T('2026-11-28T03:00:00Z'));   // last week
  let wk = ST.weekSummary(T('2026-12-05T03:00:00Z'));
  assert.strictEqual(wk.practiceDays, 2, 'distinct days with a listen or an edit, this week only');
  assert.strictEqual(wk.prepared, false, 'practice is not the same as saved news');
  const rec = JSON.parse(sEnv.saved.get(KEY));
  eq(rec.days['2026-12-01'], { listens: 2, edits: 0, saves: 0, clips: ['went-main-i-went-to-the-park'] }, 'heard lines kept once per day');
  const item = ST.saveNews({ group: 'went', lines: [{ id: 'went-main-i-went-to-the-park', text: 'I went to the park.', audio: 'x' }] }, T('2026-12-04T03:00:00Z'));
  assert(item && item.day === '2026-12-04' && item.lines[0].audio === undefined, 'saved news keeps ids and text only');
  wk = ST.weekSummary(T('2026-12-05T03:00:00Z'));
  assert.strictEqual(wk.prepared, true);
  assert.strictEqual(wk.practiceDays, 2, 'a save alone is not a practice day');
  assert.strictEqual(ST.weekSummary(T('2026-12-07T03:00:00Z')).prepared, false, 'a new week starts empty');
  assert.strictEqual(ST.saveNews({ group: 'went', lines: [] }), null, 'nothing to save');
  assert(sEnv.events.includes('booha:talkTimeSaved'), 'saving tells the profile');
  sEnv.saved.set(KEY, '{broken');
  eq(ST.load(), { v: 1, news: [], days: {} }, 'an unreadable record starts fresh');
  for (let i = 0; i < 140; i++) ST.recordEdit(new Date(Date.UTC(2026, 0, 1) + i * 86400000));
  assert.strictEqual(Object.keys(JSON.parse(sEnv.saved.get(KEY)).days).length, 120, 'old days are trimmed');
  const noUser = load({ news, store: true, userId: null });
  assert.strictEqual(noUser.store.recordEdit(), false);
  assert.strictEqual(noUser.store.saveNews({ group: 'went', lines: [{ id: 'a', text: 'a' }] }), null, 'no student, nothing saved');
  assert.strictEqual(noUser.saved.size, 0);

  /* 9b. The weekly summary in the synced save: days, rooms and a count only. */
  {
    const w = load({ news, store: true }), S = w.store;
    const sunday = (d) => { const t = new Date(d.getTime() + 9 * 3600e3); t.setUTCDate(t.getUTCDate() - t.getUTCDay()); return t.toISOString().slice(0, 10); };
    w.window.CALENDAR = { getTodayKey: (d) => new Date(d.getTime() + 9 * 3600e3).toISOString().slice(0, 10),
      getCurrentCurriculumWeek: (d) => ({ occurrenceKey: `${sunday(d)}|wk`, weekStart: sunday(d), weekEnd: '9999-12-31' }) };
    let save = { meta: {} }, writes = 0, works = true;
    w.window.BoohaSaveFile = { load: () => JSON.parse(JSON.stringify(save)),
      patchDeep: (s, k, o) => { if (!works) return false; writes++; save[s][k] = Object.assign(save[s][k] || {}, o); return true; } };
    const w1 = '2027-01-03|wk', w2 = '2027-01-10|wk', mon = T('2027-01-04T03:00:00Z');
    S.recordListen('went-main-i-went-to-the-park', mon);
    S.recordListen('ate-main-i-ate-ramen', mon);
    S.recordEdit(mon);
    eq(save.meta.talkWeek, { [w1]: { d: ['2027-01-04'], r: [], n: 0 } });
    assert.strictEqual(writes, 1, 'more practice on the same day writes nothing');
    S.saveNews({ group: 'went', lines: [{ id: 'went-main-i-went-to-the-park', text: 'I went to the park.' }] }, mon);
    S.recordRoom('kitchen', w1, T('2027-01-05T03:00:00Z'));
    S.recordRoom('kitchen', w1, T('2027-01-05T04:00:00Z'));
    eq(save.meta.talkWeek[w1], { d: ['2027-01-04', '2027-01-05'], r: ['kitchen'], n: 1 });
    assert.strictEqual(S.weekSummary(T('2027-01-09T03:00:00Z')).practiceDays, 2, 'a finished room is a practice day for the student too');
    // Started on Saturday, finished on Sunday: the room is last week's, the day is today's.
    S.recordRoom('study', w1, T('2027-01-09T15:30:00Z'));
    eq(save.meta.talkWeek, { [w1]: { d: ['2027-01-04', '2027-01-05'], r: ['kitchen', 'study'], n: 1 }, [w2]: { d: ['2027-01-10'], r: [], n: 0 } });
    assert(!/went|park|ramen|ate-/.test(JSON.stringify(save)), 'the news, topic and lines never reach the synced save');
    // A save that fails: the student's own record is kept, and the day goes up later.
    works = false;
    const wed = T('2027-01-13T03:00:00Z');
    assert.strictEqual(S.recordListen('ate-main-i-ate-ramen', wed), true);
    works = true;
    S.recordListen('ate-main-i-ate-ramen', wed);
    eq(save.meta.talkWeek[w2].d, ['2027-01-10', '2027-01-13']);
    // A damaged entry is repaired from this device's own copy.
    save.meta.talkWeek = { [w2]: { d: 'x', r: null, n: 'y' } };
    S.recordEdit(T('2027-01-14T03:00:00Z'));
    eq(save.meta.talkWeek[w2], { d: ['2027-01-10', '2027-01-13', '2027-01-14'], r: [], n: 0 });
    // Talk Time alone keeps a save from looking like an empty device.
    const sync = read('js/sync-client.js'), from = sync.indexOf('  function isEmpty(blob, d) {');
    const isEmpty = vm.runInNewContext(`(${sync.slice(from, sync.indexOf('\n  }\n', from) + 4).trim()})`);
    assert.deepStrictEqual([isEmpty('adventure', save), isEmpty('adventure', { meta: { talkWeek: {} } })], [false, true]);
  }

  /* 10. Pass 3: the screen records only what the student chose, and Done saves. */
  const app = load({ news, store: true });
  const settle = async () => { await new Promise((r) => setImmediate(r)); await new Promise((r) => setImmediate(r)); };
  app.entry.listeners.click[0]();
  await settle();
  const A = app.api._screen;
  const appKey = 'booha_talk_time:v1:student-1';
  const day = () => { const r = JSON.parse(app.saved.get(appKey) || '{"days":{}}'); return Object.values(r.days)[0] || null; };
  const finishLast = () => { const a = app.FakeAudio.last; if (a && a.onended) a.onended(); };
  app.runTimers(); finishLast();   // the drawer greeting plays to the end
  assert.strictEqual(day(), null, 'the automatic greeting is not practice');
  A.pick('got');
  app.runTimers(); finishLast();   // the step cue
  assert.strictEqual(day(), null, 'a step cue is not practice');
  A.choose('got-main-i-got-a-present-from-my-grandpa');
  assert.strictEqual(day().edits, 1, 'picking a slip is an edit');
  assert.strictEqual(day().listens, 0, 'a listen counts only once it plays to the end');
  finishLast();
  assert.strictEqual(day().listens, 1);
  eq(day().clips, ['got-main-i-got-a-present-from-my-grandpa']);
  A.next();
  A.choose('got-detail-i-bought-it-with-my-own-money');
  assert.deepStrictEqual(A.state().picks.detail.length, 0, 'a slip that clashes cannot be picked');
  A.choose('got-detail-i-wanted-it-for-a-long-time');
  const editsNow = day().edits;
  A.choose('got-detail-i-wanted-it-for-a-long-time');   // off…
  A.choose('got-detail-i-wanted-it-for-a-long-time');   // …and on again
  assert.strictEqual(day().edits, editsNow, 'tapping one slip on and off again adds nothing to the record');
  A.next();
  assert.strictEqual(A.state().step, 2);
  A.next();
  assert.strictEqual(A.state().view, 'news', 'the feeling can be skipped');
  eq(A.state().lines.map((o) => o.id), ['got-main-i-got-a-present-from-my-grandpa', 'got-detail-i-wanted-it-for-a-long-time']);
  const before = day().listens;
  app.timers.length = 0;
  app.runTimers();
  for (let i = 0; i < 4; i++) { app.runTimers(); finishLast(); }
  assert.strictEqual(day().listens, before, 'the page reading itself aloud is not practice');
  A.listen();
  for (let i = 0; i < 4; i++) { finishLast(); app.runTimers(); }
  assert.strictEqual(day().listens, before + 2, 'Listen to it all counts each line heard to the end');
  A.done();
  const rec2 = JSON.parse(app.saved.get(appKey));
  assert.strictEqual(rec2.news.length, 1, 'Done saves');
  eq(rec2.news[0].lines.map((l) => l.text), ['I got a present from my grandpa.', 'I wanted it for a long time.']);
  assert.strictEqual(rec2.news[0].group, 'got');
  A.done();
  assert.strictEqual(JSON.parse(app.saved.get(appKey)).news.length, 1, 'a double tap saves once');
  app.runTimers();
  assert.strictEqual(A.state().view, 'drawer', 'back to the drawer after the stamp');
  const appOverlay = app.body.children.find((c) => c.className === 'tt-root');
  const appHtml = () => appOverlay._q['.tt-body'].innerHTML;
  assert(appHtml().includes('tt-brain'), 'the brain button in the drawer');
  assert(appHtml().includes('<ruby>今週<rt>こんしゅう</rt></ruby>のニュースはほぞんずみ'), 'the drawer says this week is saved');
  A.ledger();
  assert.strictEqual(A.state().view, 'ledger');
  assert(appHtml().includes('<ruby>準備<rt>じゅんび</rt></ruby>しました'), 'record shows the saved week');
  assert(appHtml().includes('<ruby>練習<rt>れんしゅう</rt></ruby>：1<ruby>日<rt>にち</rt></ruby>'), 'record shows practice days');
  assert(appHtml().includes('I got a present from my grandpa. I wanted it for a long time.'), 'saved news listed');
  assert(appHtml().includes('I got a present from my grandpa.</li>'), 'the day lists the lines heard');
  A.openSaved(0);
  assert.strictEqual(A.state().view, 'news');
  assert.strictEqual(A.state().mode, 'saved');
  assert(!appHtml().includes('tt-done'), 'a saved news is not saved again');
  A.back();
  assert.strictEqual(A.state().view, 'ledger', 'Back from a saved news returns to the record');
  A.back();
  assert.strictEqual(A.state().view, 'drawer');

  /* 11. Pass 3: the profile line, positive only. */
  function profileFor(storeEnv) {
    const nodes = {
      'talk-time-section': fakeEl('section'),
      'talk-time-summary': fakeEl('div'),
    };
    nodes['talk-time-section'].hidden = true;
    Object.defineProperty(nodes['talk-time-summary'], 'textContent', { set() { this.children = []; }, get() { return ''; } });
    const doc = {
      getElementById: (id) => nodes[id] || null,
      createElement: (t) => { const e = fakeEl(t); Object.defineProperty(e, 'textContent', { value: '', writable: true }); return e; },
      addEventListener() {},
    };
    const win = { BOOHA_READY: true, BoohaTalkTimeStore: storeEnv.store };
    vm.runInNewContext(PROFILE_SRC, { window: win, document: doc, console });
    return { section: nodes['talk-time-section'], rows: nodes['talk-time-summary'].children, api: win.TALK_TIME_PROFILE };
  }
  const emptyProfile = profileFor(load({ news, store: true }));
  assert.strictEqual(emptyProfile.section.hidden, true, 'nothing this week: the section stays hidden');
  assert.strictEqual(emptyProfile.rows.length, 0);
  const fullProfile = profileFor(app);
  assert.strictEqual(fullProfile.section.hidden, false);
  eq(fullProfile.rows.map((r) => r.children[0].textContent), ['今週のニュースを準備しました', '今週の練習：1日']);
  eq(fullProfile.api.linesFor({ prepared: false, practiceDays: 3 }).map((l) => l[0]), ['今週の練習：3日'], 'practice without a save');
  eq(fullProfile.api.linesFor({ prepared: true, practiceDays: 0 }).map((l) => l[0]), ['今週のニュースを準備しました'], 'a save without practice');

  /* 12. Pass 3 wiring. */

  const profile = read('profile.html');
  assert(profile.indexOf('id="talk-time-section"') > -1 && profile.indexOf('id="talk-time-section"') < profile.indexOf('id="juku-report-section"'),
    'Talk Time sits just before Juku Reports');
  assert(/<section class="rb-sec" id="talk-time-section" hidden>/.test(profile), 'hidden until there is something to show');
  const tag = (f) => profile.indexOf(`<script src="./${f}"></script>`);
  assert(tag('js/core/talk-time-store.js') > -1 && tag('js/core/talk-time-store.js') < tag('js/ui/talk-time-profile.js'), 'profile loads the store first');
  assert(tag('js/calendar.js') > -1 && tag('js/calendar.js') < tag('js/core/talk-time-store.js'), 'calendar before the store');
  assert(!/sync|fetch\(|XMLHttpRequest/.test(STORE_SRC.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')), 'the store never sends anything');

  /* 13. Pass 4: Japanese, coaching, follow-ups. */
  ['topic', 'main', 'detail', 'feeling', 'rehearse', 'question', 'askback']
    .forEach((k) => assert(news.coaching[k] && news.coaching[k].ja && news.coaching[k].text, `coaching ${k} in both languages`));
  news.groups.forEach((g) => assert(g.coach_detail && g.coach_detail.ja && g.coach_detail.text, `${g.id} has its own detail tip`));
  const fuIds = new Set();
  const fuClip = new Map();
  news.groups.forEach((g) => g.main.forEach((m) => {
    assert.strictEqual((m.followups || []).length, 2, `${m.id} has two follow-ups`);
    m.followups.forEach((q) => {
      assert(q.id && q.text && q.ja && !fuIds.has(q.id), `${q.id}: id, text, Japanese`);
      fuIds.add(q.id);
      // Its own clip, or a clip shared by follow-ups that ask the very same
      // question (one recording per question).
      assert(/^followup-[a-z0-9-]+-[ab]$/.test(q.id), `${q.id} id`);
      assert(/^news\/followups\/(followup-[a-z0-9-]+-[ab]|q-[a-z0-9-]+)\.mp3$/.test(q.audio), `${q.id} audio path`);
      if (fuClip.has(q.audio)) assert.strictEqual(fuClip.get(q.audio), q.text, `${q.audio} is shared only by the same question`);
      fuClip.set(q.audio, q.text);
      (q.skip || []).forEach((id) => assert(allIds.has(id), `${q.id} skips a real line (${id})`));
      (q.skip_shared || []).forEach((k) => assert(k === 'who', `${q.id} skip kind ${k}`));
    });
  }));
  assert(fuIds.size >= 90, 'at least the first 90 follow-ups');
  const ask = news.prompts.find((p) => p.step === 'askback');
  assert.strictEqual(ask.text, 'How about you?');
  // Choosing the follow-up: the first question nothing in the news answers.
  const byId = (id) => { for (const g of news.groups) for (const k of ['main', 'detail', 'feeling']) for (const o of (g[k] || [])) if (o.id === id) return o;
    for (const l of Object.values(news.shared)) for (const o of l) if (o.id === id) return o; throw new Error(id); };
  const fq = (...ids) => { const q = F.followupFor(ids.map(byId)); return q ? q.id : null; };
  assert.strictEqual(fq('went-main-i-went-to-the-park'), 'followup-i-went-to-the-park-a');
  assert.strictEqual(fq('went-main-i-went-to-the-park', 'went-detail-we-got-ice-cream-after'), 'followup-i-went-to-the-park-b', 'an activity answers "What did you do there?"');
  assert.strictEqual(fq('went-main-i-went-to-the-park', 'went-detail-we-walked-around-for-a-long-time', 'shared-who-i-was-with-my-mom'), null,
    'both answered: no follow-up');
  assert.strictEqual(fq('played-main-i-played-minecraft', 'shared-who-i-was-with-my-friends'), 'followup-i-played-minecraft-a');
  assert.strictEqual(fq('nothing-main-i-didnt-go-anywhere-but-i-helped-my-mom', 'nothing-detail-i-played-a-little-too', 'shared-feeling-it-was-really-fun'),
    'followup-i-didnt-go-anywhere-but-i-helped-my-mom-a');
  assert.strictEqual(fq('watched-main-i-watched-a-scary-movie', 'watched-detail-i-watched-it-twice', 'shared-feeling-it-was-a-little-scary'),
    'followup-i-watched-a-scary-movie-a', 'the optional feeling counts too');
  assert.strictEqual(F.followupFor([]), null);
  // The tip for each step; details use the topic's own tip.
  assert.strictEqual(F.stepCoach(news, group('played'), { key: 'detail' }), group('played').coach_detail);
  assert.strictEqual(F.stepCoach(news, group('played'), { key: 'main' }), news.coaching.main);

  // The screen: meanings, coaching, follow-up and ask-back.
  const p4 = load({ news, store: true });
  p4.entry.listeners.click[0]();
  await settle();
  const P = p4.api._screen;
  const p4Overlay = p4.body.children.find((c) => c.className === 'tt-root');
  const p4Body = () => p4Overlay._q['.tt-body'].innerHTML;
  const p4Slips = () => (p4Overlay._q['.tt-body']._q['.tt-slips'] || {}).innerHTML || '';
  // Pass 3: tips live behind ヒント. With a student, the drawer's tips open
  // by themselves once a week.
  const pop = () => p4Overlay.children.find((c) => c.className === 'tt-pop' && !c.removed);
  p4.runTimers();
  assert(pop(), 'the drawer tips open by themselves the first time this week');
  assert(pop().innerHTML.includes('<ruby>特別<rt>とくべつ</rt></ruby>') && pop().innerHTML.includes('<ruby>準備<rt>じゅんび</rt></ruby>'), 'topic tip and prep note in the popup');
  assert(/class="tt-pop-en-lines" hidden>/.test(pop().innerHTML), 'the English waits behind English ›');
  assert(pop().innerHTML.includes('<span class="tt-pop-en">Nothing special this week?</span>'), 'English one sentence per line');
  assert.strictEqual(p4.store.tipsSeenThisWeek(), true, 'marked for this week');
  assert.strictEqual(p4.store.weekSummary().practiceDays, 0, 'tips opening is not practice');
  assert(/<button class="tt-hint-open" type="button" hidden>/.test(SRC) && /function syncHint\(\) \{[\s\S]{0,160}btn\.hidden = !tipsFor\(\)\.length;/.test(SRC), 'ヒント shows only where there are tips');
  assert(/if \(state && state\.popup\) closePopup\(\); else close\(\);/.test(SRC), 'Escape closes the popup first');
  P.closePopup();
  assert(!pop(), 'わかった closes it');
  assert(!p4Body().includes('tt-coach'), 'nothing but the drawer on the drawer');
  P.pick('played');
  assert(!p4Body().includes('tt-coach') && !p4Body().includes('tt-hint-btn'), 'the step keeps only its cue');
  assert.strictEqual(JSON.stringify(P.tips().map((t) => t.ja)), JSON.stringify([news.coaching.main.ja]), 'the step tip is behind ヒント');
  P.popup('tips');
  assert(pop().innerHTML.includes('<ruby>合<rt>あ</rt></ruby>う<ruby>文<rt>ぶん</rt></ruby>をえらぼう'), 'main-line tip in the popup');
  P.closePopup();
  assert(p4Slips().includes('class="tt-mean"') && /class="tt-slip-ja" lang="ja" hidden><ruby>/.test(p4Slips()) || p4Slips().includes('tt-slip-ja" lang="ja" hidden>マインクラフト'),
    'each slip carries its hidden meaning');
  // Minecraft may sit on a later page once the bank is long: turn to it.
  for (let i = 0; i < 10 && !p4Slips().includes('マインクラフト'); i++) P.more();
  P.meaning('played-main-i-played-minecraft');
  assert(p4Slips().includes('<div class="tt-slip-ja" lang="ja">マインクラフトをした。</div>'), 'tapping あ shows the meaning');
  const dayRec = () => Object.values(JSON.parse(p4.saved.get('booha_talk_time:v1:student-1') || '{"days":{}}').days)[0] || null;
  assert.strictEqual(dayRec(), null, 'opening a meaning is not practice');
  P.meaning('played-main-i-played-minecraft');
  assert(p4Slips().includes('tt-slip-ja" lang="ja" hidden>マインクラフト'), 'tapping again hides it');
  P.choose('played-main-i-played-minecraft');
  P.next();
  assert(P.tips()[0].ja.includes('「ゲーム」だけだと'), 'played has its own detail tip (behind ヒント)');
  P.choose('shared-who-i-was-with-my-friends');
  P.next(); P.next();
  assert(p4Body().includes('class="tt-ticket tt-follow-open"') && !p4Body().includes('What did you build?'), 'a small button for the follow-up');
  assert(p4Body().includes('class="tt-ticket tt-askback-open"') && !p4Body().includes('How about you?'), 'a small button for ask back');
  P.popup('follow');
  assert(pop().innerHTML.includes('What did you build?'), 'the follow-up nobody answered yet, in its popup');
  P.popup('askback');
  assert(pop().innerHTML.includes('How about you?'), 'ask back, in its popup');
  assert.strictEqual(p4Overlay.children.filter((c) => c.className === 'tt-pop' && !c.removed).length, 1, 'one popup at a time');
  P.closePopup();
  assert(p4Body().includes('class="tt-line-ja" lang="ja" hidden>マインクラフトをした。'), 'page lines carry their meanings');
  assert.strictEqual(P.state().follow.id, 'followup-i-played-minecraft-a');
  // Hearing the follow-up is practice; the ask-back cue is not a line.
  const before4 = dayRec().listens;
  p4.timers.length = 0;
  p4.window.BoohaTalkTime._screen.state();   // no-op read
  const playFollow = () => { P.popup('follow'); const fsayNode = pop()._q['.tt-follow-say']; fsayNode.listeners.click[0](); };
  playFollow();
  p4.FakeAudio.last.onended();
  assert.strictEqual(dayRec().listens, before4 + 1, 'a follow-up heard to the end counts');
  assert(dayRec().clips.includes('followup-i-played-minecraft-a'));
  P.popup('askback');
  const askNode = pop()._q['.tt-askback-say'];
  askNode.listeners.click[0]();
  p4.FakeAudio.last.onended();
  assert.strictEqual(dayRec().listens, before4 + 1, '"How about you?" is a cue, not practice');
  assert(p4.played.some((u) => u.endsWith('talk_time/news/followups/followup-i-played-minecraft-a.mp3')), 'follow-up audio from talk_time/');

  /* 14. Focus, the weekly tips timer, and the speaker icon (Dec 2026 review fixes). */
  {
    const overlayOf = (e) => e.body.children.find((c) => c.className === 'tt-root');
    const popOf = (ov) => ov.children.find((c) => c.className === 'tt-pop' && !c.removed);
    const openTT = async (e) => { e.entry.listeners.click[0](); await settle(); return overlayOf(e); };

    // A tile picked during the short delay: no tips over the step, still unseen this week.
    const w1 = load({ news, store: true });
    const o1 = await openTT(w1);
    w1.api._screen.pick('went');
    w1.runTimers();
    assert(!popOf(o1), 'no tips popup over the step');
    assert.strictEqual(w1.store.tipsSeenThisWeek(), false, 'tips not marked seen when they never opened');

    // Replaying the greeting does not cancel the tips (sounds have their own timers).
    const w2 = load({ news, store: true });
    const o2 = await openTT(w2);
    o2._q['.tt-body']._q['.tt-say'].listeners.click[0]();
    w2.runTimers();
    assert(popOf(o2), 'the tips still open after the greeting is replayed');
    assert.strictEqual(w2.store.tipsSeenThisWeek(), true, 'and only then are marked seen');

    // Closing Talk Time during the delay: still unseen.
    const w3 = load({ news, store: true });
    await openTT(w3);
    w3.api.close();
    w3.runTimers();
    assert.strictEqual(w3.store.tipsSeenThisWeek(), false, 'closing first leaves the tips for next time');

    // Focus: into Talk Time and back; into each popup and back; the screen behind is inert.
    const f = load({ news, store: true });
    const page = fakeEl('main');
    f.body.children.push(page);
    f.document.activeElement = f.entry;
    const of = await openTT(f);
    assert(of.focused, 'opening moves focus into Talk Time');
    assert.strictEqual(of.attrs.tabindex, '-1');
    assert.strictEqual(page.inert, true, 'the page behind Talk Time is inert');
    f.document.activeElement = null;
    f.runTimers();
    const pop = popOf(of);
    assert(pop, 'weekly tips open');
    const titleId = pop.attrs['aria-labelledby'];
    assert(titleId && pop.innerHTML.includes(`<span class="tt-pop-title" id="${titleId}" lang="ja">ヒント</span>`), 'the popup is named by its title');
    assert(pop._q['.tt-pop-ok'].focused, 'focus moves to わかった');
    assert.strictEqual(of._q['.tt-body'].inert, true, 'the screen behind the popup is inert');
    assert.strictEqual(of._q['.tt-close'].inert, true);
    f.api._screen.closePopup();
    assert.strictEqual(of._q['.tt-body'].inert, false, 'the screen comes back');
    assert(of._q['.tt-hint-open'].focused, 'a popup that opened by itself gives focus to ヒント');
    const opener = fakeEl('button');
    f.document.activeElement = fakeEl('elsewhere');   // where focus happens to be does not matter
    f.api._screen.popup('tips', opener);
    f.api._screen.closePopup();
    assert(opener.focused, 'focus returns to the button that opened the popup (passed in, not read from focus)');
    // The ticket buttons pass their own button (the click's currentTarget).
    assert(/fopen\.addEventListener\('click', guarded\('nav', TAP\.navMs, \(e\) => openPopup\('follow', e && e\.currentTarget\)\)\)/.test(SRC));
    assert(/aopen\.addEventListener\('click', guarded\('nav', TAP\.navMs, \(e\) => openPopup\('askback', e && e\.currentTarget\)\)\)/.test(SRC));
    assert(/\.tt-hint-open'\)\.addEventListener\('click', guarded\('nav', TAP\.navMs, \(e\) => openPopup\('tips', e && e\.currentTarget\)\)\)/.test(SRC));
    assert(!/const opener = activeEl\(\)/.test(SRC), 'no return target is read from document.activeElement');
    f.api._screen.pick('played');
    f.api._screen.choose('played-main-i-played-minecraft'); f.api._screen.next();
    f.api._screen.choose('shared-who-i-was-with-my-friends'); f.api._screen.next(); f.api._screen.next();
    f.api._screen.popup('follow');
    const fp = popOf(of);
    assert(/^tt-pop-title-\d+$/.test(fp.attrs['aria-labelledby']) && fp.innerHTML.includes(`id="${fp.attrs['aria-labelledby']}" lang="ja"><ruby>先生</ruby>`.replace('<ruby>先生</ruby>', '<ruby>先生<rt>せんせい</rt></ruby>')), 'the follow-up popup is named too');
    f.api._screen.popup('askback');
    assert.strictEqual(of.children.filter((c) => c.className === 'tt-pop' && !c.removed).length, 1, 'one popup at a time');
    assert.strictEqual(of._q['.tt-body'].inert, true, 'still inert when one popup replaces another');
    f.api.close();
    assert.strictEqual(page.inert, false, 'closing brings the page back');
    assert(f.entry.focused, 'and gives focus back to the Talk Time button');

    // Regression: the automatic tips open while the greeting speaker has
    // focus; dismissing them (わかった and Escape share closePopup) gives
    // focus to ヒント, not back to the speaker.
    const g = load({ news, store: true });
    const og = await openTT(g);
    const speaker = og._q['.tt-body']._q['.tt-say'];
    g.document.activeElement = speaker;
    speaker.focused = 0;
    og._q['.tt-hint-open'].focused = 0;
    g.runTimers();
    assert(popOf(og), 'tips open by themselves');
    g.api._screen.closePopup();
    assert(og._q['.tt-hint-open'].focused, 'dismissing the automatic tips focuses ヒント');
    assert(!speaker.focused, 'not the greeting speaker that had focus');

    // Regression: Talk Time opened with focus somewhere else on the page;
    // closing gives focus to the Talk Time button (the click's currentTarget).
    const t = load({ news, store: true });
    const elsewhere = fakeEl('button');
    t.document.activeElement = elsewhere;
    t.entry.listeners.click[0]({ currentTarget: t.entry, type: 'click' });
    await settle();
    t.api.close();
    assert(t.entry.focused, 'closing returns focus to the Talk Time button');
    assert(!elsewhere.focused, 'not to wherever focus was before');
    // Opened from code (no click), the Talk Time button is still the target.
    const u = load({ news, store: true });
    u.document.activeElement = fakeEl('button');
    u.api.open();
    await settle();
    u.api.close();
    assert(u.entry.focused, 'opened from code: focus still returns to the Talk Time button');

    // The speaker icon takes the button's text colour (dark on butter, light in popups).
    assert(/\.tt-root \.tt-say svg\{width:20px;height:20px;fill:currentColor;\}/.test(SRC), 'speaker icon uses currentColor');
    assert(/\.tt-root \.tt-pop-extra \.tt-say\{[^}]*background:#2b1c10;[^}]*color:#f3e6cc;/.test(SRC), 'light icon on the dark popup button');
  }

  console.log('Talk Time passed: audio root, furigana, news bank, art, entry button, drawer, building steps, plans, quiet week, playback, clashes, optional feeling, device store, Done, record, profile line, meanings, coaching, follow-ups, ask back.');
})().catch((e) => { console.error(e); process.exit(1); });
