/* Booha Dash: the rules (no drawing, no sound).
   step(beats) moves the run forward; press() and release() are the one button.
   takeEvents() hands what just happened to the music and the drawing.

   Height y is always measured from the floor Booha is on. In the upside-down
   section that floor is the ceiling, so the same rules work both ways. */
(function (root) {
  'use strict';

  const UNITS = 260;            // world units Booha runs in one beat
  const LANE = 440;             // floor to ceiling
  const BODY = 48;              // Booha's height for bumps (kinder than he looks)
  const HALF = 19;
  const GRAVITY = 1200;         // per beat, per beat: a jump lasts exactly one beat
  const JUMP = 600;
  const JUMP2 = 720;
  const BUFFER = 0.3;           // a tap this early still jumps on landing
  const EARLY = 0.24;           // this close to landing, a tap waits for the floor
  const HURT = 34;              // three hits
  const SAFE_BEATS = 1.6;
  const BLAST_BEATS = 8;
  const MAX_STEP = 1 / 64;

  function createRun(course, opts) {
    const first = (opts && opts.from) || 0;
    const s = {
      beat: course.section(first).start - 3, y: 0, v: 0, air: false, jumps: 0, held: false,
      mode: 'run', section: course.section(first), energy: 100, safe: 0, blast: 0,
      streak: 0, mult: 1, score: 0, cleared: 0, smashed: 0, status: 'playing', hits: 0, close: 0
    };
    let buffer = 0;
    let events = [];
    let entered = false;
    const say = (type, data) => events.push(Object.assign({ type }, data));

    function objects() {
      const a = s.section.objs;
      const b = course.section(s.section.i + 1).objs;
      const p = s.section.i > first ? course.section(s.section.i - 1).objs : [];
      return p.concat(a, b);
    }

    function hop() {
      if (s.mode === 'giant') {
        if (s.air) return false;
        s.v = 560; s.air = true; s.jumps = 1;
        say('jump', { n: 1 });
        return true;
      }
      if (!s.air) { s.v = JUMP; s.air = true; s.jumps = 1; say('jump', { n: 1 }); return true; }
      // Nearly down: this tap is the next jump a little early, not a second one.
      const landsIn = (s.v + Math.sqrt(s.v * s.v + 2 * GRAVITY * s.y)) / GRAVITY;
      if (s.v < 0 && landsIn < EARLY) return false;
      if (s.jumps === 1) { s.v = JUMP2; s.jumps = 2; say('jump', { n: 2 }); return true; }
      return false;
    }

    function press() {
      if (s.status !== 'playing') return;
      s.held = true;
      if (s.mode === 'float') { say('puff'); return; }
      if (!hop()) buffer = BUFFER;
    }
    function release() { s.held = false; }

    function gain(points) { s.score += points * s.mult; }

    function clear(o) {
      o.done = true;
      s.streak++;
      s.cleared++;
      const mult = Math.min(8, 1 + Math.floor(s.streak / 6));
      if (mult > s.mult) say('mult', { mult });
      s.mult = mult;
      gain(100);
      say('clear', { kind: o.kind, o });
    }
    function smash(o) {
      o.done = o.hit = true;
      s.smashed++;
      s.streak++;
      s.mult = Math.min(8, 1 + Math.floor(s.streak / 6));
      gain(50);
      say('smash', { kind: o.kind, o });
    }
    function hurt(o) {
      o.hit = o.done = true;
      s.hits++;
      s.energy = Math.max(0, s.energy - HURT);
      if (s.energy < 5) s.energy = 0;
      s.streak = 0;
      s.mult = 1;
      s.safe = SAFE_BEATS;
      if (s.mode === 'shadow') s.close = Math.min(1, s.close + 0.4);
      say('hurt', { kind: o.kind, o });
      if (s.energy <= 0) { s.status = 'dead'; s.held = false; say('dead'); }
    }

    function enter(section) {
      s.section = section;
      s.mode = section.mode;
      s.close = 0;
      if (s.mode === 'float') { s.air = true; s.v = Math.max(s.v, 260); }
      buffer = 0;
      say('door', { mode: s.mode, title: section.title, section });
    }

    function fly(dt) {
      s.v += (s.held ? 1500 : -1500) * dt;
      s.v = Math.max(-380, Math.min(380, s.v));
      s.y += s.v * dt;
      if (s.y < 0) { s.y = 0; s.v = 0; }
      if (s.y > LANE - BODY - 8) { s.y = LANE - BODY - 8; s.v = 0; }
      s.air = true;
      s.jumps = 2;
    }

    function run(dt) {
      if (buffer > 0) buffer -= dt;
      if (!s.air) return;
      s.y += s.v * dt - GRAVITY * dt * dt / 2;
      s.v -= GRAVITY * dt;
      if (s.y > 0) return;
      s.y = 0; s.v = 0; s.air = false; s.jumps = 0;
      say('land');
      if (s.mode === 'giant') {
        say('stomp');
        objects().forEach(o => {
          if (!o.done && isHazard(o) && o.b > s.beat && o.b < s.beat + 1.2) smash(o);
        });
      }
      if (buffer > 0) { buffer = 0; hop(); }
    }

    const isHazard = o => o.type === 'low' || o.type === 'tall' || o.type === 'fly' || o.type === 'gate';

    function touching(o) {
      const big = s.mode === 'giant' ? 2.5 : 1;
      const reach = o.type === 'candle' || o.type === 'lantern' || o.type === 'wisp' ? 14 : 0;
      if (Math.abs(o.b - s.beat) * UNITS > o.hw + HALF * big + reach) return false;
      const feet = s.y + 4;
      const head = s.y + BODY * big;
      if (o.type === 'gate') return feet < o.c - o.gap / 2 || head > o.c + o.gap / 2;
      return head + reach > o.y && feet - reach < o.y + o.h;
    }

    function meet(o) {
      if (o.done) return;
      const away = o.b - s.beat;
      if (away > 0.6) return;
      if (isHazard(o)) {
        if (touching(o)) {
          if (s.mode === 'giant' || s.blast > 0) smash(o);
          else if (s.safe <= 0) hurt(o);
          else { o.done = o.hit = true; }   // still blinking from the last bump
        } else if (away < -0.28) clear(o);
        return;
      }
      if (touching(o)) {
        o.done = o.hit = true;
        if (o.type === 'wisp') { gain(10); say('wisp', { o }); }
        if (o.type === 'candle') { s.energy = Math.min(100, s.energy + HURT); say('candle', { o }); }
        if (o.type === 'lantern') { s.blast = BLAST_BEATS; say('blast', { o }); }
      } else if (away < -0.4) o.done = true;
    }

    function tick(dt) {
      s.beat += dt;
      if (!entered && s.beat >= s.section.start) { entered = true; if (first) enter(s.section); }
      const next = course.section(s.section.i + 1);
      if (s.beat >= next.start) enter(next);
      if (s.safe > 0) s.safe -= dt;
      if (s.blast > 0) { s.blast -= dt; if (s.blast <= 0) { s.blast = 0; s.safe = Math.max(s.safe, 0.6); say('blastEnd'); } }
      if (s.mode === 'float') fly(dt); else run(dt);
      const list = objects();
      for (let i = 0; i < list.length && s.status === 'playing'; i++) meet(list[i]);
    }

    function step(beats) {
      while (beats > 1e-9 && s.status === 'playing') {
        const dt = Math.min(MAX_STEP, beats);
        tick(dt);
        beats -= dt;
      }
    }

    return {
      state: s, press, release, step, objects,
      next: () => course.section(s.section.i + 1),
      get bpm() { return s.section.bpm; },
      takeEvents() { const e = events; events = []; return e; }
    };
  }

  const api = { createRun, UNITS, LANE, BODY, HURT, BLAST_BEATS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.BoohaDashEngine = api;
})(typeof window !== 'undefined' ? window : null);
