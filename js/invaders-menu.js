/* Booha Invaders: the screens over the game. Start, Pause, "are you sure?" and
   How to Play. The markup is in booha_invaders.html, the look in
   theme/arcade-menu.css (shared with the other arcade games) and
   theme/invaders.css. Game Over is drawn on the canvas (js/invaders-hud.js).
   Loads last, because it shares the engine's names (paused, muted, playSfx). */

(() => {
  const GAME = "booha_invaders", { title, label, stats } = ArcadeMenu;
  const el = id => document.getElementById(id), words = (id, text) => title(el(id).querySelector(".arc-title"), text, GAME);
  const START = "startOverlay", PAUSE = "pauseScreen", ASK = "askScreen", HOW = "howCard";
  const isOpen = id => !el(id).hidden;
  const open = () => [HOW, ASK, PAUSE, START].find(isOpen);      // the one on top
  let savedWave = 0, answer = null, back = null;

  // Ask and How to Play lie over Start or Pause, and give the focus back.
  function cover(id, focusId) { back = document.activeElement; el(id).hidden = false; el(focusId).focus({ preventScroll: true }); }
  function uncover() {
    const top = open();
    if (top !== HOW && top !== ASK) return false;
    el(top).hidden = true;
    back?.focus({ preventScroll: true });
    return true;
  }

  // ── Start ──
  words(START, "BOOHA INVADERS");
  menu.saveChanged = ({ wave, best, bestWave }) => {
    savedWave = wave;
    if (wave) label(el("startBtn"), "CONTINUE", `つづきから ・ ウェーブ ${wave}`); else label(el("startBtn"), "PLAY", "スタート");
    el("newGameBtn").hidden = !wave;
    stats(el("startStats"), [[best.toLocaleString(), "BEST", "ベスト", "gold"], [String(bestWave), "WAVE", "ウェーブ", "mint"]]);
  };

  // ── Pause ──
  menu.pauseChanged = () => {
    el(PAUSE).hidden = !paused;
    if (!paused) return;
    words(PAUSE, "PAUSE");
    stats(el("pauseStats"), [[score.toLocaleString(), "SCORE", "スコア", "gold"], [String(WS.wave), "WAVE", "ウェーブ", "mint"], [String(totalKills), "BUGS", "たおした むし", "pink"]]);
    el("resumeBtn").focus({ preventScroll: true });
  };
  function resume() {
    if (!invadersCanPlayHere() || !invadersAccessOpen()) return;
    setPaused(false);
  }
  function restart() { startInvadersRun(false); }
  function leave() { started = false; resetGame(); exitInvaders(); }   // resetGame keeps a new best score

  // ── Are you sure? ──
  const KEEP = ["KEEP PLAYING", "つづける"];
  function ask(q, yes) {
    words(ASK, q.title);
    el(ASK).querySelector(".arc-jp").textContent = q.jp;
    label(el(ASK).querySelector(".arc-note"), ...q.note);
    label(el("askYesBtn"), ...q.yes); label(el("askNoBtn"), ...(q.no || KEEP));
    el("askYesBtn").className = `arc-btn arc-btn--${q.color}`;
    answer = yes;
    cover(ASK, "askNoBtn");
  }
  const toWaveOne = { title: "START OVER?", jp: "さいしょから？", note: ["You go back to wave 1", "ウェーブ 1に もどるよ"], color: "gold" };
  const askRestart = () => ask({ ...toWaveOne, yes: ["RESTART", "はじめから"] }, restart);
  const askNewGame = () => ask({ ...toWaveOne, yes: ["NEW GAME", "さいしょから"], no: ["BACK", "もどる"] }, () => startInvadersRun(false));
  function askExit() {
    const note = savedWave ? [`Wave ${savedWave} is saved`, `ウェーブ ${savedWave}から つづきが できるよ`] : ["This score won't be saved", "この スコアは のこらないよ"];
    ask({ title: "BYE BYE?", jp: "やめる？", note, yes: ["EXIT", "やめる"], color: "red" }, leave);
  }

  function how() { words(HOW, "HOW TO PLAY"); cover(HOW, "howCloseBtn"); }
  const showSound = () => ArcadeMenu.sound(el("startSoundBtn"), el("pauseSoundBtn"), !muted);
  function sound() { toggleMute(); showSound(); }

  const press = (id, sfx, fn) => el(id).addEventListener("click", () => {
    if (!menu.ready && open() === START && id !== "startExitBtn") return;      // the pictures are still loading
    fn(); playSfx(sfx);
  });
  press("startBtn", "uiConfirm", () => startInvadersRun(savedWave > 0));
  press("newGameBtn", "uiClick", askNewGame);
  press("startExitBtn", "uiClick", exitInvaders);
  press("startSoundBtn", "uiConfirm", sound);
  press("howToBtn", "uiClick", how);
  press("resumeBtn", "uiConfirm", resume);
  press("restartBtn", "uiClick", () => { if (score > 0 || WS.wave > 1) askRestart(); else restart(); });
  press("pauseSoundBtn", "uiConfirm", sound);
  press("pauseHelpBtn", "uiClick", how);
  press("pauseExitBtn", "uiClick", askExit);
  press("askNoBtn", "uiConfirm", uncover);
  press("askYesBtn", "uiClick", () => { uncover(); answer(); });
  press("howCloseBtn", "uiConfirm", uncover);

  addEventListener("keydown", e => {
    if (!invadersCanPlayHere() || e.repeat || (e.key !== "Escape" && e.key.toLowerCase() !== "p") || uncover()) return;
    if (paused) resume(); else if (canPause()) setPaused(true);
  });
  ArcadeMenu.keepFocus(() => open() && el(open()));
  readMutePreference();
  showSound();
})();
