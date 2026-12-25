/* ============================================================
   Memory clues in Karasuki
   js/karasuki-clue.js  (karasuki.html)

   Opening a memory box brings the Drifter who lost it, faint as a memory, to
   say the clue in their own voice. It is the conversation scene
   (js/utsuroba-conversation.js) with one line and the memory look, so the
   same rules hold: the clue is heard to its end once a week before it can be
   taken, replay rests, and mashing ends the quest.

   Boxes, the trail and the music stay in js/karasuki.js.
   Test: tests/karasuki-clue.test.cjs.
   ============================================================ */
(function (root) {
  'use strict';

  const READ_MS = 72;          // per letter when there is no voice: time to read

  const furi = (text, readings) => (root.UtsuFurigana && root.UtsuFurigana.sentence
    ? root.UtsuFurigana.sentence(text, readings || {}) : text);

  /* d: { loadSave(), writeSave(data), weekly(data) (weekly.worlds.utsuroba),
          duck(low), onTake(orb), onClosed(), onQuestEnded(), boohaSrc(), calm } */
  function createClue(d) {
    const Voice = root.UtsurobaVoice;
    const Conversation = root.UtsurobaConversation;
    const Rules = root.BoohaTalkHouseRules;
    const LINES = root.UTSUROBA_VOICE_LINES;
    const sfx = root.BoohaSFX;
    const ui = name => { if (root.UtsuSfx) root.UtsuSfx[name](); };
    let current = null;        // the open box

    const el = document.createElement('div');
    el.id = 'karasuki-clue';
    el.className = 'us-scene';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', 'Memory clue');
    el.setAttribute('aria-hidden', 'true');
    document.body.appendChild(el);
    el.addEventListener('keydown', event => {
      if (event.key === 'Escape' && current) { event.preventDefault(); close(); }
    });

    const voice = Voice.createVoice({ sfx, lines: LINES, rules: Rules });
    const record = (data, id) => {
      const world = d.weekly(data);
      if (!world.drifters || typeof world.drifters !== 'object') world.drifters = {};
      return world.drifters[id] || (world.drifters[id] = {});
    };
    const scene = Conversation.createScene({
      el,
      voice,
      mash: Rules.createMash(() => performance.now()),
      loudnessFor: (id, text) => Conversation.loudness(sfx.buffer(Voice.fileFor(LINES, id, text))),
      canHear: (id, text) => !!Voice.fileFor(LINES, id, text),
      isHeard: (id, text) => Voice.isHeard(record(d.loadSave(), id), LINES, id, text),
      markHeard(id, text) {
        const data = d.loadSave();
        if (Voice.markHeard(record(data, id), LINES, id, text)) d.writeSave(data);
      },
      typeTick() {},
      onMash: endQuest,
      onClose: close,
      calm: d.calm,
    });

    function drifterFor(id) {
      const drifters = (root.UTSUROBA_DATA && root.UTSUROBA_DATA.drifters) || [];
      return drifters.find(drifter => drifter.id === id) || null;
    }

    function open(orb, drifterId, look) {
      const drifter = drifterFor(drifterId);
      const entry = orb && orb.trailEntry;
      if (current || !drifter || !entry) return false;
      current = orb;
      ui('panelOpen');
      d.duck(true);
      el.setAttribute('aria-hidden', 'false');
      requestAnimationFrame(() => requestAnimationFrame(() => { if (current) el.classList.add('open'); }));
      const button = (en, jp, readings, run, yes) => ({ html: `${en} / ${furi(jp, readings)}`, yes, run: () => { ui('buttonPress'); run(); } });
      scene.show({
        look: 'memory',
        drifter,
        ring: look.ring,
        glow: look.glow,
        typeMs: READ_MS,
        // titleJP carries its own <ruby>, authored in the episode files.
        trackHTML: `<p class="us-title">${entry.title}<span lang="ja">${entry.titleJP || ''}</span></p>`,
        lines: [{ en: entry.text, jpHTML: '' }],
        actions: [
          button('Take the clue', '手がかりを持つ', { '手': 'て', '持': 'も' }, () => { const taken = current; close(); d.onTake(taken); }, true),
          button('Leave the box', '箱を残す', { '箱': 'はこ', '残': 'のこ' }, close, false),
        ],
      });
      return true;
    }

    function close() {
      if (!current) return;
      current = null;
      ui('panelClose');
      scene.close();
      d.duck(false);
      el.classList.remove('open');
      el.setAttribute('aria-hidden', 'true');
      d.onClosed();
    }

    // Mashing: the clues and what was heard are gone. Back to the Drifter.
    function endQuest(drifterId) {
      const data = d.loadSave();
      const ended = Voice.endQuest(d.weekly(data), drifterId);
      d.writeSave(data);
      close();
      d.onQuestEnded();
      ui('ghostError');
      Conversation.showAngry(!!ended, d.boohaSrc(), () => {});
    }

    return {
      open,
      close,
      isOpen: () => !!current,
      hidden: () => scene.hidden(),
      // Fetch the next clue while the player walks to it.
      prepare(drifterId, text) { voice.prepare(drifterId, text); },
    };
  }

  root.KarasukiClue = { createClue };
})(window);
