/* ══════════════════════════════════════════════════════════════
   tug-o-war.js  —  Beatrix's Tug-o-War (Mister Happy's House)
   Screens, input and records. The rules live in js/tug-rules.js.

   Two players sit face to face around one device: the device holder
   (HOST) has the bottom half, the classmate the top half, turned to
   face them. 1-player: Mister Happy takes the top half.
   ══════════════════════════════════════════════════════════════ */

// ─── RECORDS (booha_tug_o_war) ───
const STORE_KEY = 'booha_tug_o_war';
const RECENT_MAX = 20;

function emptyRecords() {
  return {
    rules: 1,
    totalDuels: 0, p1Wins: 0, p2Wins: 0,
    fastestWinMs: null,   // the host's quickest pull-to-win, humans only
    bestStreak: 0,        // most right answers in a row by the host
    stings: 0,            // times the host was stung OUT
    recentRuns: [],
  };
}
function loadRecords() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return Object.assign(emptyRecords(), JSON.parse(raw));
  } catch (e) {}
  return emptyRecords();
}
function saveRecords(data) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(data)); } catch (e) {}
}

/* One finished match. Records are the menu side: the classmate is
   CLASSMATE here, never the villain. */
function recordDuel(match, vsCpu, curr) {
  const rec = loadRecords();
  rec.totalDuels++;
  if (match.winner === 'p1') rec.p1Wins++;
  else if (match.winner === 'p2') rec.p2Wins++;
  if (match.winner === 'p1' && match.reason === 'pulled' && match.endMs > 0 &&
      (rec.fastestWinMs == null || match.endMs < rec.fastestWinMs)) rec.fastestWinMs = match.endMs;
  if (match.p1.bestStreak > rec.bestStreak) rec.bestStreak = match.p1.bestStreak;
  if (match.p1.out) rec.stings++;
  const brief = (p, name) => ({ name, right: p.right, wrong: p.wrong, out: !!p.out });
  rec.recentRuns.unshift({
    curr, winner: match.winner, reason: match.reason, vsCpu: !!vsCpu, timeMs: match.endMs,
    p1: brief(match.p1, match.p1.name), p2: brief(match.p2, vsCpu ? CPU_NAME : CLASSMATE_LABEL), date: today(),
  });
  if (rec.recentRuns.length > RECENT_MAX) rec.recentRuns.length = RECENT_MAX;
  saveRecords(rec);
  return rec;
}

function today() { return new Date().toISOString().slice(0, 10); }

// ─── NAMES ───
function getBoohaFirstName() {
  const raw = (localStorage.getItem('booha_first_name') || '').trim();
  if (!raw) return 'PLAYER 1';
  return (raw.length > 12 ? raw.slice(0, 12) : raw).toUpperCase();
}
function getP1Name() { return getBoohaFirstName(); }
// The menu says CLASSMATE; in the game the classmate is the villain (悪役).
const CLASSMATE_LABEL = 'CLASSMATE';
const VILLAIN_LABEL = 'VILLAIN';
const CPU_NAME = 'MISTER HAPPY';

function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[ch]);
}

// The student's own curriculum (the hub's choice), Pre-Boo when unknown.
const CURR_CODES = ['pb', 'br', 'bc'];
function studentCurriculum() {
  let c = null;
  try { c = (window.BoohaCurriculum && window.BoohaCurriculum.get && window.BoohaCurriculum.get()) || localStorage.getItem('booha_last_curr'); } catch (_) {}
  return CURR_CODES.includes(c) ? c : 'pb';
}

// ─── STATE ───
const STATE = {
  curr: studentCurriculum(),
  mode: 'vocab',          // the Tug-o-War always uses the week's vocab
  vsCpu: false,
  difficulty: 'alert',
  cards: null,            // the week's vocab, loaded on START
  seed: 0,
  match: null,
  loading: false,         // a START / REMATCH load is in flight
};

// ─── NAVIGATION ───
// Screens change behind the stained-glass iris (as in the Snap Test and
// the Liar Machine). Skipped when the device asks for reduced motion.
const IRIS_CLOSE_MS = 230, IRIS_OPEN_MS = 280;
function reducedMotion() {
  try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (_) { return false; }
}
function swapScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById('screen-' + id).classList.add('active');
  document.getElementById('tug-exit-btn').style.display = id === 'title' ? 'block' : 'none';
  if (id === 'title') renderHostPill();
}
function openIris() {
  const iris = document.getElementById('iris');
  if (!iris) return;
  iris.classList.remove('close');
  iris.classList.add('open');
  setTimeout(() => iris.classList.remove('open'), IRIS_OPEN_MS);
}
function showScreen(id) {
  if (id !== 'game') cancelPendingStart();   // leaving: a START still loading must not open the duel
  const iris = document.getElementById('iris');
  if (!iris || reducedMotion()) { swapScreen(id); return; }
  iris.classList.remove('open');
  iris.classList.add('close');
  sfx('whoosh');
  setTimeout(() => { swapScreen(id); openIris(); }, IRIS_CLOSE_MS);
}

// The menu's HOST pill: who holds the device, their curriculum, wins.
const CURR_LABELS = { pb: 'PRE-BOO', br: 'BOO-RICULUM', bc: 'BOO-CONTINUUM' };
function renderHostPill() {
  const name = document.getElementById('host-name');
  const curr = document.getElementById('host-curr');
  if (name) name.textContent = getP1Name();
  if (!curr) return;
  const wins = loadRecords().p1Wins || 0;
  curr.textContent = `${CURR_LABELS[STATE.curr] || ''} · VOCAB` + (wins ? ` · ${wins} ${wins === 1 ? 'win' : 'wins'}` : '');
}

function exitToGameRoom() {
  try { localStorage.setItem('hh_return_scene', 'game-room'); } catch (_) {}
  music('off');
  const overlay = document.getElementById('flash-overlay');
  overlay.style.background = '#000';
  overlay.style.opacity = '1';
  overlay.style.transition = 'opacity 0.4s ease-in';
  setTimeout(() => { window.location.href = 'happy_house.html'; }, 450);
}

function selectOpt(group, val) {
  if (STATE[group] !== val) cancelPendingStart();   // a load in flight was for the old choice
  STATE[group] = val;
  const g = document.getElementById(group + '-group');
  if (g) g.querySelectorAll('.sel-btn').forEach(b => b.classList.toggle('active', b.dataset.val === val));
}

function goToSetup(vsCpu) {
  STATE.vsCpu = vsCpu;
  enterSetup();
  showScreen('setup');
}

function enterSetup() {
  const diffBlock = document.getElementById('difficulty-setup-block');
  if (diffBlock) diffBlock.style.display = STATE.vsCpu ? '' : 'none';
  ['curr', 'difficulty'].forEach(group => selectOpt(group, STATE[group]));
  const title = document.getElementById('setup-title');
  if (title) title.innerHTML = STATE.vsCpu
    ? 'vs MISTER HAPPY<span class="jp">ひとりで たいせん</span>'
    : 'vs CLASSMATE<span class="jp">ともだちと たいせん</span>';
  const seats = document.getElementById('rule-seats');
  const seatsJp = document.getElementById('rule-seats-jp');
  if (seats && seatsJp) {
    if (STATE.vsCpu) { seats.textContent = `${getP1Name()} PLAYS THE BOTTOM HALF`; seatsJp.textContent = 'がめんの したが あなた'; }
    else { seats.textContent = `SIT FACE TO FACE · ${getP1Name()} HAS THE BOTTOM`; seatsJp.textContent = 'むかいあって すわる'; }
  }
}

// ─── CONTENT: this week's vocab ───
function getMonthFolder() {
  if (window.CALENDAR && window.CALENDAR.getCurrentCurriculumWeek) return window.CALENDAR.getCurrentCurriculumWeek().monthSlug;
  return ['january','february','march','april','may','june','july','august','september','october','november','december'][new Date().getMonth()];
}
// The curriculum week: each month's vocab file holds 4 weeks of 15 cards;
// a 5th calendar week repeats Week 4 (same rule as the study games).
const CARDS_PER_WEEK = 15;
function getWeek() {
  let n = 1;
  try { if (window.CALENDAR && window.CALENDAR.getCurrentCurriculumWeek) n = Number(window.CALENDAR.getCurrentCurriculumWeek().weekNumber) || 1; } catch (_) {}
  return { monthSlug: getMonthFolder(), weekNumber: Math.max(1, Math.min(4, n)) };
}
async function loadContent(curr, week) {
  const path = `content/${curr}/${week.monthSlug}/vocab.json`;
  try {
    const res = await fetch(path);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    const list = Array.isArray(data) ? data : (data.cards || data.items || []);
    const start = (week.weekNumber - 1) * CARDS_PER_WEEK;
    return list.slice(start, start + CARDS_PER_WEEK).map(c => ({
      en: String(c.en || '').trim(),
      jp: String(c.jp || c.ja || '').trim(),
      hira: String(c.hira || c.hiragana || c.kana || '').trim(),
      mp3: String(c.mp3 || '').trim(),
    })).filter(c => c.en && c.jp);
  } catch (e) {
    console.warn('Failed to load content:', path, e);
    return null;
  }
}

// ─── START ───
// One load at a time: a second START / REMATCH tap while the cards are
// loading is ignored, so a late load can't restart a match already playing.
// Each START / REMATCH is one request. It remembers the choices it was
// made with (curriculum, opponent, speed, week), so the match is set up and
// recorded with those, not with whatever is selected when the cards arrive.
// Leaving the screen or changing a choice cancels it.
let startSeq = 0;
function cancelPendingStart() { if (STATE.loading) { startSeq++; STATE.loading = false; } }
async function startDuel() {
  if (STATE.loading) return;
  STATE.loading = true;
  const req = { id: ++startSeq, curr: STATE.curr, vsCpu: STATE.vsCpu, difficulty: STATE.difficulty, week: getWeek() };
  let cards;
  try { cards = await loadContent(req.curr, req.week); }
  finally { if (req.id === startSeq) STATE.loading = false; }
  if (req.id !== startSeq) return;            // cancelled while loading
  if (!cards || cards.length < TugRules.CHOICES) {
    toast("NO CARDS THIS WEEK", 'こんしゅうの カードが ないよ');
    return;
  }
  STATE.cards = cards;
  STATE.seed = (Math.random() * 0xFFFFFFFF) >>> 0;   // fresh deck every duel
  const deck = TugRules.buildDeck(cards, STATE.seed);
  if (!deck.length) { toast("NO CARDS THIS WEEK", 'こんしゅうの カードが ないよ'); return; }
  STATE.match = TugRules.newMatch({
    mode: req.vsCpu ? 'cpu' : '2p', deck,
    p1Name: getP1Name(), p2Name: req.vsCpu ? CPU_NAME : VILLAIN_LABEL,
  });
  STATE.match.curr = req.curr;
  STATE.match.difficulty = req.difficulty;
  STATE.match.monthSlug = req.week.monthSlug;
  beginMatch();
}
let toastTimer = 0;
function toast(main, jp) {
  const el = document.getElementById('tug-toast');
  if (!el) return;
  el.innerHTML = `${escapeHTML(main)}<span>${escapeHTML(jp)}</span>`;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

// ─── THE DUEL ───
// The halves are built once from one template; the top one is turned to
// face the classmate. Each answer button carries the card it was drawn
// for, so a tap that lands after the card changed is ignored.
const CARD_GAP_MS = 280;       // after a right answer, before the next card
const END_MOMENT_MS = 2200;    // the win / OUT moment on the halves, then the results
const COUNT_STEP_MS = 700;
const BEE_SRC = {
  body: 'assets/happy_house/tug-o-war/bee-body.webp',
  angry: 'assets/happy_house/tug-o-war/bee-angry.webp',
  sting: 'assets/happy_house/tug-o-war/bee-sting.webp',
};
const GAME = {
  playing: false, gap: false, startAt: 0, shownId: -1,
  clockTimer: 0, cpuTimer: 0, gapTimer: 0, dizzyTimers: { p1: 0, p2: 0 }, endTimer: 0, countTimers: [],
};

function nowMs() { return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now(); }
function matchMs() { return Math.max(0, nowMs() - GAME.startAt); }

function halfHTML(who) {
  const quit = who === 'p1' ? '<button class="tug-quit" id="tug-quit">MENU</button>' : '';
  return `
    <div class="tug-prompt">
      <div class="tug-card" data-el="card"><span class="tug-hira" data-el="hira"></span><span class="tug-jp" data-el="jp"></span></div>
      <div class="tug-ask">In English? · えいごで なに？</div>
      <div class="tug-honey-badge"><b>HONEY ROUND</b><i>×2</i><span>せいかいで 2マス</span></div>
    </div>
    <div class="tug-answers">
      ${[0, 1, 2, 3].map(i => `<button class="tug-ans" data-i="${i}"></button>`).join('')}
    </div>
    <div class="tug-spell">
      <div class="tug-spell-left">
        <button class="tug-listen" data-el="listen">LISTEN <span class="jp">きく</span></button>
        <div class="tug-hint" data-el="hint"></div>
        <div class="tug-slots" data-el="slots"></div>
      </div>
      <div class="tug-spell-right" data-el="tiles"></div>
    </div>
    <div class="tug-dizzy">DIZZY!<span>ふらふら</span></div>
    <div class="tug-banner"><div class="tb-main" data-el="main"></div><div class="tb-jp" data-el="bjp"></div><div class="tb-sub" data-el="sub"></div><div class="tb-btns" data-el="btns"></div></div>
    <div class="tug-hud">
      <span class="tug-tag" data-el="tag"></span>
      <span class="tug-pips">MISSES <i></i><i></i><i></i></span>
      ${quit}
      <span class="tug-clock" data-el="clock">90</span>
    </div>`;
}
// In 1-player the top half is Mister Happy's: no tap, click or key on it
// counts (his moves come from his own timer, not from the buttons).
function humanSide(who) { return !(who === 'p2' && STATE.match && STATE.match.mode === 'cpu'); }
function lockCpuSide() {
  const cpu = STATE.match && STATE.match.mode === 'cpu';
  const h = half('p2');
  if (!h) return;
  ['.tug-ans', '.tug-tile', '.tug-listen'].forEach(sel => h.querySelectorAll(sel).forEach(b => { b.disabled = cpu; b.tabIndex = cpu ? -1 : 0; }));
  h.setAttribute('aria-hidden', cpu ? 'true' : 'false');
}
function half(who) { return document.getElementById('half-' + who); }
function part(who, name) { const h = half(who); return h && h.querySelector(`[data-el="${name}"]`); }

function buildDuelScreen() {
  ['p1', 'p2'].forEach(who => {
    const h = half(who);
    if (!h) return;
    h.innerHTML = halfHTML(who);
    h.querySelectorAll('.tug-ans').forEach(b => onPress(b, () => { if (humanSide(who)) onAnswer(who, Number(b.dataset.i)); }));
    onPress(part(who, 'listen'), () => { if (humanSide(who)) playWord(); });
  });
  const notches = document.getElementById('tug-notches');
  if (notches) {
    let n = '';
    for (let k = 1; k <= TugRules.NOTCHES_TO_WIN; k++) {
      const end = k === TugRules.NOTCHES_TO_WIN ? ' end' : '';
      n += `<i class="tug-notch${end} p1" data-k="${k}" style="top:calc(50% + ${k * 8.4}%)"></i>`;
      n += `<i class="tug-notch${end} p2" data-k="${-k}" style="top:calc(50% - ${k * 8.4}%)"></i>`;
    }
    notches.innerHTML = n;
  }
  const quit = document.getElementById('tug-quit');
  onPress(quit, quitPress);
}

function resetDuelScreen() {
  const m = STATE.match;
  const game = document.getElementById('screen-game');
  game.classList.remove('honey-on');
  game.style.setProperty('--pos', '0');
  document.getElementById('tug-rope').classList.remove('snapped', 'honey');
  ['p1', 'p2'].forEach(who => {
    const h = half(who);
    h.className = `tug-half ${who === 'p1' ? 'bottom' : 'top'}${who === 'p2' && m.mode === 'cpu' ? ' cpu' : ''}`;
    part(who, 'tiles').innerHTML = ''; part(who, 'slots').innerHTML = '';
    part(who, 'tag').textContent = who === 'p1' ? `持ち主 ${m.p1.name}` : (m.mode === 'cpu' ? CPU_NAME : `悪役 ${VILLAIN_LABEL}`);
    part(who, 'btns').innerHTML = '';
    updatePips(who);
  });
  const quit = document.getElementById('tug-quit');
  if (quit) { quit.classList.remove('armed'); quit.textContent = 'MENU'; }
  setBee('home');
  renderRope();
  renderClock(TugRules.ROUND_MS);
  lockCpuSide();
}

function clearDuelTimers() {
  clearInterval(GAME.clockTimer); clearTimeout(GAME.cpuTimer); clearTimeout(GAME.gapTimer); clearTimeout(GAME.endTimer);
  clearTimeout(GAME.dizzyTimers.p1); clearTimeout(GAME.dizzyTimers.p2);
  GAME.epoch = (GAME.epoch || 0) + 1;   // any transition still pending is now stale
  GAME.countTimers.forEach(t => clearTimeout(t)); GAME.countTimers = [];
}

function beginMatch() {
  clearDuelTimers();
  GAME.playing = false; GAME.gap = true; GAME.shownId = -1; GAME.lastTick = 0; GAME.lastMiss = '';
  resetDuelScreen();
  showCard(true);                 // the first card waits face up under the countdown
  showScreen('game');
  music('duel');
  countdown(() => {
    GAME.startAt = nowMs();
    GAME.playing = true; GAME.gap = false;
    GAME.clockTimer = setInterval(tickClock, 200);
    scheduleCpu();
  });
}

function countdown(done) {
  const box = document.getElementById('tug-count');
  const say = (text) => {
    box.querySelectorAll('div').forEach(d => { d.textContent = text; d.classList.remove('pop'); void d.offsetWidth; d.classList.add('pop'); });
  };
  box.classList.add('show');
  const steps = ['3', '2', '1', 'PULL!'];
  steps.forEach((s, i) => GAME.countTimers.push(setTimeout(() => { say(s); sfx(i < 3 ? 'count' : 'go'); }, 300 + i * COUNT_STEP_MS)));
  GAME.countTimers.push(setTimeout(() => { box.classList.remove('show'); done(); }, 300 + steps.length * COUNT_STEP_MS - 250));
}

// Both halves show the same card. Long text (Boo-riculum sentences) gets
// a smaller size so it fits on the buttons.
function showCard(first) {
  const card = TugRules.currentCard(STATE.match);
  GAME.shownId = card.id;
  const hira = card.hira && card.hira !== card.jp ? card.hira : '';
  ['p1', 'p2'].forEach(who => {
    part(who, 'jp').textContent = card.jp;
    part(who, 'jp').classList.toggle('long', card.jp.length > 7);
    part(who, 'hira').textContent = hira;
    const c = part(who, 'card'); c.classList.remove('deal'); void c.offsetWidth; c.classList.add('deal');
    half(who).querySelectorAll('.tug-ans').forEach((b, i) => {
      b.textContent = card.choices[i];
      b.classList.remove('right', 'wrong');
      b.classList.toggle('long', card.choices.some(t => t.length > 12));
    });
  });
  const honey = !!card.honey;
  document.getElementById('screen-game').classList.toggle('honey-on', honey);
  document.getElementById('tug-rope').classList.toggle('honey', honey);
  if (honey) { setBee('home', 'pleased'); if (!first) sfx('honey'); }
  if (!first) scheduleCpu();
}

function onAnswer(who, i) {
  const m = STATE.match;
  if (!m || !GAME.playing || GAME.gap) return;
  const card = TugRules.currentCard(m);
  const r = m.tiebreak && m.tiebreak.sudden
    ? TugRules.suddenAnswer(m, who, GAME.shownId, i, matchMs())
    : TugRules.answer(m, who, GAME.shownId, i, matchMs());
  const btn = half(who).querySelectorAll('.tug-ans')[i];
  if (r.result === 'right') {
    btn.classList.add('right');
    sfx(r.honey ? 'honeyPull' : 'pull');
    const h = half(who); h.classList.remove('pull'); void h.offsetWidth; h.classList.add('pull');
    renderRope();
    updatePips(who);
    setBee(beeTarget().who, beeTarget().mood);
    if (m.over) { endMatch(); return; }
    GAME.gap = true;
    clearTimeout(GAME.cpuTimer);
    clearTimeout(GAME.gapTimer);
    const epoch = GAME.epoch;
    GAME.gapTimer = setTimeout(() => {
      if (epoch !== GAME.epoch) return;      // the tiebreak (or the end) took over
      GAME.gap = false;
      showCard(false);
    }, CARD_GAP_MS);
  } else if (r.result === 'wrong') {
    GAME.lastMiss = who;
    btn.classList.remove('wrong'); void btn.offsetWidth; btn.classList.add('wrong');
    updatePips(who);
    if (r.sting) { endMatch(); return; }
    sfx(r.misses >= 2 ? 'angry' : 'buzz');
    makeDizzy(who);
    const t = beeTarget(); setBee(t.who, t.mood);
    if (who === 'p2' && m.mode === 'cpu') scheduleCpuRetry(card.id);
  } else if (r.result === 'dizzy') {
    sfx('dizzy');
  }
}

function makeDizzy(who) {
  const h = half(who);
  h.classList.remove('dizzy'); void h.offsetWidth; h.classList.add('dizzy');
  clearTimeout(GAME.dizzyTimers[who]);
  GAME.dizzyTimers[who] = setTimeout(() => {
    h.classList.remove('dizzy');
    half(who).querySelectorAll('.tug-ans.wrong').forEach(b => b.classList.remove('wrong'));
  }, TugRules.DIZZY_MS);
}

function updatePips(who) {
  const p = STATE.match[who];
  half(who).querySelectorAll('.tug-pips i').forEach((dot, k) => dot.classList.toggle('on', k < p.missStreak));
  half(who).classList.toggle('angry', p.missStreak >= 2 && !STATE.match.over);
}

function renderRope() {
  const m = STATE.match;
  const pos = Math.max(-TugRules.NOTCHES_TO_WIN, Math.min(TugRules.NOTCHES_TO_WIN, m.rope));
  document.getElementById('screen-game').style.setProperty('--pos', String(pos));
  document.querySelectorAll('#tug-notches .tug-notch').forEach(n => {
    const k = Number(n.dataset.k);
    n.classList.toggle('lit', (k > 0 && pos >= k) || (k < 0 && pos <= k));
  });
}

/* Beatrix goes to whoever has more misses in a row (one miss: she buzzes
   over them; two: angry). No misses: she waits by the knot, glowing pink
   on a honey card. */
function beeTarget() {
  const m = STATE.match;
  const a = m.p1.missStreak, b = m.p2.missStreak;
  if (!a && !b) return { who: 'home', mood: TugRules.currentCard(m).honey ? 'pleased' : '' };
  const who = a > b ? 'p1' : b > a ? 'p2' : (GAME.lastMiss || 'p1');
  return { who, mood: Math.max(a, b) >= 2 ? 'angry' : '' };
}
function setBee(where, mood) {
  const bee = document.getElementById('tug-bee');
  const body = document.getElementById('tug-bee-body');
  if (!bee || !body) return;
  bee.classList.remove('at-home', 'at-p1', 'at-p2', 'angry', 'pleased', 'stinging');
  bee.classList.add('at-' + where);
  if (mood) bee.classList.add(mood);
  const src = mood === 'stinging' ? BEE_SRC.sting : mood === 'angry' ? BEE_SRC.angry : BEE_SRC.body;
  if (body.getAttribute('src') !== src) body.setAttribute('src', src);
}

// ─── CLOCK ───
function renderClock(leftMs) {
  const secs = Math.max(0, Math.ceil(leftMs / 1000));
  ['p1', 'p2'].forEach(who => {
    const c = part(who, 'clock');
    if (!c) return;
    c.textContent = STATE.match && STATE.match.tiebreak ? '!!' : String(secs);
    c.classList.toggle('hurry', secs <= 10 && !(STATE.match && STATE.match.tiebreak));
  });
}
function tickClock() {
  const m = STATE.match;
  if (!GAME.playing || !m || m.over || m.tiebreak) return;
  const left = TugRules.ROUND_MS - matchMs();
  renderClock(left);
  const secs = Math.ceil(left / 1000);
  if (secs <= 5 && secs > 0 && secs !== GAME.lastTick) { GAME.lastTick = secs; sfx('tick'); }
  if (left > 0) return;
  // Time up: the rope's side wins. Dead centre: the Spelling Bee (listen,
  // spell the word with the letter tiles, first one wins). A week with no
  // single word to spell goes to sudden death (next right answer wins).
  TugRules.timeUp(m, STATE.cards || [], STATE.seed, matchMs());
  if (m.over) { endMatch(); return; }
  renderClock(0);
  // The tiebreak owns the screen now: a card change still pending from a
  // last-second pull is dropped, so it can't reopen play during the call.
  GAME.gap = true;
  clearTimeout(GAME.cpuTimer);
  clearTimeout(GAME.gapTimer);
  GAME.epoch = (GAME.epoch || 0) + 1;
  const epoch = GAME.epoch;
  const spelling = !m.tiebreak.sudden;
  setSudden(true, spelling);
  sfx(spelling ? 'spell' : 'sudden');
  setBee('home', 'pleased');
  GAME.gapTimer = setTimeout(() => {
    if (epoch !== GAME.epoch) return;
    GAME.gap = false; setSudden(false);
    if (spelling) startSpelling(); else showCard(false);
  }, 1800);
}
function setSudden(on, spelling) {
  ['p1', 'p2'].forEach(who => {
    const h = half(who);
    h.classList.toggle('sudden', on);
    if (!on) return;
    part(who, 'main').textContent = spelling ? 'SPELLING BEE!' : 'SUDDEN DEATH!';
    part(who, 'bjp').textContent = spelling ? 'きいて、つづろう！ さきに つづった ほうが かち' : 'つぎに せいかいした ほうが かち！';
    part(who, 'sub').textContent = spelling ? 'Listen and spell it. First one wins!' : 'Next right answer wins!';
  });
}

// ─── SPELLING BEE ───
// Each half gets the hint, empty letter slots and the same letter tiles.
// A right letter fills the next slot; a wrong one is 1 s dizzy (no sting).
function startSpelling() {
  const t = STATE.match.tiebreak;
  ['p1', 'p2'].forEach(who => {
    const h = half(who);
    h.classList.add('spelling');
    part(who, 'hint').textContent = `ヒント：${t.jp}`;
    part(who, 'slots').innerHTML = t.word.split('').map(() => '<span class="tug-slot"></span>').join('');
    part(who, 'tiles').innerHTML = t.tiles.map((l, i) => `<button class="tug-tile" data-i="${i}">${escapeHTML(l.toUpperCase())}</button>`).join('');
    h.querySelectorAll('.tug-tile').forEach(b => onPress(b, () => { if (humanSide(who)) onTile(who, Number(b.dataset.i)); }));
    markNextSlot(who);
  });
  lockCpuSide();
  playWord();
  scheduleCpuSpell();
}
function markNextSlot(who) {
  const t = STATE.match.tiebreak;
  half(who).querySelectorAll('.tug-slot').forEach((slot, k) => {
    slot.classList.toggle('filled', k < t.progress[who]);
    slot.classList.toggle('next', k === t.progress[who]);
    slot.textContent = k < t.progress[who] ? t.word.charAt(k).toUpperCase() : '';
  });
}
function onTile(who, i) {
  const m = STATE.match;
  if (!m || !GAME.playing || GAME.gap || !m.tiebreak || m.tiebreak.sudden) return;
  const tile = half(who).querySelectorAll('.tug-tile')[i];
  if (!tile || tile.classList.contains('used')) return;
  const r = TugRules.spellTap(m, who, m.tiebreak.tiles[i], matchMs());
  if (r.result === 'right') {
    tile.classList.add('used');
    markNextSlot(who);
    sfx('letter');
    if (m.over) { endMatch(); return; }
  } else if (r.result === 'wrong') {
    tile.classList.remove('wrong'); void tile.offsetWidth; tile.classList.add('wrong');
    sfx('buzz');
    makeDizzy(who);
  } else if (r.result === 'dizzy') {
    sfx('dizzy');
  }
}
// The word's own recording (the same file the study decks play).
const AUDIO_FOLDER = { pb: 'pre_boo', br: 'boo_riculum', bc: 'boo_continuum' };
const MON_CODE = { january: 'jan', february: 'feb', march: 'mar', april: 'apr', may: 'may', june: 'jun',
  july: 'jul', august: 'aug', september: 'sep', october: 'oct', november: 'nov', december: 'dec' };
function wordUrl(mp3) {
  const rootUrl = window.BOOHA_MEDIA && window.BOOHA_MEDIA.audioRoot;
  if (!rootUrl || !mp3) return '';
  const m = STATE.match || {};
  return `${rootUrl}/${MON_CODE[m.monthSlug || getMonthFolder()] || 'jan'}/${AUDIO_FOLDER[m.curr || STATE.curr] || 'pre_boo'}/vocab/${mp3}`;
}
let wordAudio = null;
function playWord() {
  const t = STATE.match && STATE.match.tiebreak;
  const url = t && wordUrl(t.mp3);
  if (!url) return;
  try {
    if (wordAudio) { wordAudio.pause(); }
    wordAudio = new Audio(url);
    const p = wordAudio.play();
    if (p && p.catch) p.catch(() => {});
  } catch (_) {}
}
// Mister Happy spells too: a letter at a time at his speed, now and then
// a wrong tile (then he is dizzy like anyone else).
function scheduleCpuSpell() {
  clearTimeout(GAME.cpuTimer);
  const m = STATE.match;
  if (!m || m.mode !== 'cpu' || !GAME.playing || m.over || !m.tiebreak || m.tiebreak.sudden) return;
  const prof = TugRules.CPU_PROFILES[m.difficulty] || TugRules.CPU_PROFILES.alert;
  const t = m.tiebreak;
  const delay = Math.max(450, Math.round(prof.avgMs * 0.4 + (Math.random() - 0.5) * prof.jitterMs * 0.4));
  GAME.cpuTimer = setTimeout(() => {
    if (!GAME.playing || m.over) return;
    const tiles = half('p2').querySelectorAll('.tug-tile');
    const want = t.word.charAt(t.progress.p2);
    const free = (ok) => t.tiles.map((l, i) => i).filter(i => !tiles[i] || !tiles[i].classList.contains('used')).filter(i => (t.tiles[i] === want) === ok);
    const slip = Math.random() < prof.errorRate * 1.5 && free(false).length;
    const pick = (slip ? free(false) : free(true))[0];
    if (pick == null) return;
    if (matchMs() < t.dizzyUntil.p2) { scheduleCpuSpell(); return; }
    onTile('p2', pick);
    if (!m.over) GAME.cpuTimer = setTimeout(scheduleCpuSpell, slip ? TugRules.DIZZY_MS : 0);
  }, delay);
}

// ─── MISTER HAPPY ───
function scheduleCpu() {
  clearTimeout(GAME.cpuTimer);
  const m = STATE.match;
  if (!m || m.mode !== 'cpu' || !GAME.playing || m.over) return;
  const card = TugRules.currentCard(m);
  const plan = TugRules.cpuTurn(card, m.difficulty, STATE.seed);
  GAME.cpuTimer = setTimeout(() => cpuTap(card.id, plan.choice), plan.delayMs);
}
function scheduleCpuRetry(cardId) {
  clearTimeout(GAME.cpuTimer);
  const card = TugRules.currentCard(STATE.match);
  GAME.cpuTimer = setTimeout(() => cpuTap(cardId, card.answer), TugRules.DIZZY_MS + 500);
}
function cpuTap(cardId, choice) {
  if (!GAME.playing || GAME.gap || GAME.shownId !== cardId) return;
  onAnswer('p2', choice);
}

// ─── THE END ───
const END_TEXT = {
  pulled: { win: ['WINS!', 'かち！'], lose: ['PULLED OVER!', 'ひっぱられた！'] },
  stung:  { win: ['WINS!', 'あいてが さされた！'], lose: ['OUCH! OUT!', '3かい まちがえて さされた！'] },
  time:   { win: ['WINS!', 'タイムアップ！ かち！'], lose: ['TIME UP!', 'タイムアップ！'] },
  sudden: { win: ['WINS!', 'サドンデスで かち！'], lose: ['SO CLOSE!', 'おしい！'] },
  spelled:{ win: ['WINS!', 'スペルで かち！'], lose: ['SO CLOSE!', 'おしい！'] },
};
function endMatch() {
  const m = STATE.match;
  GAME.playing = false; GAME.gap = true;
  clearDuelTimers();
  // A new fastest win beats an earlier one (the very first win is not a record).
  const before = loadRecords().fastestWinMs;
  const after = recordDuel(m, m.mode === 'cpu', m.curr).fastestWinMs;
  GAME.newFastest = before != null && after != null && after < before;
  const loser = m.winner === 'p1' ? 'p2' : 'p1';
  document.getElementById('screen-game').classList.remove('honey-on');
  if (m.reason === 'stung') {
    setBee(loser, 'stinging');
    document.getElementById('tug-rope').classList.add('snapped');
    sfx('sting');
    setTimeout(() => sfx('snap'), 250);
  } else {
    setBee('home', 'pleased');
    sfx('win');
  }
  const text = END_TEXT[m.reason] || END_TEXT.pulled;
  [[m.winner, true], [loser, false]].forEach(([who, won]) => {
    const h = half(who);
    h.classList.remove('dizzy', 'angry', 'sudden', 'spelling');
    h.classList.add('ended', won ? 'won' : 'lost');
    const name = who === 'p1' ? m.p1.name : (m.mode === 'cpu' ? CPU_NAME : VILLAIN_LABEL);
    part(who, 'main').textContent = won ? `${name} ${text.win[0]}` : text.lose[0];
    part(who, 'bjp').textContent = won ? text.win[1] : text.lose[1];
    part(who, 'sub').textContent = !won && m.reason === 'stung' ? "Beatrix stung you. Answer, don't mash!" : `${m[who].right} right · ${m[who].wrong} wrong`;
  });
  GAME.endTimer = setTimeout(goToResults, END_MOMENT_MS);
}

// ─── RESULTS (faces the device holder) ───
const HOW_TEXT = {
  pulled: (w, l) => [`PULLED ${l} OVER THE LINE`, 'ひっぱって かち！'],
  stung:  (w, l) => [`BEATRIX STUNG ${l}: 3 MISSES IN A ROW`, '3かい つづけて まちがえて アウト'],
  time:   () => ['TIME UP: THE ROPE WAS ON THEIR SIDE', 'タイムアップ！'],
  spelled:(w, l, m) => [`SPELLED "${String(m.tiebreak && m.tiebreak.word || '').toUpperCase()}" FIRST`, 'スペリング・ビーで かち！'],
  sudden: () => ['SUDDEN DEATH: NEXT RIGHT ANSWER', 'サドンデスで かち！'],
};
function sideName(m, who) { return who === 'p1' ? m.p1.name : (m.mode === 'cpu' ? CPU_NAME : VILLAIN_LABEL); }
function renderResults() {
  const m = STATE.match;
  const winner = sideName(m, m.winner), loser = sideName(m, m.winner === 'p1' ? 'p2' : 'p1');
  const title = document.getElementById('res-title');
  title.textContent = `${winner} WINS!`;
  title.classList.toggle('p2', m.winner === 'p2');
  const how = (HOW_TEXT[m.reason] || HOW_TEXT.pulled)(winner, loser, m);
  document.getElementById('res-how').innerHTML = `${escapeHTML(how[0])}<span class="jp">${escapeHTML(how[1])}</span>`;
  document.getElementById('res-new').innerHTML = GAME.newFastest
    ? `<span class="res-new">NEW FASTEST WIN! ${(m.endMs / 1000).toFixed(1)}s · さいそく きろく！</span>` : '';
  ['p1', 'p2'].forEach(who => {
    const p = m[who];
    const card = document.getElementById('res-card-' + who);
    card.classList.toggle('winner', m.winner === who);
    card.innerHTML = `
      <div class="res-name">${who === 'p1' ? '持ち主 ' : (m.mode === 'cpu' ? '' : '悪役 ')}${escapeHTML(sideName(m, who))}</div>
      <div class="res-stats">
        <span><b>${p.right}</b>right</span><span><b>${p.wrong}</b>wrong</span>
        <span><b>${p.bestStreak}</b>in a row</span><span><b>${p.honey}</b>honey</span>
      </div>
      ${p.out ? '<div class="res-out">STUNG! OUT</div>' : ''}`;
  });
}
function goToResults() {
  renderResults();
  showScreen('result');
  music('results');
}

// Leaving mid-duel takes two taps, so a bump can't end the game.
function quitPress() {
  const q = document.getElementById('tug-quit');
  if (!q) return;
  if (!q.classList.contains('armed')) {
    q.classList.add('armed'); q.textContent = 'QUIT? TAP AGAIN';
    clearTimeout(quitPress._t);
    quitPress._t = setTimeout(() => { q.classList.remove('armed'); q.textContent = 'MENU'; }, 2500);
    return;
  }
  clearTimeout(quitPress._t);
  GAME.playing = false; GAME.gap = true;
  clearDuelTimers();
  showScreen('title');
}

// Sounds: js/tug-sfx.js (loud, funny, made in code). Never throws.
function sfx(name) { try { if (window.TugSFX) window.TugSFX.play(name); } catch (_) {} }
function music(level) { try { if (window.TugSFX) window.TugSFX.music(level); } catch (_) {} }

// Button sounds on the menu side, and the menu music starts on the first
// tap (iPad only allows audio from a tap).
document.addEventListener('pointerdown', (e) => {
  const t = e.target && e.target.closest ? e.target : null;
  if (!t || t.closest('.tug-ans, .tug-tile')) return;
  if (t.closest('.sel-btn')) sfx('select');
  else if (t.closest('.candy, #tug-exit-btn')) sfx('tap');
  const active = document.querySelector('.screen.active');
  const id = active ? active.id : '';
  if (id === 'screen-result') music('results');
  else if (id !== 'screen-game') music('menu');
}, true);

// ─── RECORDS MODAL ───
function openRecords() {
  renderRecords();
  document.getElementById('records-modal').classList.add('open');
  document.getElementById('records-sub').textContent = `${getP1Name()}'S RECORDS`;
}
function closeRecords() { document.getElementById('records-modal').classList.remove('open'); }

function opponentLabel(r) { return r.vsCpu ? CPU_NAME : CLASSMATE_LABEL; }
const REASON_TEXT = { pulled: 'PULLED', stung: 'STUNG', time: 'TIME', spelled: 'SPELLING BEE', sudden: 'SUDDEN DEATH' };

function renderRecords() {
  const rec = loadRecords();
  const p1NameHTML = escapeHTML(getP1Name());
  const total = rec.totalDuels || 0;
  const winRate = total === 0 ? '-' : Math.round((rec.p1Wins || 0) / total * 100) + '%';
  const fastest = rec.fastestWinMs
    ? `<span class="records-best-val">${(rec.fastestWinMs / 1000).toFixed(1)}s</span>`
    : '<span class="records-best-val none">NO WINS YET</span>';
  const streak = rec.bestStreak
    ? `<span class="records-best-val">${rec.bestStreak}</span>`
    : '<span class="records-best-val none">NO DUELS YET</span>';

  let recentHTML = '';
  if (!rec.recentRuns.length) {
    recentHTML = '<div style="color:var(--dim);font-size:11px;padding:8px 0;">No duels yet.</div>';
  } else {
    rec.recentRuns.forEach(r => {
      const p1 = escapeHTML((r.p1 && r.p1.name) || getP1Name());
      const p2 = escapeHTML(opponentLabel(r));
      const label = r.winner === 'p1' ? `${p1} WIN` : `${p2} WIN`;
      const cls = r.winner === 'p1' ? 'win' : 'loss';
      recentHTML += `
        <div class="recent-run">
          <span class="rr-mode">${escapeHTML(REASON_TEXT[r.reason] || '')}</span>
          <span class="rr-time">${p1} vs ${p2}</span>
          <span class="rr-outcome ${cls}">${label}</span>
          <span class="rr-date">${escapeHTML(r.date)}</span>
        </div>`;
    });
  }

  document.getElementById('records-content').innerHTML = `
    <div class="records-section">
      <div class="records-section-title">Best · ベスト</div>
      <div class="records-best-row"><span class="records-best-label">FASTEST WIN</span>${fastest}</div>
      <div class="records-best-row"><span class="records-best-label">RIGHT IN A ROW</span>${streak}</div>
    </div>
    <div class="records-section">
      <div class="records-section-title">Win / Loss · かち・まけ</div>
      <div class="records-stat-row">
        <div class="records-stat-cell"><div class="records-stat-num" style="color:var(--yes)">${rec.p1Wins || 0}</div><div class="records-stat-label">${p1NameHTML} WINS</div></div>
        <div class="records-stat-cell"><div class="records-stat-num" style="color:var(--accent2)">${rec.p2Wins || 0}</div><div class="records-stat-label">LOSSES</div></div>
        <div class="records-stat-cell"><div class="records-stat-num" style="color:var(--orange)">${rec.stings || 0}</div><div class="records-stat-label">STUNG</div></div>
        <div class="records-stat-cell"><div class="records-stat-num">${winRate}</div><div class="records-stat-label">WIN RATE</div></div>
      </div>
    </div>
    <div class="records-section">
      <div class="records-section-title">Recent Duels · さいきん</div>
      ${recentHTML}
    </div>`;
}

// ─── INPUT: a tap counts when the finger lands ───
function onPress(el, fn) {
  if (!el) return;
  if (window.PointerEvent) {
    el.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && e.button !== 0) return; e.preventDefault(); fn(e); });
  } else {
    el.addEventListener('touchstart', (e) => { e.preventDefault(); fn(e); }, { passive: false });
    el.addEventListener('mousedown', fn);
  }
  // Keyboard and assistive tech: Enter / Space (and screen-reader activation)
  // arrive as a click with no touch before it. A click that follows a touch is
  // that same tap finishing, so it is ignored (the touch already counted). A
  // touch that slides off sends no click, so the pairing is dropped on cancel
  // and after 10 s.
  const down = () => { el._touchAt = Date.now(); };
  el.addEventListener('pointerdown', down, true);
  el.addEventListener('touchstart', down, { capture: true, passive: true });
  el.addEventListener('mousedown', down, true);
  el.addEventListener('pointercancel', () => { el._touchAt = 0; }, true);
  el.addEventListener('click', (e) => {
    if (el._touchAt && Date.now() - el._touchAt < 10000) { el._touchAt = 0; return; }
    fn(e);
  });
}

document.addEventListener('DOMContentLoaded', () => {
  const $ = (id) => document.getElementById(id);
  $('tug-exit-btn').style.display = 'block';
  onPress($('tug-exit-btn'), exitToGameRoom);
  onPress($('menu-cpu'), () => goToSetup(true));
  onPress($('menu-2p'), () => goToSetup(false));
  onPress($('menu-records'), openRecords);
  onPress($('menu-howto'), () => showScreen('howto'));
  onPress($('howto-ok'), () => showScreen('title'));
  onPress($('setup-start'), startDuel);
  onPress($('setup-back'), () => showScreen('title'));
  onPress($('records-close-btn'), closeRecords);
  onPress($('res-rematch'), startDuel);
  onPress($('res-menu'), () => showScreen('title'));
  document.querySelectorAll('.sel-btn').forEach(b => onPress(b, () => selectOpt(b.dataset.group, b.dataset.val)));
  buildDuelScreen();
  enterSetup();
  renderHostPill();
  // Entrance: cover instantly, then open on the menu. (Added from script, not
  // markup, so a script failure can never leave the screen covered.)
  const iris = $('iris');
  if (iris && !reducedMotion()) {
    iris.style.transition = 'none';
    iris.classList.add('close');
    void iris.offsetWidth;
    iris.style.transition = '';
    setTimeout(openIris, 120);
  }
});
