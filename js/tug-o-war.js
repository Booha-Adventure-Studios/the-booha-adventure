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
async function loadContent() {
  const path = `content/${STATE.curr}/${getMonthFolder()}/vocab.json`;
  try {
    const res = await fetch(path);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    const list = Array.isArray(data) ? data : (data.cards || data.items || []);
    return list.map(c => ({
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
async function startDuel() {
  if (STATE.loading) return;
  STATE.loading = true;
  let cards;
  try { cards = await loadContent(); } finally { STATE.loading = false; }
  if (!cards || cards.length < TugRules.CHOICES) {
    toast("NO CARDS THIS WEEK", 'こんしゅうの カードが ないよ');
    return;
  }
  STATE.cards = cards;
  STATE.seed = (Math.random() * 0xFFFFFFFF) >>> 0;   // fresh deck every duel
  const deck = TugRules.buildDeck(cards, STATE.seed);
  if (!deck.length) { toast("NO CARDS THIS WEEK", 'こんしゅうの カードが ないよ'); return; }
  STATE.match = TugRules.newMatch({
    mode: STATE.vsCpu ? 'cpu' : '2p', deck,
    p1Name: getP1Name(), p2Name: STATE.vsCpu ? CPU_NAME : VILLAIN_LABEL,
  });
  beginMatch();
}
// The duel screen arrives in the next pass; until then START says so.
function beginMatch() {
  toast('BEATRIX IS WARMING UP!', 'もうすぐ あそべるよ');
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

// Sounds: js/tug-sfx.js (made in code) joins in a later pass. Never throws.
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
  document.querySelectorAll('.sel-btn').forEach(b => onPress(b, () => selectOpt(b.dataset.group, b.dataset.val)));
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
