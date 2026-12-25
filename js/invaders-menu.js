/* Booha Invaders: the small parts of the start screen (sound button, How to
   Play). Play, Continue, Save and Exit are wired in invaders-engine.js, which
   also decides whether Continue or Play is the big button. Loads last, because
   it shares the engine's names (muted, toggleMute, playSfx). */

(() => {
  const el = id => document.getElementById(id);
  const sound = el("startSoundBtn"), card = el("howCard"), open = el("howToBtn"), close = el("howCloseBtn");
  if (!sound || !card || !open || !close) return;

  const showSound = () => { sound.classList.toggle("is-off", muted); sound.setAttribute("aria-pressed", String(!muted)); };
  sound.addEventListener("click", () => { toggleMute(); showSound(); playSfx("uiConfirm"); });
  showSound();

  const showCard = on => {
    if (card.hidden === !on) return;
    card.hidden = !on;
    playSfx(on ? "uiConfirm" : "uiClick");
    (on ? close : open).focus({ preventScroll: true });
  };
  open.addEventListener("click", () => showCard(true));
  close.addEventListener("click", () => showCard(false));
  addEventListener("keydown", e => { if (e.key === "Escape") showCard(false); });
  // Tab stays on the card while it is open.
  card.addEventListener("keydown", e => { if (e.key === "Tab") { e.preventDefault(); close.focus(); } });
})();
