/* ══════════════════════════════════════════════════════════════
   liar-machine.js  —  The Liar Machine (Mister Happy's House)
   Screens, input and records. The rules live in js/liar-rules.js.

   Flow: the device holder plays first, one PASS IT! screen, then the
   classmate races the holder's ghost; results. 1-player: race the
   Machine's ghost live.
   ══════════════════════════════════════════════════════════════ */

// ─── RECORDS (booha_liar_machine; the Happy House trophy reads this) ───
const STORE_KEY = 'booha_liar_machine';

function loadRecords() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) {}
  return {
    totalDuels: 0, p1Wins: 0, p2Wins: 0, draws: 0,
    best: { vocab: null, sentences: null, questions: null },
    recentRuns: [],   // last 20 duels
  };
}
function saveRecords(data) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(data)); } catch (e) {}
}

function recordDuel(mode, p1, p2, vsCpu, winner) {
  const rec = loadRecords();
  rec.rules = 2;   // Dec 2026: 12 hits / 3 hearts; times are real run times
  rec.totalDuels++;
  if (winner === 'p1') rec.p1Wins++;
  else if (winner === 'p2') rec.p2Wins++;
  else rec.draws++;

  // Best wreck time per mode, humans only.
  const humans = vsCpu ? [p1] : [p1, p2];
  rec.best = rec.best || {};
  humans.forEach(run => {
    if (!run.wrecked) return;
    const cur = rec.best[mode];
    if (!cur || run.timeMs < cur.timeMs) {
      rec.best[mode] = {
        name: run.name, timeMs: run.timeMs, accuracy: LiarRules.accuracy(run),
        dupeScore: run.timeMs, date: today(), weekKey: STATE.weekKey,
      };
    }
  });

  const brief = (run, name) => ({
    name, timeMs: run.timeMs, accuracy: LiarRules.accuracy(run),
    survived: run.wrecked, hits: run.hits, hearts: run.hearts,
  });
  rec.recentRuns = rec.recentRuns || [];
  // Records are the menu side: the classmate is CLASSMATE here, never the villain.
  rec.recentRuns.unshift({
    mode, winner, vsCpu: !!vsCpu,
    p1: brief(p1, p1.name), p2: brief(p2, vsCpu ? CPU_NAME : CLASSMATE_LABEL), date: today(),
  });
  if (rec.recentRuns.length > 20) rec.recentRuns.length = 20;
  saveRecords(rec);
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
const CPU_NAME = 'THE MACHINE';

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
const CARD_GAP_MS = 260;      // after a right call, before the next card
const MISTAKE_GAP_MS = 800;   // after a mistake (the Machine gloats)
const END_BEAT_MS = 1400;     // "WRECKED!" / "OUT OF HEARTS!" before moving on

const STATE = {
  curr: studentCurriculum(),
  mode: 'vocab',
  weekKey: '',
  seed: 0,
  deck: [],
  vsCpu: false,
  difficulty: 'alert',
  p1Name: getP1Name(),
  p2Name: VILLAIN_LABEL,
  current: 1,             // 1 = device holder (plays first), 2 = classmate
  run: null,              // the run being played
  runs: { p1: null, p2: null },
  ghost: null,            // { name, events, timeMs, wrecked } the current player races
  cardIndex: 0,
  startTime: 0,
  locked: true,           // answer buttons ignore taps while locked
  timerHandle: null,
  loading: false,         // a START / REMATCH load is in flight
};

function nowMs() { return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now(); }
function elapsed() { return Math.max(0, nowMs() - STATE.startTime); }

// ─── NAVIGATION ───
// Screens change behind a stained-glass iris (as in Mister Happy's Snap):
// it closes over the old screen, the screen swaps, then it opens on the new
// one. Skipped when the device asks for reduced motion.
const IRIS_CLOSE_MS = 230, IRIS_OPEN_MS = 280;
function reducedMotion() {
  try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (_) { return false; }
}
function swapScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById('screen-' + id).classList.add('active');
  document.getElementById('liar-exit-btn').style.display = id === 'title' ? 'block' : 'none';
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
  const iris = document.getElementById('iris');
  if (!iris || reducedMotion()) { swapScreen(id); return; }
  iris.classList.remove('open');
  iris.classList.add('close');
  sfx('whoosh');
  setTimeout(() => { swapScreen(id); openIris(); }, IRIS_CLOSE_MS);
}

// The menu's HOST pill: who holds the device, their curriculum, best wreck.
const CURR_LABELS = { pb: 'PRE-BOO', br: 'BOO-RICULUM', bc: 'BOO-CONTINUUM' };
function renderHostPill() {
  const name = document.getElementById('host-name');
  const curr = document.getElementById('host-curr');
  if (name) name.textContent = getP1Name();
  if (!curr) return;
  const best = (loadRecords().best || {})[STATE.mode];
  curr.textContent = `${CURR_LABELS[STATE.curr] || ''} · ${String(STATE.mode).toUpperCase()}` +
    (best && best.timeMs ? ` · best ${(best.timeMs / 1000).toFixed(1)}s` : '');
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

function selectOpt(group, val, el) {
  STATE[group] = val;
  const groupEl = document.getElementById(group + '-group');
  if (groupEl) groupEl.querySelectorAll('.sel-btn').forEach(b => b.classList.remove('active'));
  el.classList.add('active');
}

function goToSetup(vsCpu) {
  STATE.vsCpu = vsCpu;
  enterSetup();
  showScreen('setup');
}

function enterSetup() {
  const diffBlock = document.getElementById('difficulty-setup-block');
  if (diffBlock) diffBlock.style.display = STATE.vsCpu ? '' : 'none';
  ['curr', 'mode', 'difficulty'].forEach(group => {
    const g = document.getElementById(group + '-group');
    if (g) g.querySelectorAll('.sel-btn').forEach(b => b.classList.toggle('active', b.dataset.val === STATE[group]));
  });
  const title = document.getElementById('setup-title');
  if (title) title.innerHTML = STATE.vsCpu
    ? 'vs THE MACHINE<span class="jp">ひとりで たいせん</span>'
    : 'vs CLASSMATE<span class="jp">ともだちと たいせん</span>';
  const turn = document.getElementById('rule-turn-order');
  const turnJp = document.getElementById('rule-turn-order-jp');
  if (turn && turnJp) {
    if (STATE.vsCpu) { turn.textContent = "RACE THE MACHINE'S GHOST"; turnJp.textContent = 'マシンと きょうそう'; }
    else { turn.textContent = `${getP1Name()} GOES FIRST, THEN PASS IT`; turnJp.textContent = 'さきに プレイして、ともだちに わたす'; }
  }
}

function playAgain() { enterSetup(); showScreen('setup'); }

// ─── CONTENT ───
function getWeekKey() {
  if (window.CALENDAR && window.CALENDAR.getCurrentCurriculumWeek) {
    const cw = window.CALENDAR.getCurrentCurriculumWeek();
    return cw.weekId || deriveDateWeekKey();
  }
  return deriveDateWeekKey();
}
function deriveDateWeekKey() {
  const now = new Date();
  const d = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  return `${now.getFullYear()}_w${String(weekNo).padStart(2, '0')}`;
}
function getMonthFolder() {
  if (window.CALENDAR && window.CALENDAR.getCurrentCurriculumWeek) return window.CALENDAR.getCurrentCurriculumWeek().monthSlug;
  return ['january','february','march','april','may','june','july','august','september','october','november','december'][new Date().getMonth()];
}
// This curriculum week's cards: each month file holds 4 weeks of 15; a 5th
// calendar week repeats Week 4 (the same rule as the study games).
const CARDS_PER_WEEK = 15;
function weekCards(list) {
  let n = 1;
  try { if (window.CALENDAR && window.CALENDAR.getCurrentCurriculumWeek) n = Number(window.CALENDAR.getCurrentCurriculumWeek().weekNumber) || 1; } catch (_) {}
  const start = (Math.max(1, Math.min(4, n)) - 1) * CARDS_PER_WEEK;
  return list.slice(start, start + CARDS_PER_WEEK);
}
async function loadContent() {
  const path = `content/${STATE.curr}/${getMonthFolder()}/${STATE.mode}.json`;
  try {
    const res = await fetch(path);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    const list = Array.isArray(data) ? data : (data.cards || data.items || []);
    return weekCards(list).map(c => ({
      en: String(c.en || c.q || c.question || c.text || '').trim(),
      jp: String(c.jp || c.ja || c.translation || '').trim(),
      hira: String(c.hira || c.hiragana || c.kana || '').trim(),
    })).filter(c => c.en && c.jp);
  } catch (e) {
    console.warn('Failed to load content:', path, e);
    return null;
  }
}

// ─── DUEL ───
// One load at a time: a second START / REMATCH tap while the cards are
// loading is ignored, so a late load can't restart a turn already playing.
async function startDuel() {
  if (STATE.loading) return;
  STATE.loading = true;
  let cards;
  try { cards = await loadContent(); } finally { STATE.loading = false; }
  if (!cards || cards.length < 6) {
    alert(`Content not found for ${STATE.curr.toUpperCase()} / ${STATE.mode.toUpperCase()}.`);
    return;
  }
  STATE.weekKey = getWeekKey();
  STATE.seed = (Math.random() * 0xFFFFFFFF) >>> 0;   // fresh deck every duel
  STATE.deck = LiarRules.buildDeck(cards, STATE.seed);
  STATE.p1Name = getP1Name();
  STATE.runs = { p1: null, p2: null };

  if (STATE.vsCpu) {
    STATE.p2Name = CPU_NAME;
    STATE.runs.p2 = LiarRules.simulateCpuRun(STATE.deck, STATE.difficulty, CPU_NAME, STATE.seed);
    beginTurn(1, STATE.runs.p2);
  } else {
    STATE.p2Name = VILLAIN_LABEL;
    beginTurn(1, null);
  }
}

function beginTurn(player, ghostRun) {
  STATE.current = player;
  STATE.ghost = ghostRun;
  STATE.run = LiarRules.newRun(player === 1 ? STATE.p1Name : STATE.p2Name);
  STATE.cardIndex = 0;
  STATE.locked = true;

  const name = player === 1 ? STATE.p1Name : STATE.p2Name;
  const splashMini = document.getElementById('turn-mini');
  const splashMain = document.getElementById('turn-main');
  const splashJp = document.getElementById('turn-jp');
  splashMini.textContent = STATE.vsCpu ? 'RACE THE MACHINE' : (player === 1 ? 'FIRST UP' : `BEAT ${ghostRun ? fmtTime(ghostRun) : ''}`);
  splashMain.textContent = `${name}'S TURN`;
  splashJp.textContent = STATE.vsCpu ? 'マシンと きょうそう！' : (player === 1 ? 'さきに プレイ！' : 'あくやくの ばん！');

  renderTurnHud();
  renderHearts();
  renderHp();
  document.getElementById('disp-en').textContent = '';
  document.getElementById('disp-jp').textContent = '';
  document.getElementById('disp-hira').textContent = '';
  setFace('smug');
  document.getElementById('machine').classList.remove('hurt', 'kicked', 'nudged', 'cackle');
  document.getElementById('combo').classList.remove('show');
  showScreen('game');

  const splash = document.getElementById('turn-splash');
  splash.classList.remove('show'); void splash.offsetWidth; splash.classList.add('show');
  music('game');
  sfx('ready');
  setTimeout(() => {
    splash.classList.remove('show');
    STATE.startTime = nowMs();
    startTimer();
    showCard();
  }, 1150);
}

function fmtTime(run) { return (run.timeMs / 1000).toFixed(1) + 's'; }

// ─── TIMER + GHOST ───
function startTimer() {
  stopTimer();
  STATE.timerHandle = setInterval(tick, 100);
  tick();
}
function stopTimer() {
  if (STATE.timerHandle) clearInterval(STATE.timerHandle);
  STATE.timerHandle = null;
}
function tick() {
  if (!STATE.run || STATE.run.done) return;
  const t = elapsed();
  document.getElementById('hud-timer').textContent = (t / 1000).toFixed(1) + 's';
  renderGhost(t);
}
function renderGhost(t) {
  const g = document.getElementById('ghost');
  if (!STATE.ghost) { g.style.display = 'none'; return; }
  g.style.display = '';
  g.classList.toggle('cpu', STATE.vsCpu);
  const hits = LiarRules.hitsAt(STATE.ghost.events, t);
  g.style.left = (hits / LiarRules.HITS_TO_WRECK * 100) + '%';
  const finished = t >= STATE.ghost.timeMs;
  g.classList.toggle('done', finished);
  document.getElementById('ghost-name').textContent = finished
    ? `${STATE.ghost.name} ${STATE.ghost.wrecked ? fmtTime(STATE.ghost) : 'OUT'}`
    : STATE.ghost.name;
}

// ─── CARDS ───
function showCard() {
  const pair = STATE.deck[STATE.cardIndex];
  if (!pair) { endRun(); return; }   // deck can't run out before the run ends; safety only
  const ticket = document.getElementById('ticket');
  document.getElementById('disp-en').textContent = pair.en;
  document.getElementById('disp-jp').textContent = pair.jp;
  document.getElementById('disp-hira').textContent = pair.hira || '';
  ticket.classList.remove('print', 'stamp-lie', 'stamp-true'); void ticket.offsetWidth; ticket.classList.add('print');
  sfx('print');
  setFace('smug');
  STATE.locked = false;   // the card on screen is the card being judged
}

function onAnswer(saidLiar) {
  if (STATE.locked || !STATE.run || STATE.run.done) return;
  STATE.locked = true;    // one answer per card: no double taps, no answering the next card early
  const pair = STATE.deck[STATE.cardIndex];
  const hitsBefore = STATE.run.hits;
  const heartsBefore = STATE.run.hearts;
  const outcome = LiarRules.applyAnswer(STATE.run, pair, saidLiar, elapsed());
  renderHp(hitsBefore);
  renderHearts(heartsBefore);
  stampTicket(pair.isLiar);
  feedback(outcome);

  if (STATE.run.done) {
    stopTimer();
    document.getElementById('hud-timer').textContent = fmtTime(STATE.run);
    setTimeout(endRun, 450);
    return;
  }
  STATE.cardIndex++;
  setTimeout(showCard, outcome === 'caught' || outcome === 'confirmed' ? CARD_GAP_MS : MISTAKE_GAP_MS);
}

function feedback(outcome) {
  const combo = STATE.run.combo;
  if (outcome === 'caught') {
    setFace('hit'); kickMachine(false); flashOverlay('correct');
    sfx('boot');
    if (STATE.run.hits >= LiarRules.HITS_TO_WRECK - 4) setTimeout(() => sfx('steam'), 220);
    pop('LIE CAUGHT!', 'うそを みやぶった！', 'good');
  } else if (outcome === 'confirmed') {
    setFace('hit'); kickMachine(true); flashOverlay('correct');
    sfx('knock');
  } else if (outcome === 'fooled') {
    setFace('grin'); cackle(); flashOverlay('wrong'); shakeScreen();
    sfx('cackle'); setTimeout(() => sfx('heart'), 160);
    pop('FOOLED!', 'だまされた！', 'bad');
  } else if (outcome === 'falseAlarm') {
    setFace('grin'); cackle(); flashOverlay('wrong'); shakeScreen();
    sfx('huh'); setTimeout(() => sfx('heart'), 160);
    pop('IT WAS TRUE!', 'ほんとう だった！', 'bad');
  }
  // badly damaged: it smokes from here on
  document.getElementById('machine').classList.toggle('hurt', STATE.run.hits >= LiarRules.HITS_TO_WRECK - 4);
  const c = document.getElementById('combo');
  if (combo >= 3) {
    if (combo % 2 === 1) setTimeout(() => sfx('combo'), 200);
    c.textContent = `KICKED! x${combo} COMBO`;
    c.classList.remove('show'); void c.offsetWidth; c.classList.add('show');
  } else c.classList.remove('show');
}

function endRun() {
  const run = STATE.run;
  if (run.wrecked) { setFace('hit'); pop('WRECKED!', 'マシンを こわした！', 'good'); kickMachine(false); sfx('wrecked'); }
  else { setFace('grin'); pop('OUT OF HEARTS!', 'ハートが なくなった！', 'bad'); cackle(); sfx('gloat'); }
  if (STATE.current === 1) STATE.runs.p1 = run; else STATE.runs.p2 = run;

  setTimeout(() => {
    if (STATE.current === 1 && !STATE.vsCpu) showPass();
    else showResult();
  }, END_BEAT_MS);
}

// ─── THE ONE HAND-OFF ───
function showPass() {
  const p1 = STATE.runs.p1;
  const nameHTML = escapeHTML(p1.name);
  document.getElementById('pass-summary').innerHTML = p1.wrecked
    ? `<span class="who">${nameHTML} WRECKED IT!</span> <span class="time">${fmtTime(p1)}</span> ${heartsHTML(p1.hearts)}`
    : `<span class="who">${nameHTML} RAN OUT OF HEARTS</span> <span class="time">${p1.hits} / ${LiarRules.HITS_TO_WRECK} HITS</span>`;
  document.getElementById('pass-target-label').textContent = p1.wrecked
    ? 'TIME TO BEAT · この タイムに かて！'
    : 'HITS TO BEAT · これより おおく こわせ！';
  document.getElementById('pass-target').textContent = p1.wrecked ? fmtTime(p1) : `${p1.hits + 1}+`;
  document.getElementById('pass-target-sub').textContent = p1.wrecked
    ? `${p1.name}'s ghost races you on the Machine's health bar`
    : `Break more than ${p1.hits} segments`;
  showScreen('pass');
  // ignore leftover taps from the run for a moment
  const btn = document.getElementById('pass-ready');
  btn.disabled = true;
  setTimeout(() => { btn.disabled = false; }, 900);
}

function passReady() {
  if (document.getElementById('pass-ready').disabled) return;
  beginTurn(2, STATE.runs.p1);
}

// ─── RESULTS ───
function showResult() {
  const p1 = STATE.runs.p1;
  const p2 = STATE.runs.p2;
  const { winner } = LiarRules.decideWinner(p1, p2);
  recordDuel(STATE.mode, p1, p2, STATE.vsCpu, winner);

  const p1DisplayName = escapeHTML(p1.name);
  const p2DisplayName = escapeHTML(p2.name);
  const title = document.getElementById('result-title');
  const jp = document.getElementById('result-jp');
  title.className = 'lm-result-title ' + (winner === 'draw' ? 'draw' : 'win-' + winner);
  if (winner === 'p1') { title.textContent = `${p1.name} WINS!`; jp.textContent = `${p1.name} の かち！`; }
  else if (winner === 'p2') { title.textContent = `${p2.name} WINS!`; jp.textContent = STATE.vsCpu ? 'マシンの かち！' : 'あくやくの かち！'; }
  else { title.textContent = 'DEAD HEAT!'; jp.textContent = 'ひきわけ！'; }

  const card = (p, run, nameHTML, tag) => `
    <div class="lm-rcard p${p} ${winner === 'p' + p ? 'win' : winner === 'draw' ? '' : 'lose'}">
      <div class="lm-rcard-head"><span class="lm-tag">${tag}</span><span class="lm-rname">${nameHTML}</span></div>
      <div class="lm-rtime">${run.wrecked ? fmtTime(run) : run.hits + ' / ' + LiarRules.HITS_TO_WRECK}</div>
      <div class="lm-rnote">${run.wrecked ? 'WRECKED IT · こわした' : 'OUT OF HEARTS · ハート ゼロ'} · ${heartsHTML(run.hearts)}</div>
    </div>`;
  document.getElementById('result-cards').innerHTML =
    card(1, p1, p1DisplayName, '<ruby>持<rt>も</rt></ruby>ち<ruby>主<rt>ぬし</rt></ruby>') +
    card(2, p2, p2DisplayName, STATE.vsCpu ? 'CPU' : '<ruby>悪役<rt>あくやく</rt></ruby>');

  const pair = (a, b) => `<span class="p1c">${a}</span><span class="slash">/</span><span class="p2c">${b}</span>`;
  const stat = (label, val) => `<div class="lm-stat"><span class="lm-stat-label">${label}</span><span class="lm-stat-val">${val}</span></div>`;
  document.getElementById('result-stats').innerHTML =
    stat('LIES CAUGHT · みやぶった', pair(p1.caught, p2.caught)) +
    stat('FOOLED · だまされた', pair(p1.fooled + p1.falseAlarms, p2.fooled + p2.falseAlarms)) +
    stat('BEST COMBO · コンボ', pair('x' + p1.bestCombo, 'x' + p2.bestCombo));

  // The Machine: wrecked and moaning, or bouncing and gloating if nobody beat it.
  const machineWon = (STATE.vsCpu && winner === 'p2') || (!p1.wrecked && !p2.wrecked);
  const rm = document.getElementById('result-machine');
  rm.classList.toggle('wrecked', !machineWon);
  rm.classList.toggle('gloating', machineWon);
  document.getElementById('result-face').dataset.face = machineWon ? 'grin' : 'hit';
  document.getElementById('result-bubble').innerHTML = !machineWon
    ? 'NO FAIR!!<span>ずるい〜！</span>'
    : STATE.vsCpu ? 'HA HA HA! I WIN!<span>ぼくの かち！</span>' : 'NOBODY BEAT ME!<span>だれも かてない！</span>';

  // confetti in the winner's colour (mixed for a draw, lime if the Machine won)
  const winCol = machineWon ? ['#8cff5a', '#b6ff8a'] : winner === 'p1' ? ['#ffc93c', '#ffc93c', '#fff3c4'] : winner === 'p2' ? ['#ff4fa3', '#ff4fa3', '#ffd1e6'] : ['#ffc93c', '#ff4fa3'];
  const cols = winCol.concat(['#2ee6d6', '#a77bff', '#ff6a3d', '#8cff5a']);
  let bits = '';
  for (let i = 0; i < 48; i++) {
    const w = 8 + Math.round(Math.random() * 10);
    const dot = Math.random() > .55;
    bits += `<i class="${dot ? 'dot' : ''}" style="left:${(Math.random() * 100).toFixed(1)}%;width:${w}px;height:${dot ? w : Math.round(w * .45)}px;background:${cols[i % cols.length]};animation-duration:${(2.4 + Math.random() * 1.8).toFixed(2)}s;animation-delay:${(Math.random() * 1.2).toFixed(2)}s"></i>`;
  }
  document.getElementById('confetti').innerHTML = bits;

  showScreen('result');
  if (winner === 'draw') sfx('draw');
  else if (STATE.vsCpu && winner === 'p2') sfx('gloat');
  else sfx('fanfare');
  setTimeout(() => music('results'), 1600);
  const screen = document.getElementById('screen-result');
  screen.classList.add('input-wait');
  setTimeout(() => screen.classList.remove('input-wait'), 1200);
}

// ─── HUD ───
const HEART_SVG = (full) => `<svg class="lm-heart ${full ? 'full' : 'empty'}" viewBox="0 0 24 22" aria-hidden="true"><path d="M12 21s-9-5.6-9-12a5 5 0 0 1 9-3 5 5 0 0 1 9 3c0 6.4-9 12-9 12z"/></svg>`;
function heartsHTML(n) {
  let h = '';
  for (let i = 0; i < LiarRules.HEARTS; i++) h += HEART_SVG(i < n);
  return `<span class="lm-hearts-inline">${h}</span>`;
}
// heartsBefore / hitsBefore (optional) animate what just changed.
function renderHearts(heartsBefore) {
  const el = document.getElementById('hud-hearts');
  const n = STATE.run ? STATE.run.hearts : LiarRules.HEARTS;
  let h = '';
  for (let i = 0; i < LiarRules.HEARTS; i++) {
    const lost = heartsBefore != null && i === n && n < heartsBefore;
    h += HEART_SVG(i < n).replace('class="lm-heart ', `class="lm-heart ${lost ? 'lost ' : ''}`);
  }
  el.innerHTML = h;
  el.classList.toggle('danger', n === 1);
  el.setAttribute('aria-label', `${n} hearts left`);
}
function renderHp(hitsBefore) {
  const hits = STATE.run ? STATE.run.hits : 0;
  let html = '';
  for (let i = 0; i < LiarRules.HITS_TO_WRECK; i++) {
    let cls = i < hits ? 'broken' : '';
    if (hitsBefore != null && hits > hitsBefore && i === hits - 1) cls += ' just-broke';
    if (hitsBefore != null && hits < hitsBefore && i === hits) cls += ' repaired';
    html += `<i class="lm-seg ${cls}"></i>`;
  }
  document.getElementById('hp-segs').innerHTML = html;
  document.getElementById('hp-left').textContent = `のこり ${LiarRules.HITS_TO_WRECK - hits}`;
}
function stampTicket(isLiar) {
  const t = document.getElementById('ticket');
  t.classList.remove('stamp-lie', 'stamp-true');
  void t.offsetWidth;
  t.classList.add(isLiar ? 'stamp-lie' : 'stamp-true');
}
function renderTurnHud() {
  const el = document.getElementById('hud-player');
  const p = STATE.current;
  const name = p === 1 ? STATE.p1Name : STATE.p2Name;
  el.className = 'lm-turn p' + p;
  el.innerHTML = `<span class="lm-tag">${p === 1 ? '<ruby>持<rt>も</rt></ruby>ち<ruby>主<rt>ぬし</rt></ruby>' : '<ruby>悪役<rt>あくやく</rt></ruby>'}</span><span class="lm-turn-name">${escapeHTML(name)}'S TURN</span>`;
}
function setFace(face) { document.getElementById('machine-face').dataset.face = face; }

// ─── FX ───
function pop(main, jp, kind) {
  const el = document.getElementById('lm-pop');
  document.getElementById('pop-main').textContent = main;
  document.getElementById('pop-jp').textContent = jp;
  el.className = 'lm-pop';
  void el.offsetWidth;
  el.className = 'lm-pop show ' + kind;
}
// The kick: an invisible boot knocks the Machine sideways. Smoke puffs,
// its own fairy lights burst off as glowing orbs, and a few sparks fly.
// A true card confirmed is a smaller nudge with fewer bits.
const ORB_COLOURS = ['#ff4fa3', '#ffc93c', '#2ee6d6', '#a77bff', '#ff6a3d', '#8cff5a'];
function kickMachine(small) {
  const m = document.getElementById('machine');
  m.classList.remove('kicked', 'nudged', 'cackle'); void m.offsetWidth;
  m.classList.add(small ? 'nudged' : 'kicked');
  spawnKickFx(small ? { puffs: 2, orbs: 4, sparks: 3 } : { puffs: 5, orbs: 9, sparks: 6 });
}
function cackle() {
  const m = document.getElementById('machine');
  m.classList.remove('kicked', 'nudged', 'cackle'); void m.offsetWidth;
  m.classList.add('cackle');
}
function spawnKickFx(n) {
  const fx = document.getElementById('fx');
  if (!fx) return;
  try { if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return; } catch (_) {}
  const rnd = (a, b) => a + Math.random() * (b - a);
  let html = '';
  for (let i = 0; i < n.puffs; i++) {
    html += `<i class="puff" style="--x:${rnd(10, 70).toFixed(0)}%;--y:${rnd(55, 90).toFixed(0)}%;--s:${rnd(50, 110).toFixed(0)}px;--dx:${rnd(-90, 60).toFixed(0)}px;--dy:${rnd(-80, -20).toFixed(0)}px"></i>`;
  }
  for (let i = 0; i < n.orbs; i++) {
    const c = ORB_COLOURS[i % ORB_COLOURS.length];
    html += `<i class="orb" style="--c:${c};--x:${rnd(20, 80).toFixed(0)}%;--y:${rnd(15, 75).toFixed(0)}%;--s:${rnd(8, 18).toFixed(0)}px;--dx:${rnd(-170, 170).toFixed(0)}px;--dy:${rnd(-160, 60).toFixed(0)}px"></i>`;
  }
  for (let i = 0; i < n.sparks; i++) {
    html += `<i class="spark" style="--x:${rnd(35, 70).toFixed(0)}%;--y:${rnd(25, 55).toFixed(0)}%;--s:${rnd(18, 44).toFixed(0)}px;--r:${rnd(-160, 20).toFixed(0)}deg"></i>`;
  }
  fx.innerHTML = html;   // replaces the previous burst, so bits never pile up
  clearTimeout(spawnKickFx._t);
  spawnKickFx._t = setTimeout(() => { fx.innerHTML = ''; }, 1000);
}
function flashOverlay(type) {
  const el = document.getElementById('flash-overlay');
  el.className = '';
  void el.offsetWidth;
  el.className = 'flash-' + type;
}
function shakeScreen() {
  const el = document.getElementById('game-content');
  el.classList.remove('shaking');
  void el.offsetWidth;
  el.classList.add('shaking');
  setTimeout(() => el.classList.remove('shaking'), 600);
}
// Sounds: js/liar-sfx.js (loud, funny, made in code). Never throws.
function sfx(name) { try { if (window.LiarSFX) window.LiarSFX.play(name); } catch (_) {} }
function music(level) { try { if (window.LiarSFX) window.LiarSFX.music(level); } catch (_) {} }

// Button sounds on the menu side, and the menu music starts on the first
// tap (iPad only allows audio from a tap). The answer buttons have their
// own sounds.
document.addEventListener('pointerdown', (e) => {
  const t = e.target && e.target.closest ? e.target : null;
  if (!t || t.closest('.lm-ans')) return;
  if (t.closest('.sel-btn')) sfx('select');
  else if (t.closest('.candy, .big-btn, #liar-exit-btn')) sfx('tap');
  const active = document.querySelector('.screen.active');
  const id = active ? active.id : '';
  if (id === 'screen-result') music('results');
  else if (id !== 'screen-game' && id !== 'screen-pass') music('menu');
}, true);

// ─── RECORDS MODAL ───
function openRecords() {
  renderRecords();
  document.getElementById('records-modal').classList.add('open');
  document.getElementById('records-sub').textContent = `${getP1Name()}'S RECORDS`;
}
function closeRecords() { document.getElementById('records-modal').classList.remove('open'); }

function opponentLabel(r) {
  return r.vsCpu === true ? CPU_NAME : r.vsCpu === false ? CLASSMATE_LABEL : 'P2';
}

// A wrecked run shows its time; a run that ran out of hearts shows its hits.
function runScoreText(p) {
  if (!p) return '-';
  if (p.survived === false && typeof p.hits === 'number') return `${p.hits} / ${LiarRules.HITS_TO_WRECK} hits`;
  return `${((p.timeMs || 0) / 1000).toFixed(1)}s`;
}

function renderRecords() {
  const rec = loadRecords();
  const p1Name = getP1Name();
  const p1NameHTML = escapeHTML(p1Name);
  const total = rec.totalDuels || 0;
  const winRate = total === 0 ? '-' : Math.round((rec.p1Wins || 0) / total * 100) + '%';
  const best = rec.best || {};
  const fmtBest = (b) => b
    ? `<span class="records-best-val">${(b.timeMs / 1000).toFixed(1)}s</span>`
    : '<span class="records-best-val none">NO RUNS YET</span>';

  let recentHTML = '';
  if (!rec.recentRuns || !rec.recentRuns.length) {
    recentHTML = '<div style="color:var(--dim);font-size:11px;padding:8px 0;">No duels yet.</div>';
  } else {
    rec.recentRuns.forEach(r => {
      const p1RunName = (r.p1 && r.p1.name) || p1Name;
      const p2RunName = opponentLabel(r);
      const p1RunNameHTML = escapeHTML(p1RunName);
      const p2RunNameHTML = escapeHTML(p2RunName);
      const label = r.winner === 'p1' ? `${p1RunNameHTML} WIN` : r.winner === 'p2' ? `${p2RunNameHTML} WIN` : 'DRAW';
      const cls = r.winner === 'p1' ? 'win' : r.winner === 'p2' ? 'loss' : '';
      recentHTML += `
        <div class="recent-run">
          <span class="rr-mode">${escapeHTML(String(r.mode || '').toUpperCase())}</span>
          <span class="rr-time">${p1RunNameHTML}: ${runScoreText(r.p1)} vs ${p2RunNameHTML}</span>
          <span class="rr-outcome ${cls}">${label}</span>
          <span class="rr-date">${escapeHTML(r.date)}</span>
        </div>`;
    });
  }

  document.getElementById('records-content').innerHTML = `
    <div class="records-section">
      <div class="records-section-title">Fastest Wreck · はやい</div>
      <div class="records-best-row"><span class="records-best-label">VOCAB</span>${fmtBest(best.vocab)}</div>
      <div class="records-best-row"><span class="records-best-label">SENTENCES</span>${fmtBest(best.sentences)}</div>
      <div class="records-best-row"><span class="records-best-label">QUESTIONS</span>${fmtBest(best.questions)}</div>
    </div>
    <div class="records-section">
      <div class="records-section-title">Win / Loss · かち・まけ</div>
      <div class="records-stat-row">
        <div class="records-stat-cell"><div class="records-stat-num" style="color:var(--yes)">${rec.p1Wins || 0}</div><div class="records-stat-label">${p1NameHTML} WINS</div></div>
        <div class="records-stat-cell"><div class="records-stat-num" style="color:var(--accent2)">${rec.p2Wins || 0}</div><div class="records-stat-label">LOSSES</div></div>
        <div class="records-stat-cell"><div class="records-stat-num" style="color:var(--dim)">${rec.draws || 0}</div><div class="records-stat-label">DRAWS</div></div>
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
  // that same tap finishing, however long the finger was held, so it is
  // ignored (the touch already counted). A touch that slides off sends no
  // click, so the pairing is dropped on cancel and after 10 s.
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
  document.getElementById('liar-exit-btn').style.display = 'block';
  onPress(document.getElementById('btn-true'), () => onAnswer(false));
  onPress(document.getElementById('btn-liar'), () => onAnswer(true));
  onPress(document.getElementById('pass-ready'), passReady);
  enterSetup();
  renderHostPill();
  // Entrance: cover instantly, then open on the menu. (Added from script, not
  // markup, so a script failure can never leave the screen covered.)
  const iris = document.getElementById('iris');
  if (iris && !reducedMotion()) {
    iris.style.transition = 'none';
    iris.classList.add('close');
    void iris.offsetWidth;
    iris.style.transition = '';
    setTimeout(openIris, 120);
  }
});
