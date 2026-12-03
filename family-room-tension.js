/* ============================================================
   Family Room tension: spooks, Pataskala's sounds and gait, flicker
   family-room-tension.js

   Watches the game through a snapshot each frame and adds dread without
   touching scoring or saves:

   - Spooks: about once every two or three rounds (never the first, never
     in a round with a real Pataskala), Pataskala fades in at a random dark
     spot outside Booha's light with a whisper, creak or breath from that
     spot, then fades out. Harmless and not markable.
   - Before a real Pataskala: knocks inside the walls, then about a second
     of silence (music and hum duck out) just before it appears.
   - While it hunts: dragging footsteps from where it is, faster and
     clearer as it closes in; breathing when it is almost there; Booha's
     heartbeat speeding up; edges of the screen darkening; the light
     flickering.
   - Gait: it lunges, stops and sways instead of gliding, and is a little
     faster on Quicker and Lies.
   - Ambient creaks from random sides; on Lies, breathing behind Booha if
     Booha stands still too long.

   Patient gets all of it, softer and less often; most students play it.
   Reduce motion: no flicker or lunging, slower and fainter spooks.

   API: const tension = window.FamilyRoomTension.create(api)
        tension.frame(time)        once per drawn frame, after Pataskala moves
        tension.gait(time)         multiplier for Pataskala's step
        tension.lightScale(time)   multiplier for the drawn light radius
        tension.drawSpook(time)    in room (camera) space, above the dark
        tension.drawOverlay(time)  in screen space, after the vignette
   ============================================================ */
(function () {
  'use strict';

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const rand = (min, max) => min + Math.random() * (max - min);

  const TIERS = {
    patient: { spookChance: .3, speed: 1, heart: .12, edge: .22, creakEvery: [9000, 16000], footstep: .7 },
    quicker: { spookChance: .4, speed: 1.12, heart: .18, edge: .32, creakEvery: [7000, 13000], footstep: .85 },
    lies: { spookChance: .45, speed: 1.25, heart: .24, edge: .42, creakEvery: [4500, 9000], footstep: 1 },
  };
  const SPOOK_SOUNDS = ['whisper', 'creak', 'breath'];
  const SILENCE_BEFORE_MS = 1100;
  const SILENCE_AFTER_MS = 700;
  const KNOCK_BEFORE_MS = [1900, 3400];
  const STILL_BREATH_MS = 4200;

  function create(api) {
    if (!api || typeof api.snapshot !== 'function') return null;
    const reduced = api.reduced === true;

    let lastRound = null;
    let spook = null;          // { pose, x, y, flip, start, inMs, holdMs, outMs, peak, sounded }
    let spookDueAt = 0;
    let knockedFor = 0;        // dueAt we already knocked for
    let threatSeenAt = 0;
    let lastThreat = null;
    let nextStepAt = 0;
    let nextBreathAt = 0;
    let nextHeartAt = 0;
    let nextCreakAt = 0;
    let ducked = false;
    let stillSince = 0;
    let lastBooha = null;
    let nextStillBreathAt = 0;
    let flicker = 1;
    let flickerTarget = 1;
    let nextFlickerAt = 0;

    const tierOf = snap => TIERS[snap.tier] || TIERS.patient;

    function voice(name, level, x, y) {
      const audio = api.sound();
      if (!audio || typeof audio.voice !== 'function') return;
      const pos = Number.isFinite(x) ? api.spatialPos(x, y) : { pan: 0, distance: 0 };
      audio.voice(name, level, pos);
    }

    function duck(on, snap) {
      on = Boolean(on);
      const g = api.gains();
      // Muting works through the master volume, so duck and restore the
      // music even while sound is off; otherwise a mute during the silence
      // would leave the music down for the rest of the round.
      if (!g || !g.ctx) { ducked = false; return; }
      if (on === ducked) return;
      ducked = on;
      const t = g.ctx.currentTime;
      if (on) {
        g.bgm?.gain.setTargetAtTime(.0001, t, .12);
        g.ambient?.gain.setTargetAtTime(.0001, t, .12);
      } else if (snap.state === 'playing') {
        g.bgm?.gain.setTargetAtTime(g.levels.bgm, t, .35);
        g.ambient?.gain.setTargetAtTime(g.levels.ambient, t, .35);
      }
    }

    function newRound(snap, now) {
      spook = null;
      knockedFor = 0;
      // Creaks run on their own clock across rounds; only start it once.
      if (!nextCreakAt) nextCreakAt = now + rand(...tierOf(snap).creakEvery);
      spookDueAt = 0;
      if (snap.progress > 0 && !snap.presence && Math.random() < tierOf(snap).spookChance) {
        spookDueAt = now + rand(3000, 10000);
      }
    }

    function startSpook(snap, now) {
      const light = Math.max(1, snap.light);
      let point = null;
      for (let tries = 0; tries < 14 && !point; tries += 1) {
        const [x, y] = api.roomPoint([rand(.12, .88), rand(.15, .8)]);
        if (Math.hypot(x - snap.booha.x, y - snap.booha.y) > light * 1.7) point = [x, y];
      }
      if (!point) return;
      const poses = (api.poses || []).filter(pose => pose.stage < .7);
      const pose = poses[Math.floor(Math.random() * poses.length)];
      if (!pose) return;
      spook = {
        pose, x: point[0], y: point[1], flip: Math.random() < .5, start: now,
        inMs: reduced ? 900 : 420, holdMs: reduced ? 600 : 480, outMs: reduced ? 1000 : 620,
        peak: reduced ? .32 : .5, sounded: false,
      };
    }

    function frame(time) {
      const snap = api.snapshot();
      const now = performance.now();
      if (snap.state !== 'playing' || snap.paused) {
        if (snap.state !== 'playing') { spook = null; duck(false, snap); }
        lastThreat = snap.threat;
        return;
      }
      if (snap.round !== lastRound) { lastRound = snap.round; newRound(snap, now); }
      const tier = tierOf(snap);
      const threat = snap.threat;

      // Spooks.
      if (spookDueAt && now >= spookDueAt && !threat && !snap.presence) { spookDueAt = 0; startSpook(snap, now); }
      if (spook && !spook.sounded) {
        spook.sounded = true;
        voice(SPOOK_SOUNDS[Math.floor(Math.random() * SPOOK_SOUNDS.length)], .5, spook.x, spook.y);
      }
      if (spook && (threat || now - spook.start > spook.inMs + spook.holdMs + spook.outMs)) spook = null;

      // Before a real Pataskala: knocks, then silence.
      const untilDue = snap.presence && snap.dueAt ? snap.dueAt - now : Infinity;
      if (!threat && untilDue < KNOCK_BEFORE_MS[1] && untilDue > KNOCK_BEFORE_MS[0] && knockedFor !== snap.dueAt) {
        knockedFor = snap.dueAt;
        const [x, y] = api.roomPoint([Math.random() < .5 ? .05 : .95, rand(.2, .5)]);
        voice('knock', .55, x, y);
      }
      if (threat && !lastThreat) threatSeenAt = now;
      lastThreat = threat;
      duck(Boolean((!threat && untilDue < SILENCE_BEFORE_MS) || (threat && now - threatSeenAt < SILENCE_AFTER_MS)), snap);

      // While it hunts.
      if (threat) {
        const stage = clamp(Number(threat.stage) || 0, 0, 1);
        if (now >= nextStepAt) {
          voice('step', (.25 + stage * .45) * tier.footstep, threat.x, threat.y);
          nextStepAt = now + (760 - stage * 460) * (reduced ? 1.2 : 1);
        }
        if (stage > .7 && now >= nextBreathAt) {
          voice('breath', .35 + stage * .2, threat.x, threat.y);
          nextBreathAt = now + 1700;
        }
        if (stage > .25 && now >= nextHeartAt) {
          voice('heartbeat', tier.heart * (.7 + stage * .6));
          nextHeartAt = now + (950 - stage * 500);
        }
      }

      // Room creaks from random sides.
      if (!threat && now >= nextCreakAt) {
        const [x, y] = api.roomPoint([rand(.05, .95), rand(.1, .85)]);
        voice('creak', .28, x, y);
        nextCreakAt = now + rand(...tier.creakEvery);
      }

      // Lies: something breathes behind Booha if it stands still too long.
      const b = snap.booha;
      if (!lastBooha || Math.hypot(b.x - lastBooha.x, b.y - lastBooha.y) > 3) { stillSince = now; lastBooha = { x: b.x, y: b.y }; }
      if (snap.tier === 'lies' && !threat && now - stillSince > STILL_BREATH_MS && now >= nextStillBreathAt) {
        api.sound()?.voice?.('breath', .4, { pan: Math.random() < .5 ? -.9 : .9, distance: .25 });
        nextStillBreathAt = now + 8000;
      }

      // Light flicker when Pataskala is close or a spook is showing.
      const unease = Math.max(threat ? clamp((Number(threat.stage) || 0) - .35, 0, 1) * 1.5 : 0, spook ? .5 : 0);
      if (reduced || unease <= 0) {
        flickerTarget = 1;
      } else if (now >= nextFlickerAt) {
        flickerTarget = Math.random() < unease * .45 ? rand(.78, .9) : 1;
        nextFlickerAt = now + rand(60, 140);
      }
      flicker += (flickerTarget - flicker) * .35;
    }

    function gait(time) {
      const snap = api.snapshot();
      const speed = tierOf(snap).speed;
      if (reduced) return speed;
      // Lunge, stop, sway: averages a little over 1 so the exit stays reachable.
      const cycle = 1600;
      const p = ((time % cycle) + cycle) % cycle / cycle;
      const pattern = p < .22 ? .2 : p < .47 ? 2.1 : .95 + Math.sin(time / 140) * .15;
      return speed * pattern;
    }

    function lightScale() {
      return reduced ? 1 : flicker;
    }

    function drawSpook() {
      if (!spook || typeof api.drawSprite !== 'function') return;
      const t = performance.now() - spook.start;
      let a;
      if (t < spook.inMs) a = t / spook.inMs;
      else if (t < spook.inMs + spook.holdMs) a = 1;
      else a = 1 - (t - spook.inMs - spook.holdMs) / spook.outMs;
      a = clamp(a, 0, 1) * spook.peak;
      const sway = reduced ? 0 : Math.sin(t / 180) * 3;
      api.drawSprite(spook.pose, spook.x + sway, spook.y, spook.flip, a);
    }

    function drawOverlay() {
      const snap = api.snapshot();
      const threat = snap.threat;
      if (snap.state !== 'playing' || !threat || !api.ctx) return;
      const stage = clamp(Number(threat.stage) || 0, 0, 1);
      const alpha = stage * tierOf(snap).edge;
      if (alpha <= .01) return;
      const ctx = api.ctx;
      const w = snap.width, h = snap.height;
      const edge = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * .28, w / 2, h / 2, Math.max(w, h) * .72);
      edge.addColorStop(0, 'rgba(0,0,0,0)');
      edge.addColorStop(1, `rgba(0,0,0,${alpha})`);
      ctx.save();
      ctx.fillStyle = edge;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    return { frame, gait, lightScale, drawSpook, drawOverlay };
  }

  window.FamilyRoomTension = { create };
})();
