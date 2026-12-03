/* ============================================================
   Family Room directional sound
   family-room-audio.js

   Every positioned sound runs through one small chain:
     source -> volume -> muffling low-pass -> left/right pan -> output
   "pan" (-1 left .. 1 right) says which side of Booha a sound is on;
   "distance" (0 at Booha .. 1 across the room) lowers the volume and
   closes the filter, so far sounds come through the walls and near
   ones are clear. No 3D engine: StereoPanner and a filter work on iPad
   Safari, and a missing StereoPanner simply plays centred.

   Room sounds are synthesized (no downloads): each room has its own
   odd sound for "sound-only" changes, so students can learn it.

   API: const audio = window.FamilyRoomAudio.create(context, output);
        audio.play(buffer, level, pos)     a decoded sample, positioned
        audio.roomSound(caseId, level, pos) the room's own odd sound
        audio.burst(pos)                    flashlight whoomp and hiss
        audio.voice(name, level, pos)       knock, step, breath, whisper,
                                            creak or heartbeat
   pos = { pan, distance }
   ============================================================ */
(function () {
  'use strict';

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const noiseBuffers = new WeakMap();

  function noiseBuffer(ctx) {
    let buffer = noiseBuffers.get(ctx);
    if (buffer) return buffer;
    buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * .6), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noiseBuffers.set(ctx, buffer);
    return buffer;
  }

  function create(ctx, output) {
    if (!ctx || !output) return null;

    // One chain per sound; the nodes are released when the source ends.
    function chain(level, pos) {
      const distance = clamp(Number(pos?.distance) || 0, 0, 1);
      const pan = clamp(Number(pos?.pan) || 0, -1, 1);
      const gain = ctx.createGain();
      gain.gain.value = Math.max(0, level) * (1 - .4 * distance);
      const muffle = ctx.createBiquadFilter();
      muffle.type = 'lowpass';
      muffle.frequency.value = 1300 + 10500 * Math.pow(1 - distance, 2);
      muffle.Q.value = .7;
      gain.connect(muffle);
      if (typeof ctx.createStereoPanner === 'function') {
        const panner = ctx.createStereoPanner();
        panner.pan.value = pan;
        muffle.connect(panner);
        panner.connect(output);
      } else {
        muffle.connect(output);
      }
      return gain;
    }

    function tone(input, freq, start, peak, decay, type = 'sine', endFreq = 0) {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, start + decay);
      env.gain.setValueAtTime(.0001, start);
      env.gain.linearRampToValueAtTime(peak, start + .004);
      env.gain.exponentialRampToValueAtTime(.0001, start + decay);
      osc.connect(env); env.connect(input);
      osc.start(start); osc.stop(start + decay + .05);
    }

    function noise(input, start, peak, duration, type, freq, endFreq = 0, q = 1) {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer(ctx);
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.setValueAtTime(freq, start);
      if (endFreq) filter.frequency.exponentialRampToValueAtTime(endFreq, start + duration);
      filter.Q.value = q;
      const env = ctx.createGain();
      env.gain.setValueAtTime(.0001, start);
      env.gain.linearRampToValueAtTime(peak, start + .006);
      env.gain.exponentialRampToValueAtTime(.0001, start + duration);
      src.connect(filter); filter.connect(env); env.connect(input);
      src.start(start, Math.random() * .2); src.stop(start + duration + .05);
    }

    // Genkan: a glass wind chime (furin) struck twice, slightly out of tune.
    function furin(input, t) {
      [[1480, 0], [1530, .38]].forEach(([base, offset]) => {
        [[1, .5, 2.2], [2.76, .22, 1.3], [5.4, .1, .7], [8.9, .05, .4]].forEach(([ratio, peak, decay]) => {
          tone(input, base * ratio, t + offset, peak, decay);
        });
      });
    }

    // Chanoma: three uneven wooden ticks, then a low clock bong.
    function clock(input, t) {
      [0, .52, .96].forEach(offset => {
        noise(input, t + offset, .5, .03, 'bandpass', 2600, 0, 4);
        tone(input, 1800, t + offset, .12, .02, 'triangle');
      });
      tone(input, 196, t + 1.5, .42, 2.2);
      tone(input, 392, t + 1.5, .14, 1.4);
      tone(input, 589, t + 1.5, .06, .9);
    }

    const ROOM_SOUNDS = { genkan: furin, chanoma: clock };

    // Tension voices (family-room-tension.js). All positioned except the
    // heartbeat, which sits inside Booha's head.
    const VOICES = {
      // Knocks from inside the walls before Pataskala enters.
      knock(input, t) {
        [0, .27, .61].forEach(offset => {
          noise(input, t + offset, .7, .09, 'lowpass', 320, 0, .8);
          tone(input, 92, t + offset, .45, .14);
        });
      },
      // One dragging footstep: a soft scrape, then a low thud.
      step(input, t) {
        noise(input, t, .32, .2, 'bandpass', 420, 260, 1.4);
        tone(input, 72, t + .07, .4, .12);
      },
      // A slow breath in and out.
      breath(input, t) {
        noise(input, t, .55, .55, 'bandpass', 900, 1300, .7);
        noise(input, t + .62, .6, .75, 'bandpass', 1200, 700, .7);
      },
      // A whisper: airy noise whose formant wanders.
      whisper(input, t) {
        [[0, 1800, 2700], [.22, 2500, 1600], [.47, 2100, 3000]].forEach(([offset, from, to]) => {
          noise(input, t + offset, .9, .3, 'bandpass', from, to, 4);
        });
      },
      // A floorboard creak: a gritty tone bending upward.
      creak(input, t) {
        const osc = ctx.createOscillator();
        const band = ctx.createBiquadFilter();
        const env = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(78, t);
        osc.frequency.linearRampToValueAtTime(118, t + .35);
        osc.frequency.linearRampToValueAtTime(96, t + .6);
        band.type = 'bandpass'; band.frequency.value = 760; band.Q.value = 6;
        env.gain.setValueAtTime(.0001, t);
        env.gain.linearRampToValueAtTime(1.1, t + .08);
        env.gain.exponentialRampToValueAtTime(.0001, t + .65);
        osc.connect(band); band.connect(env); env.connect(input);
        osc.start(t); osc.stop(t + .7);
      },
      // Lub-dub.
      heartbeat(input, t) {
        tone(input, 62, t, .7, .14);
        tone(input, 55, t + .19, .5, .12);
      },
    };

    return {
      play(buffer, level, pos) {
        if (!buffer) return;
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.connect(chain(level, pos));
        src.start();
      },
      roomSound(caseId, level, pos) {
        (ROOM_SOUNDS[caseId] || furin)(chain(level, pos), ctx.currentTime + .02);
      },
      voice(name, level, pos) {
        const make = VOICES[name];
        if (make) make(chain(level, pos), ctx.currentTime + .01);
      },
      burst(pos) {
        const input = chain(.9, pos);
        const t = ctx.currentTime + .01;
        tone(input, 150, t, .55, .5, 'sine', 38);
        tone(input, 300, t, .12, .22, 'triangle', 90);
        noise(input, t, .22, .55, 'bandpass', 3200, 500, 1.2);
      },
    };
  }

  window.FamilyRoomAudio = { create };
})();
