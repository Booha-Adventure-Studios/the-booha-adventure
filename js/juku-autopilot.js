
// js/juku-autopilot.js
// English Juku — rehearsal autopilot. Load AFTER juku-tests.js.
//
// Plays a teacher rehearsal like a kind of student, so the waits, the
// ghosts, the results and the report can be checked in minutes. Acts only
// while J.isRehearsal() and the run's autopilot profile is not 'off'; it
// never runs in a class run or a practice run.
//
// It reads the correct answer that juku-tests.js keeps on the task element
// during rehearsals (taskEl.__jkHint) and taps the real buttons, so every
// answer goes through the normal commit path and timing signals.
// Delays shrink with the rehearsal speed; use 1× for realistic speed lines.

(function () {
  'use strict';

  const J = window.JUKU;

  const PROFILES = {
    off: null,
    right:  { jp: 'はやい・せいかい',  en: 'Fast & right',   acc: 0.95, delay: 1500, wobble: 0 },
    unsure: { jp: 'ゆっくり・まよう', en: 'Slow & unsure',  acc: 0.65, delay: 8000, wobble: 0.7 },
    guess:  { jp: 'あてずっぽう',     en: 'Guessing',       acc: 0.25, delay: 900,  wobble: 0.1 },
    quit:   { jp: 'とちゅうで やめる', en: 'Gives up',       acc: 0.5,  delay: 2500, wobble: 0.2, stopAfter: 2 }
  };

  let busy = false;
  let handled = null;          // the hint object already answered
  let sectionCount = { id: null, n: 0 };
  let predictDone = null;

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const rand = n => Math.floor(Math.random() * n);
  const click = el => { if (el && !el.disabled) el.click(); };

  function speed() {
    const run = J.practiceRun;
    return Math.max(1, (run && run.speed) || 1);
  }
  const wait = ms => sleep(Math.max(120, ms / speed()));

  function profile() {
    const run = J.practiceRun;
    return run && run.rehearsal ? PROFILES[run.autopilot] || null : null;
  }

  function wrongOrder(order) {
    if (order.length < 2) return order.slice();
    const out = order.slice();
    const i = rand(out.length - 1);
    [out[i], out[i + 1]] = [out[i + 1], out[i]];
    return out;
  }

  function wrongText(target) {
    const t = String(target);
    if (t.includes(' ')) return t.split(' ').slice(0, -1).join(' ');
    return t.length > 1 ? t.slice(0, -1) + (t.slice(-1) === 'e' ? 'a' : 'e') : 'x';
  }

  async function answerChoice(task, hint, P, right) {
    const choices = [...task.querySelectorAll('.juku-choice')];
    if (!choices.length) return;
    const pickWrong = () => {
      const wrong = choices.map((_, k) => k).filter(k => k !== hint.correct);
      return wrong.length ? wrong[rand(wrong.length)] : 0;
    };
    if (Math.random() < P.wobble) { click(choices[pickWrong()]); await wait(P.delay / 3); }
    click(choices[right ? hint.correct : pickWrong()]);
    await wait(300);
    click(task.querySelector('#jt-lock'));
  }

  async function answerBuild(task, hint, P, right) {
    const chip = k => task.querySelector(`#jt-bank .juku-chip[data-k="${k}"]`);
    if (Math.random() < P.wobble && hint.order.length > 1) {
      click(chip(hint.order[1]));            // a wrong first tile…
      await wait(400);
      click(task.querySelector('#jt-answer .juku-chip'));   // …taken back
      await wait(400);
    }
    for (const k of (right ? hint.order : wrongOrder(hint.order))) {
      click(chip(k));
      await wait(180);
    }
    await wait(250);
    click(task.querySelector('#jt-lock'));
  }

  async function answerText(task, hint, P, right) {
    const input = task.querySelector('#jt-open');
    if (!input) return;
    const set = v => { input.value = v; input.dispatchEvent(new Event('input', { bubbles: true })); };
    if (Math.random() < P.wobble) { set(wrongText(hint.target)); await wait(P.delay / 3); }
    set(right ? hint.target : wrongText(hint.target));
    await wait(300);
    click(task.querySelector('#jt-lock'));
  }

  async function answerPredict(P) {
    const pick = (q, v) => click(document.querySelector(`.juku-opt[data-q="${q}"][data-v="${v}"]`));
    const guess = { right: '90+', unsure: '60-69', guess: '80-89', quit: '<60' };
    const key = Object.keys(PROFILES).find(k => PROFILES[k] === P);
    await wait(P.delay / 2);
    pick('expect', guess[key] || '70-79');
    await wait(400);
    pick('worst', ['dictation', 'order', 'vocab', 'mixed'][rand(4)]);
  }

  async function step() {
    const P = profile();
    if (!P || busy) return;
    const phase = J.practiceRun && J.practiceRun.phases &&
      document.body.dataset.jukuPhase;
    if (phase === 'predict') {
      if (predictDone !== J.practiceRun.id) {
        busy = true;
        try { await answerPredict(P); } finally { busy = false; }
        predictDone = J.practiceRun.id;
      }
      return;
    }
    const task = document.getElementById('juku-task');
    const hint = task && task.__jkHint;
    const lock = task && task.querySelector('#jt-lock');
    if (!hint || hint === handled || !lock || lock.disabled) return;

    if (sectionCount.id !== phase) sectionCount = { id: phase, n: 0 };
    if (P.stopAfter && sectionCount.n >= P.stopAfter) return;   // gave up here

    busy = true;
    handled = hint;
    try {
      await wait(P.delay * (0.6 + Math.random() * 0.8));
      if (task.__jkHint !== hint) return;       // the clock moved on
      const right = Math.random() < P.acc;
      if (hint.type === 'choice') await answerChoice(task, hint, P, right);
      else if (hint.type === 'build') await answerBuild(task, hint, P, right);
      else if (hint.type === 'text') await answerText(task, hint, P, right);
      sectionCount.n++;
    } catch (e) {
      console.warn('[juku autopilot] step skipped:', e);
    } finally {
      busy = false;
    }
  }

  setInterval(step, 250);

  window.JUKU_AUTOPILOT = {
    profiles: Object.keys(PROFILES).map(id => ({
      id, jp: id === 'off' ? 'オフ' : PROFILES[id].jp, en: id === 'off' ? 'Off' : PROFILES[id].en
    }))
  };
})();
