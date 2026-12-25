/* ============================================================
   Memory clues in Karasuki
   js/karasuki-clue.js  (karasuki.html)

   Opening a memory box brings the Drifter who lost it, faint as a memory, to
   say the clue in their own voice. It is the conversation scene
   (js/utsuroba-conversation.js) with one line and the memory look, so the
   same rules hold: the clue is heard to its end once a week before it can be
   taken, replay rests, and mashing ends the quest.

   Two boxes wait at each stop. One is true. The other is a false memory: the
   same Drifter appears, but the words belong to somebody else, the voice
   wavers (falseVoice) and the figure slips now and then. Taking it costs no
   progress: the Drifter refuses it and two new boxes are dealt.

   Boxes, the trail and the music stay in js/karasuki.js.
   Test: tests/karasuki-clue.test.cjs.
   ============================================================ */
(function (root) {
  'use strict';

  const READ_MS = 72;          // per letter when there is no voice: time to read
  const NOT_MINE = "Sorry… this isn't for me.";   // every Drifter has recorded it

  const furi = (text, readings) => (root.UtsuFurigana && root.UtsuFurigana.sentence
    ? root.UtsuFurigana.sentence(text, readings || {}) : text);

  /* Whose memory is in the false box: another Drifter's clue from the same step
     and reading level. episodes: [{ drifterId, trail }]; pick: 0 to 1; taken:
     false ones taken so far, so the next is somebody else's. */
  function falseClue(episodes, drifterId, trailIndex, pick, taken) {
    const others = episodes.filter(e => e.drifterId !== drifterId && e.trail && e.trail[trailIndex]);
    const from = others[(Math.floor(pick * others.length) + (taken || 0)) % others.length];
    return from ? { from: from.drifterId, entry: from.trail[trailIndex] } : null;
  }

  /* The voice of a false memory: a slow waver in pitch, thinner, with a faint
     second voice just behind it. Every word stays clear. */
  function falseVoice(c) {
    const input = c.createGain();
    const output = c.createGain();
    const thin = c.createBiquadFilter();
    const waver = c.createDelay(0.1);
    const lfo = c.createOscillator();
    const depth = c.createGain();
    const behind = c.createDelay(0.3);
    const dull = c.createBiquadFilter();
    const faint = c.createGain();
    output.gain.value = 0.8;
    thin.type = 'highpass';
    thin.frequency.value = 230;
    waver.delayTime.value = 0.014;
    lfo.frequency.value = 0.9;
    depth.gain.value = 0.0045;
    behind.delayTime.value = 0.085;
    dull.type = 'lowpass';
    dull.frequency.value = 1500;
    faint.gain.value = 0.3;
    lfo.connect(depth);
    depth.connect(waver.delayTime);
    input.connect(thin);
    thin.connect(waver);
    waver.connect(output);
    waver.connect(behind);
    behind.connect(dull);
    dull.connect(faint);
    faint.connect(output);
    lfo.start(0);
    return { input, output, stop() { lfo.stop(0); lfo.disconnect(); output.disconnect(); } };
  }

  /* d: { loadSave(), writeSave(data), weekly(data) (weekly.worlds.utsuroba),
          isCurrent(orb, data), duck(low), onTake(orb), onFalse(orb), onSaveFailed(), onClosed(), onQuestEnded(), boohaSrc(), calm } */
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
        if (current && d.isCurrent(current, data) && Voice.markHeard(record(data, id), LINES, id, text)) d.writeSave(data);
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
        shape: orb.falseFrom ? (drifterFor(orb.falseFrom) || {}).spriteSpeaking : '',
        eyebrow: `Is this ${drifter.name.split(' ')[0]}'s memory? / <span lang="ja">${drifter.nameKanji.includes('・') ? drifter.nameKanji.split('・')[0] : furi('黒羽', { '黒羽': 'クロバネ' })}の ${furi('記憶かな？', { '記憶': 'きおく' })}</span>`,
        trackHTML: `<p class="us-title">${entry.title}<span lang="ja">${entry.titleJP || ''}</span></p>`,
        lines: [orb.falseFrom
          ? { en: entry.text, jpHTML: '', from: orb.falseFrom, fx: falseVoice, fresh: true }
          : { en: entry.text, jpHTML: '' }],
        actions: [
          button('Take the clue', '手がかりを持つ', { '手': 'て', '持': 'も' }, () => { if (orb.falseFrom) { refuse(drifter, look, button); return; } const taken = current; close(); d.onTake(taken); }, true),
          button('Leave the box', '箱を残す', { '箱': 'はこ', '残': 'のこ' }, close, false),
        ],
      });
      return true;
    }

    // The false shape is gone; the Drifter answers in their own voice.
    function refuse(drifter, look, button) {
      ui('ghostError');
      if (!d.onFalse(current)) { close(); d.onSaveFailed(); return; }
      scene.show({
        look: 'memory',
        drifter,
        ring: look.ring,
        glow: look.glow,
        typeMs: READ_MS,
        lines: [{ en: NOT_MINE, jpHTML: furi('ごめん… これは ちがう。', {}) }],
        pose: 'spriteReacting',
        actions: [button('Look again', 'もう一度さがす', { '一度': 'いちど' }, close, true)],
      });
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
      if (!current || !d.isCurrent(current, data)) { close(); d.onSaveFailed(); return; }
      const ended = Voice.endQuest(d.weekly(data), drifterId);
      delete data.weekly.drifterQuest;
      const saved = d.writeSave(data);
      close();
      if (saved) d.onQuestEnded(); else d.onSaveFailed();
      ui('ghostError');
      Conversation.showAngry(!!ended && saved, d.boohaSrc(), () => {});
    }

    return {
      open,
      close,
      isOpen: () => !!current,
      closeIfStale() { if (current && !d.isCurrent(current, d.loadSave())) close(); },
      hidden: () => scene.hidden(),
      // Fetch the next clues while the player walks to them.
      prepare(orbs, drifterId) { orbs.forEach(orb => { if (orb.trailEntry) voice.prepare(orb.falseFrom || drifterId, orb.trailEntry.text); }); },
    };
  }

  const api = { createClue, falseClue, falseVoice };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.KarasukiClue = api;
})(typeof window !== 'undefined' ? window : globalThis);
