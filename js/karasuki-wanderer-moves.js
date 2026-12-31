/*
 * Karasuki Wanderer movement: who moves, where, and how.
 *
 * js/karasuki.js calls tick() for each Wanderer before drawing, and
 * js/karasuki-wanderer-draw.js calls drawUnder() and pose() while drawing.
 * A Wanderer with no entry in PEOPLE stands where he always did.
 *
 * His points are where his FEET are, in world pixels: his own spot first,
 * then those listed here. `usual` goes with his first spot, `other` with the
 * second one a room shows on other visits. Most walk them as a loop. Those in
 * PATHS go up and down them as a road, which is how someone can follow Booha
 * and still never stand on an exit arrow, door or arcade game
 * (tests/karasuki-wanderer-moves.test.cjs measures this). STAYS never leave
 * their spot. No more than two in a room walk at the same moment.
 *
 * He stands still while he talks, while he holds a card not won yet, until his
 * entry has finished, and always when the player asked for less motion.
 */
(function () {
  'use strict';

  const HORIZON = 130;          // where the ground meets the trees
  const TALK_REST = 3;          // seconds he waits after his bubble goes
  const POLITE = 6;             // seconds he waits for Booha to say something
  const DIR = './assets/img/wanderers/';

  // face: which way each picture looks, 1 right or -1 left (first, map pose).
  // foot: how far down each picture the feet are, 0..1.
  // half: half the body's width, as a share of his size, for taps.
  // stop: the picture he changes to when he stops. gap: how near Booha he comes.
  const PEOPLE = Object.freeze({
    'Jamariko':  { style: 'scoot',   speed: 24, rest: [4, 7],     face: [1, -1],  foot: [0.731, 0.730], half: 0.62,
      usual: [[1000, 402], [940, 436]], other: [[940, 472], [1000, 424]] },
    'Robert':    { style: 'waddle',  speed: 44, rest: [4, 6.5],   face: [-1, -1], foot: [0.945, 0.945], half: 0.56, stop: 'robert-map-alt.webp',
      usual: [[905, 500], [800, 528], [890, 560], [1010, 512]], other: [[645, 560], [745, 596], [650, 628]] },
    'Mouhitome': { style: 'unseen',  speed: 0,  rest: [0.7, 1.2], face: [-1, -1], foot: [0.938, 0.938], half: 0.42,
      usual: [[560, 572], [680, 600], [860, 580], [985, 610]], other: [[660, 606], [850, 610], [960, 640]] },
    'Shoganai':  { style: 'glide',   speed: 26, rest: [0, 0],     face: [1, -1],  foot: [0.988, 0.988], half: 0.5,
      usual: [[760, 412], [835, 455], [730, 480]], other: [[665, 412], [770, 440], [670, 476]] },
    'Tom Katsu': { style: 'float',   speed: 30, rest: [4.5, 8],   face: [-1, 1],  foot: [0.878, 0.879], half: 0.62,
      usual: [[850, 412], [935, 446]], other: [[885, 522], [845, 596], [950, 622]] },
    'Gorogui':   { style: 'slither', speed: 34, rest: [2, 4.5],   face: [1, 1],   foot: [0.952, 0.945], half: 0.46,
      usual: [[745, 424], [840, 462], [905, 412]], other: [[868, 572], [905, 616], [1040, 618]] },
    // Room 01
    'Ichi':          { style: 'follow', speed: 78, rest: [0, 0],    face: [1, 1],   foot: [0.840, 0.840], half: 0.80, gap: 95, hop: 15, beat: 7, idle: 'lean',
      usual: [[740, 565], [850, 610], [760, 700], [620, 690]], other: [[640, 640], [770, 735], [900, 765], [1010, 725]] },
    'Kara Ageha':    { style: 'peck',   speed: 58, rest: [3.5, 6],  face: [-1, -1], foot: [0.932, 0.930], half: 0.62,
      usual: [[1112, 556], [1040, 592], [962, 556]], other: [[1128, 540], [1058, 505], [1124, 474]] },
    'Mister Happy':  { style: 'bow',    speed: 0,  rest: [0, 0],    face: [1, 1],   foot: [0.980, 0.976], half: 0.56, usual: [], other: [] },
    // Room 02
    'Denoying':      { style: 'again',  speed: 74, rest: [1.6, 2],  face: [1, 1],   foot: [0.902, 0.898], half: 0.56,
      usual: [[705, 520]], other: [[790, 612]] },
    'Jinguru Kan':   { style: 'trot',   speed: 50, rest: [1.8, 3.5], face: [-1, -1], foot: [0.861, 0.863], half: 0.56,
      usual: [[820, 702], [980, 722], [900, 800], [700, 812], [500, 782], [484, 692]], other: [[620, 802], [800, 812], [960, 762], [900, 692], [700, 722]] },
    // Room 03
    'Uhibon':        { style: 'waddle', speed: 52, rest: [3.4, 4.6], face: [1, -1],  foot: [0.878, 0.879], half: 0.5, stop: 'uhibon-map-alt.webp', beat: 8, sway: 0.05, bob: 4,
      usual: [[760, 472], [980, 442], [780, 620], [600, 470]], other: [[522, 470], [770, 482], [962, 472], [780, 640]] },
    // Room 04
    'Jacki':         { style: 'vanish', speed: 0,  rest: [6, 10],   face: [1, -1],  foot: [0.977, 0.980], half: 0.44,
      usual: [[1046, 522], [990, 640], [640, 602]], other: [[820, 560], [960, 640], [640, 640]] },
    'Tanoshiika':    { style: 'dance',  speed: 62, rest: [0, 0],    face: [-1, -1], foot: [0.993, 0.996], half: 0.72,
      usual: [[606, 532], [566, 592], [492, 562]], other: [[784, 522], [762, 592], [664, 580]] },
    // Room 05
    'San':           { style: 'dash',   speed: 270, rest: [5, 9],   face: [1, 1],   foot: [0.907, 0.906], half: 0.74,
      usual: [[860, 592], [610, 640]], other: [[900, 682], [640, 652]] },
    'Oboteruyo':     { style: 'listen', speed: 0,  rest: [0, 0],    face: [1, 1],   foot: [0.984, 0.984], half: 0.5, usual: [], other: [] },
    // Room 06
    'Sumiyo Horaguchi': { style: 'creep', speed: 34, rest: [0, 0],  face: [1, 1],   foot: [0.995, 0.996], half: 0.44, gap: 78,
      usual: [[600, 502], [760, 562], [900, 592]], other: [[700, 622], [800, 642], [880, 682]] },
    // Room 07
    'Amekuro':       { style: 'follow', speed: 92, rest: [0, 0],    face: [1, 1],   foot: [0.914, 0.914], half: 0.66, gap: 130, hop: 9, beat: 11, idle: 'chatter',
      usual: [[745, 482], [790, 562], [900, 602], [980, 562]], other: [[850, 602], [760, 622], [700, 562], [762, 482]] },
    'Snakuma':       { style: 'follow', speed: 17, rest: [0, 0],    face: [1, 1],   foot: [0.887, 0.887], half: 0.5, gap: 150, hop: 0, beat: 2.4, idle: '',
      usual: [[474, 618], [560, 634], [600, 640]], other: [[560, 725], [478, 722]] },
    // Room 08
    'Jeffrey':       { style: 'shy',    speed: 74, rest: [0, 0],    face: [1, -1],  foot: [0.945, 0.945], half: 0.56,
      usual: [[1080, 525], [1060, 640], [960, 700]], other: [[905, 600], [1000, 690], [1062, 565]] },
    'Johnny':        { style: 'bored',  speed: 0,  rest: [0, 0],    face: [-1, -1], foot: [0.825, 0.824], half: 0.64, usual: [], other: [] },
    // Room 09
    'Nulvane':       { style: 'flicker', speed: 0, rest: [4.5, 8],  face: [1, 1],   foot: [0.923, 0.926], half: 0.42,
      usual: [[965, 562], [715, 582]], other: [[815, 622], [1050, 612]] },
    'Yūkan':         { style: 'rule',   speed: 0,  rest: [7, 11],   face: [1, 1],   foot: [0.956, 0.957], half: 0.36, usual: [], other: [] },
    // Room 10
    'Ni':            { style: 'follow', speed: 66, rest: [0, 0],    face: [1, -1],  foot: [0.914, 0.910], half: 0.70, gap: 135, hop: 13, beat: 6.4, idle: 'show',
      usual: [[1120, 560], [1000, 612], [930, 692]], other: [[960, 722], [880, 645]] },
    'Woozlebock':    { style: 'fly',    speed: 120, rest: [2, 3],   face: [-1, 1],  foot: [0.855, 0.855], half: 0.56,
      usual: [[900, 562], [860, 662], [700, 622], [612, 566]], other: [[900, 542], [860, 682], [700, 642], [722, 562]] },
    'Mimasayuki':    { style: 'watch',  speed: 0,  rest: [0, 0],    face: [-1, -1], foot: [0.950, 0.945], half: 0.46, usual: [], other: [] },
    // Room 11
    'Columbus':      { style: 'run',    speed: 215, rest: [2.2, 4.5], face: [-1, -1], foot: [0.865, 0.867], half: 0.66, stop: 'columbus-map-alt.webp',
      usual: [[1045, 545], [900, 652], [640, 642], [705, 512]], other: [[780, 562], [905, 505], [865, 682], [602, 652]] },
    'Whistler':      { style: 'vanish', speed: 0,  rest: [5, 9],    face: [1, 1],   foot: [0.918, 0.922], half: 0.42, sink: true,
      usual: [[1020, 522], [962, 712], [1076, 622]], other: [[930, 590], [1056, 512], [700, 702]] },
    // Room 12
    'October Moriyama': { style: 'still', speed: 0, rest: [0, 0],   face: [1, 1],   foot: [0.923, 0.926], half: 0.40, usual: [], other: [] },
    'Poopika':       { style: 'scurry', speed: 165, rest: [2.6, 4.2], face: [1, -1], foot: [0.844, 0.844], half: 0.56,
      usual: [[466, 705], [612, 702], [702, 622], [566, 682], [460, 692]], other: [[962, 602], [780, 642], [702, 602]] },
    'Chillicothe':   { style: 'friend', speed: 27, rest: [5, 8],    face: [1, 1],   foot: [0.984, 0.988], half: 0.44,
      usual: [[580, 440], [614, 414]], other: [[690, 562], [738, 540]] },
    // Room 13
    'Takachika Green': { style: 'nervous', speed: 0, rest: [0, 0],  face: [1, 1],   foot: [0.953, 0.957], half: 0.44, usual: [], other: [] },
    'Pugoo':         { style: 'sleep',  speed: 0,  rest: [0, 0],    face: [1, 1],   foot: [0.814, 0.816], half: 0.76, usual: [], other: [] },
    // Room 14
    'Ena Yamakage':  { style: 'laugh',  speed: 0,  rest: [0, 0],    face: [1, 1],   foot: [0.956, 0.957], half: 0.42, usual: [], other: [] },
    // Room 15
    'Jubei Tsukigase': { style: 'work', speed: 30, rest: [0, 0],    face: [1, 1],   foot: [0.968, 0.969], half: 0.42,
      usual: [[962, 602]], other: [[652, 612]] },
    'Mikachan':      { style: 'shadow', speed: 0,  rest: [5, 8],    face: [1, 1],   foot: [0.996, 0.996], half: 0.50,
      usual: [[1080, 562], [985, 692], [645, 562]], other: [[1060, 545], [885, 702], [765, 562]] },
  });
  const PATHS = Object.freeze(['unseen', 'follow', 'creep', 'again', 'dash', 'shy', 'friend', 'work']);
  const STAYS = Object.freeze(['bow', 'listen', 'bored', 'rule', 'watch', 'still', 'nervous', 'sleep', 'laugh']);
  // Where the others stand behind Yukan, from his feet.
  const BEHIND = [[-64, -20], [64, -20], [-120, -40], [120, -40]];

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const between = pair => pair[0] + Math.random() * (pair[1] - pair[0]);
  const ready = img => !!(img && img.complete && img.naturalWidth > 0);
  const drawKit = () => window.KarasukiWandererDraw;
  const poseScale = w => (window.KarasukiWandererPoses ? window.KarasukiWandererPoses.poseScale(w) : 1);
  const mapPose = w => (w.frames && w.frames.length > 2 ? 1 : 0);

  let calmQuery = null;
  function calm() {
    if (!calmQuery && typeof window.matchMedia === 'function') calmQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    return !!(calmQuery && calmQuery.matches);
  }

  // The height a picture is drawn at, before any scaling.
  function drawnHeight(img, size) {
    const ratio = img.naturalWidth / img.naturalHeight;
    return ratio >= 1 ? size * 2 / ratio : size * 2;
  }
  // Nearer is bigger, a little less than the ground itself says.
  function sizeAt(y, homeY) {
    return clamp(Math.pow(Math.max(1, y - HORIZON) / Math.max(1, homeY - HORIZON), 0.7), 0.8, 1.3);
  }
  function homeFeet(def, foot, ratio, scale) {
    const h = ratio >= 1 ? def.size * 2 / ratio : def.size * 2;
    return def.y + h / 2 - (1 - foot) * h * (scale || 1);
  }

  function begin(w, who, img) {
    const layout = mapPose(w), h = drawnHeight(img, w.size);
    const homeY = w.y + h / 2 - (1 - who.foot[layout]) * h * poseScale(w);
    return {
      points: [[w.x, homeY]].concat(layout ? who.other : who.usual), homeY, i: 0,
      x: w.x, y: homeY, vx: 0, vy: 0, wait: who.style === 'rule' ? between(who.rest) : 1.2 + Math.random() * 2, walking: false,
      go: 0, t: Math.random() * 9, flip: 1, tilt: 0, lean: 0, tall: 1, wide: 1, lift: 0, rear: 0,
      hopAt: 0, puffs: [], shape: layout, alpha: 1, s: 0, goal: 0, look: 0, out: false, fun: 0, sink: 0, still: 0, quiet: 0, ghosts: [],
    };
  }

  // Who is walking in this room now. `room` empties itself on a new room.
  const room = { id: null, list: new Map() };
  function mayGo(w, now) {
    let others = 0;
    room.list.forEach((seen, name) => { if (name !== w.name && now - seen.at < 400 && seen.m.walking) others++; });
    return others < 2;
  }

  /* His points as a road: s is how far along it he is, in pixels. */
  function road(m) {
    if (m.marks) return m.marks;
    const marks = [0];
    for (let i = 1; i < m.points.length; i++) marks.push(marks[i - 1] + Math.hypot(m.points[i][0] - m.points[i - 1][0], m.points[i][1] - m.points[i - 1][1]));
    return (m.marks = marks);
  }
  function onRoad(m, s) {
    const marks = road(m); let i = 1;
    while (i < marks.length - 1 && s > marks[i]) i++;
    const a = m.points[i - 1], b = m.points[i], k = clamp((s - marks[i - 1]) / (marks[i] - marks[i - 1] || 1), 0, 1);
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  }
  // Moves him along towards m.goal. Returns true when he is there.
  function along(w, m, who, step) {
    const left = m.goal - m.s, s = Math.min(Math.abs(left), step), was = m.x;
    m.s += Math.sign(left) * s;
    [m.x, m.y] = onRoad(m, m.s);
    m.dx = (m.dx || 0) * 0.8 + (m.x - was); if (Math.abs(m.dx) > 0.6) m.flip = (m.dx > 0 ? 1 : -1) * who.face[m.shape];
    return Math.abs(m.goal - m.s) < 0.5;
  }
  // The place on his road nearest to Booha that still leaves the gap. He
  // changes his mind only for a real difference, so he never dithers.
  function chase(m, who, dt, booha) {
    m.look -= dt; if (m.look > 0) return; m.look = 0.35;
    const end = road(m)[m.points.length - 1];
    const cost = s => { const p = onRoad(m, s), d = Math.hypot(p[0] - booha.x, p[1] - booha.y); return d < who.gap ? 900 + who.gap - d : d; };
    let best = m.goal, low = cost(m.goal) - 24;
    for (let s = 0; s <= end; s += 14) { const c = cost(s) + Math.abs(s - m.s) * 0.02; if (c < low) { low = c; best = s; } }
    m.goal = best;
  }

  const face = (w, m, who, dx) => { if (Math.abs(dx) > 4) m.flip = (dx > 0 ? 1 : -1) * who.face[m.shape]; };

  // One step along the loop. Returns true on arrival.
  function walk(m, speed, dt) {
    const to = m.points[m.i], dx = to[0] - m.x, dy = to[1] - m.y, d = Math.hypot(dx, dy), s = speed * dt;
    if (d <= Math.max(s, 1)) { m.x = to[0]; m.y = to[1]; return true; }
    m.x += dx / d * s; m.y += dy / d * s;
    return false;
  }
  function setOff(w, m, who) {
    m.i = (m.i + 1) % m.points.length; m.walking = true; m.from = [m.x, m.y];
    face(w, m, who, m.points[m.i][0] - m.x);
  }
  // Rest, then walk to the next point. He waits a little when Booha comes
  // close, who may want to talk, then goes on.
  function stroll(w, m, who, dt, booha, near, speed, now) {
    m.met = near < 130 ? (m.met || 0) + dt : 0;
    const waiting = near < 130 && m.met < POLITE;
    if (m.walking) {
      if (waiting && who.style !== 'float') { m.go += (0 - m.go) * Math.min(1, dt * 5); return; }
      m.go += (1 - m.go) * Math.min(1, dt * 3);
      if (walk(m, speed * m.go, dt)) { m.walking = false; m.wait = between(who.rest); m.rested = m.wait; }
      return;
    }
    m.go += (0 - m.go) * Math.min(1, dt * 5);
    if (near < 260 && who.style !== 'slither') face(w, m, who, booha.x - m.x);
    if (!waiting) m.wait -= dt;
    if (m.wait <= 0) { if (mayGo(w, now)) setOff(w, m, who); else m.wait = 0.8; }
  }

  const STYLES = {
    // Robert: side to side, then he stops to look at his watch.
    // Uhibon the same, quicker: he stops by each way out and looks for a clue.
    waddle(w, m, who, dt, booha, near, now) {
      stroll(w, m, who, dt, booha, near, who.speed, now);
      m.t += dt * m.go;
      const beat = Math.sin(m.t * (who.beat || 5.2));
      m.lift = Math.abs(beat) * (who.bob || 6) * m.go; m.tilt = beat * (who.sway || 0.07) * m.go;
      const looking = !m.walking && m.rested && m.wait < m.rested - 0.7 && m.wait > 0.6;
      m.shape = looking ? 1 : 0;
    },
    // Jamariko never gets up. He pushes himself along on his bottom.
    scoot(w, m, who, dt, booha, near, now) {
      const push = Math.max(0, Math.sin(m.t * 5));
      stroll(w, m, who, dt, booha, near, who.speed * push * 2.6, now);
      m.t += dt * m.go;
      const rock = Math.sin(m.t * 5) * m.go;
      m.tilt = rock * 0.05 * -m.flip * who.face[m.shape]; m.tall = 1 - rock * 0.05; m.wide = 1 + rock * 0.04;
    },
    // Tom Katsu's balloon lifts him off his feet and sets him down again.
    float(w, m, who, dt, booha, near, now) {
      stroll(w, m, who, dt, booha, near, who.speed, now);
      m.t += dt;
      let up = 0;
      if (m.walking) {
        const to = m.points[m.i], done = Math.hypot(m.x - m.from[0], m.y - m.from[1]), left = Math.hypot(to[0] - m.x, to[1] - m.y);
        const p = clamp(Math.min(done / 26, left / 34), 0, 1); up = p * p * (3 - 2 * p);
      }
      m.lift += (30 * up + 4 * up * Math.sin(m.t * 2.2) - m.lift) * Math.min(1, dt * 6);
      m.tilt = Math.sin(m.t * 1.9) * 0.10 * clamp(m.lift / 30, 0, 1);
    },
    // Shoganai has no feet. He slides, and leaves a little of himself behind.
    glide(w, m, who, dt, booha, near, now) {
      const to = m.points[m.i], dx = to[0] - m.x, dy = to[1] - m.y, d = Math.hypot(dx, dy) || 1;
      if (d < 26) m.i = (m.i + 1) % m.points.length;
      const speed = who.speed * clamp((near - 90) / 110, 0, 1), ease = Math.min(1, dt * 1.1);
      m.vx += (dx / d * speed - m.vx) * ease; m.vy += (dy / d * speed - m.vy) * ease;
      m.x += m.vx * dt; m.y += m.vy * dt; m.t += dt;
      if (Math.abs(m.vx) > 7) face(w, m, who, m.vx * 9);
      m.lean = -m.vx * 0.004; m.tall = 1 + Math.sin(m.t * 1.3) * 0.012;
      if (m.puffs.length < (low ? 5 : 14) && Math.random() < dt * 7) {
        m.puffs.push({ x: m.x + (Math.random() - 0.5) * w.size * 0.6, y: m.y - Math.random() * w.size * 0.9, r: 9 + Math.random() * 11, t: now });
      }
    },
    // Mouhitome only moves behind Booha's back. Nobody sees him do it.
    unseen(w, m, who, dt, booha, near, now) {
      const dx = m.x - booha.x, dy = m.y - booha.y;
      const seen = (dx * booha.fx + dy * booha.fy) / (near || 1) > 0.1;
      if (seen) { m.wait = Math.max(m.wait, 0.5); return; }
      m.wait -= dt;
      if (m.wait > 0) return;
      m.wait = between(who.rest);
      // The next point along, whichever way brings him closer.
      let best = -1, bestD = near;
      for (const i of [m.i - 1, m.i, m.i + 1]) {
        const p = m.points[i]; if (!p) continue;
        const d = Math.hypot(p[0] - booha.x, p[1] - booha.y);
        if (d < bestD - 12 && d > 165 && Math.hypot(p[0] - m.x, p[1] - m.y) > 1) { best = i; bestD = d; }
      }
      if (best < 0) return;
      const to = m.points[best], d = Math.hypot(to[0] - m.x, to[1] - m.y), s = Math.min(d, 78);
      m.x += (to[0] - m.x) / d * s; m.y += (to[1] - m.y) / d * s;
      if (s === d) m.i = best;
      face(w, m, who, booha.x - m.x); m.hopAt = now;
    },
    // Gorogui winds along the ground, and rises when Booha comes near.
    slither(w, m, who, dt, booha, near, now) {
      stroll(w, m, who, dt, booha, near, who.speed, now);
      m.rear += ((near < 210 ? 1 : 0) - m.rear) * Math.min(1, dt * 2.6);
      m.t += dt * (0.5 + m.go);
      m.lean = Math.sin(m.t * 2.3) * (0.05 + 0.07 * m.go); m.tall = 1 + 0.11 * m.rear + Math.sin(m.t * 1.7) * 0.012; m.wide = 1 + 0.05 * m.rear;
    },
    // Ichi hops up to Booha and leans in. Amekuro follows and never stops
    // talking. Snakuma follows too, so slowly that nobody hears him.
    follow(w, m, who, dt, booha, near, now) {
      if (m.wait > 0) m.wait -= dt; else chase(m, who, dt, booha);
      const away = Math.abs(m.goal - m.s) > 0.5;
      if (away && !m.walking) m.walking = mayGo(w, now);
      if (!away) m.walking = false;
      m.go += ((m.walking ? 1 : 0) - m.go) * Math.min(1, dt * 7);
      m.t += dt;
      const beat = Math.sin(m.t * who.beat), air = Math.abs(beat);
      if (m.walking) along(w, m, who, who.speed * dt * (who.hop ? 0.35 + air : 0.7 + 0.5 * beat));
      else face(w, m, who, booha.x - m.x);
      m.lift = air * who.hop * m.go; m.tall = 1 + (air - 0.5) * (who.hop ? 0.07 : 0) * m.go;
      m.tilt = beat * (who.hop ? 0.04 : 0.022) * m.go;
      const close = (1 - m.go) * (near < who.gap + 60 ? 1 : 0);
      if (who.idle === 'lean') m.lean += (-0.16 * Math.sign(booha.x - m.x) * m.flip * close - m.lean) * Math.min(1, dt * 5);
      if (who.idle === 'show' && m.go < 0.2 && close) {      // Ni turns, so his spots are seen from both sides
        const side = Math.floor(m.t / 1.1) % 2 ? 1 : -1; m.lift += Math.max(0, 1 - (m.t % 1.1) / 0.3) * 9 * Math.sin(Math.min(1, (m.t % 1.1) / 0.3) * Math.PI); m.flip = side;
      }
      if (who.idle === 'chatter') { m.tall += Math.max(0, Math.sin(m.t * 13)) * Math.max(0, Math.sin(m.t * 1.7)) * 0.05 * (1 - m.go); m.tilt += Math.sin(m.t * 3.1) * 0.035 * (1 - m.go); }
    },
    // Sumiyo comes only while Booha looks away, and stops beside him.
    creep(w, m, who, dt, booha, near) {
      const seen = ((m.x - booha.x) * booha.fx + (m.y - booha.y) * booha.fy) / (near || 1) > 0.1;
      if (seen) { m.walking = false; m.look = 0.6; return; }
      if (m.wait > 0) m.wait -= dt; else chase(m, who, dt, booha);
      m.walking = Math.abs(m.goal - m.s) > 0.5;
      if (!m.walking) { face(w, m, who, booha.x - m.x); return; }
      m.t += dt; along(w, m, who, who.speed * dt); m.tilt = Math.sin(m.t * 2.6) * 0.03;
    },
    // Denoying hops over with something to say, hops back, and begins again.
    again(w, m, who, dt, booha, near, now) {
      if (m.walking) {
        m.t += dt; const air = Math.abs(Math.sin(m.t * 8));
        m.lift = air * 11; m.tall = 1 + (air - 0.5) * 0.06;
        if (along(w, m, who, who.speed * dt * (0.4 + air))) { m.walking = false; m.wait = between(who.rest); m.lift = 0; m.tall = 1; }
        return;
      }
      m.wait -= dt; m.t += dt;
      m.tall = 1 + Math.max(0, Math.sin(m.t * 11)) * 0.045;
      if (m.wait > 0) return;
      if (!mayGo(w, now)) { m.wait = 0.8; return; }
      m.goal = m.s > 1 ? 0 : road(m)[m.points.length - 1]; m.walking = true; m.tall = 1;
    },
    // Kara Ageha: little steps, then two looks into her bag.
    peck(w, m, who, dt, booha, near, now) {
      stroll(w, m, who, dt, booha, near, who.speed, now);
      m.t += dt * m.go;
      m.lift = Math.abs(Math.sin(m.t * 11)) * 3 * m.go;
      const since = m.rested && !m.walking ? m.rested - m.wait - 0.6 : -1, nod = since > 0 && since < 1.8 ? Math.sin(since / 0.9 * Math.PI) ** 2 : 0;
      const way = m.flip * who.face[m.shape];
      m.tilt = way * (nod * 0.24 + Math.sin(m.t * 11) * 0.05 * m.go); m.tall = 1 - nod * 0.05;
    },
    // Jinguru Kan wanders far, and her bell says where she is.
    trot(w, m, who, dt, booha, near, now) {
      const was = m.walking;
      stroll(w, m, who, dt, booha, near, who.speed, now);
      m.t += dt * m.go;
      m.lift = Math.abs(Math.sin(m.t * 7)) * 4 * m.go; m.tilt = Math.sin(m.t * 7) * 0.03 * m.go;
      if (m.walking && (!was || now - (m.rang || 0) > 2600)) { m.rang = now; if (window.KarasukiMusic) window.KarasukiMusic.sound('bell'); }
    },
    // Jacki is never seen moving. He is gone for a moment, then he isn't there.
    // Whistler sinks into the ground instead, and whistles where he comes up.
    vanish(w, m, who, dt, booha, near) {
      if (who.sink) m.sink = clamp(m.sink + (m.out ? dt / 0.55 : -dt / 0.35), 0, 1);
      if (m.out) {
        m.alpha -= dt / 0.5;
        if (m.alpha > -0.8) return;
        const at = m.i; do { m.i = Math.floor(Math.random() * m.points.length); } while (m.i === at && m.points.length > 1);
        [m.x, m.y] = m.points[m.i]; m.out = false; m.alpha = 0; face(w, m, who, booha.x - m.x);
        if (who.sink && window.KarasukiMusic) window.KarasukiMusic.sound('whistle');
        return;
      }
      m.alpha = Math.min(1, m.alpha + dt / 0.7);
      if (near < 150) { m.wait = Math.max(m.wait, 2); return; }
      m.wait -= dt; if (m.wait <= 0) { m.out = true; m.wait = between(who.rest); }
    },
    // Tanoshiika dances while Booha moves, and stops when the fun stops.
    dance(w, m, who, dt, booha, near, now) {
      m.fun = booha.moved ? 1.3 : Math.max(0, m.fun - dt);
      if (m.fun > 0 && !m.walking && mayGo(w, now)) { m.walking = true; m.i = (m.i + 1) % m.points.length; }
      const turn = Math.floor(m.t * 6 / Math.PI);
      if (m.walking) {
        m.t += dt; const air = Math.abs(Math.sin(m.t * 6));
        if (walk(m, who.speed * air, dt)) m.i = (m.i + 1) % m.points.length;
        m.lift = air * 21; m.tilt = Math.sin(m.t * 6) * 0.11; m.tall = 1 + (air - 0.5) * 0.09;
        const landed = Math.floor(m.t * 6 / Math.PI) !== turn;
        if (landed) { if (m.fun <= 0) m.walking = false; else if (Math.floor(m.t * 6 / Math.PI) % 2) m.flip = -m.flip; }
        return;
      }
      m.lift = 0; m.tilt = 0; m.tall = 1;
      if (near < 260) face(w, m, who, booha.x - m.x);
    },
    // San shakes, races to the other side on his roots, then goes very still.
    dash(w, m, who, dt, booha, near, now) {
      if (m.walking) {
        m.t += dt; const beat = Math.sin(m.t * 17);
        m.lift = Math.abs(beat) * 9; m.tilt = beat * 0.13; m.lean = 0;
        const end = Math.min(1, Math.abs(m.goal - m.s) / 70 + 0.25);
        if (along(w, m, who, who.speed * end * dt)) { m.walking = false; m.wait = between(who.rest); m.lift = 0; m.tilt = 0; }
        return;
      }
      m.wait -= dt; m.t += dt;
      m.tilt = m.wait < 0.55 ? Math.sin(m.t * 60) * 0.03 : 0;
      if (m.wait > 0) return;
      if (!mayGo(w, now)) { m.wait = 1; return; }
      m.goal = m.s > 1 ? 0 : road(m)[m.points.length - 1]; m.walking = true;
    },
    // Mister Happy stays, turns to Booha, and bows once when he comes.
    bow(w, m, who, dt, booha, near) {
      if (near < 420) face(w, m, who, booha.x - m.x);
      m.t += dt;
      if (near > 330) m.met = 0; else if (near < 240 && !m.met) { m.met = 1; m.bow = 0; }
      if (m.bow != null) { m.bow += dt / 1.9; if (m.bow >= 1) m.bow = null; }
      const low = m.bow == null ? 0 : Math.sin(m.bow * Math.PI) ** 2;
      m.tilt = m.flip * who.face[m.shape] * low * 0.13; m.tall = 1 - low * 0.11 + Math.sin(m.t * 1.5) * 0.006;
    },
    // Oboteruyo stays, and stretches up to hear when Booha is near.
    listen(w, m, who, dt, booha, near) {
      m.t += dt; m.rear += ((near < 250 ? 1 : 0) - m.rear) * Math.min(1, dt * 6);
      m.tall = 0.97 + 0.16 * m.rear + Math.sin(m.t * 1.6) * 0.007; m.wide = 1.02 - 0.05 * m.rear;
      m.wait -= dt;
      if (near < 420) face(w, m, who, booha.x - m.x);
      else if (m.wait <= 0) { m.flip = -m.flip; m.wait = 1.2 + Math.random() * 3.5; }
    },
    // Jeffrey waddles off when Booha comes close, then looks back.
    shy(w, m, who, dt, booha, near, now) {
      if (!m.walking) {
        face(w, m, who, booha.x - m.x); m.go += (0 - m.go) * Math.min(1, dt * 6);
        m.wait -= dt;
        if (near < 150 && m.wait <= 0 && mayGo(w, now)) {
          let best = m.s, far = near + 60;
          for (let s = 0, end = road(m)[m.points.length - 1]; s <= end; s += 20) { const p = onRoad(m, s), d = Math.hypot(p[0] - booha.x, p[1] - booha.y); if (d > far) { far = d; best = s; } }
          if (best !== m.s) { m.goal = best; m.walking = true; } else m.wait = 1;
        }
      } else {
        m.go += (1 - m.go) * Math.min(1, dt * 5);
        if (along(w, m, who, who.speed * m.go * dt)) { m.walking = false; m.wait = 2.5; }
      }
      m.t += dt * m.go; const beat = Math.sin(m.t * 6.5);
      m.lift = Math.abs(beat) * 6 * m.go; m.tilt = beat * 0.075 * m.go;
    },
    // Johnny slumps, and turns his back on anyone who comes.
    bored(w, m, who, dt, booha, near) {
      m.t += dt; m.rear += ((near < 240 ? 1 : 0) - m.rear) * Math.min(1, dt * 1.6);
      if (near < 240) face(w, m, who, m.x - booha.x);
      m.tall = 1 - 0.07 * m.rear + Math.sin(m.t * 1.1) * 0.010; m.wide = 1 + 0.035 * m.rear;
    },
    // Nulvane flickers. For a moment there are three, and then one again,
    // which may not be the one that was there before.
    flicker(w, m, who, dt) {
      m.t += dt; m.wait -= dt;
      if (m.wait > 0) { m.alpha = Math.sin(m.t * 31) * Math.sin(m.t * 7.3) > 0.86 ? 0.45 : 1; m.ghosts = []; return; }
      if (m.wait < -1.5) { m.i = Math.floor(Math.random() * m.points.length); [m.x, m.y] = m.points[m.i]; m.wait = between(who.rest); m.ghosts = []; m.alpha = 1; return; }
      const strong = Math.sin(clamp(-m.wait / 1.5, 0, 1) * Math.PI), jump = n => (Math.sin(m.t * 38 + n * 2.1) > -0.2 ? 1 : 0.3);
      m.alpha = 1 - 0.45 * strong * jump(0);
      m.ghosts = m.points.filter(p => Math.hypot(p[0] - m.x, p[1] - m.y) > 5).map((p, n) => ({ x: p[0], y: p[1], alpha: 0.6 * strong * jump(n + 1) }));
    },
    // Yukan never turns round. Sometimes there are more of them behind.
    rule(w, m, who, dt, booha, near) {
      m.t += dt; m.wait -= dt;
      const many = near < 230 || m.wait < 0; if (m.wait < -4) m.wait = between(who.rest);
      m.rear += ((many ? 1 : 0) - m.rear) * Math.min(1, dt * 0.9);
      m.tall = 1 - Math.pow(Math.max(0, Math.sin(m.t * 0.9)), 6) * 0.06;      // the same small bow, for no reason
      m.ghosts = m.rear < 0.02 ? [] : BEHIND.slice(0, low ? 2 : 4).map((p, n) => ({ x: m.x + p[0], y: m.y + p[1], alpha: (n < 2 ? 0.46 : 0.26) * m.rear }));
    },
    // Woozlebock flies over and lands beside Booha when he has gone quiet.
    fly(w, m, who, dt, booha, near, now) {
      m.quiet = booha.moved ? 0 : m.quiet + dt;
      if (m.walking) {
        const to = m.points[m.i], done = Math.hypot(m.x - m.from[0], m.y - m.from[1]), left = Math.hypot(to[0] - m.x, to[1] - m.y), k = done / (done + left || 1);
        m.t += dt;
        m.lift = Math.sin(k * Math.PI) * Math.min(80, (done + left) * 0.35) + Math.abs(Math.sin(m.t * 15)) * 5; m.wide = 1 + Math.sin(m.t * 30) * 0.045; m.tilt = Math.sin(m.t * 5) * 0.05;
        if (walk(m, who.speed * (0.5 + Math.sin(k * Math.PI)), dt)) { m.walking = false; m.wait = between(who.rest); m.lift = 0; m.wide = 1; m.tilt = 0; }
        return;
      }
      m.wait -= dt; m.t += dt; m.tall = 1 + Math.sin(m.t * 1.8) * 0.010;
      if (near < 320) face(w, m, who, booha.x - m.x);
      if (m.wait > 0 || m.quiet < 2.5) return;
      let best = m.i, low = Math.max(near, 90) - 40;
      m.points.forEach((p, n) => { const d = Math.hypot(p[0] - booha.x, p[1] - booha.y); if (d > 85 && d < low) { low = d; best = n; } });
      if (best === m.i || !mayGo(w, now)) return;
      m.i = best; m.from = [m.x, m.y]; m.walking = true; face(w, m, who, m.points[best][0] - m.x);
    },
    // Mimasayuki's closed eyes are always towards Booha.
    watch(w, m, who, dt, booha) {
      m.t += dt; if (Math.abs(booha.x - m.x) > 14) face(w, m, who, booha.x - m.x);
      const to = clamp((booha.x - m.x) / 900, -0.05, 0.05); m.tilt += (to - m.tilt) * Math.min(1, dt * 3); m.tall = 1 + Math.sin(m.t * 1.4) * 0.008;
    },
    // Columbus runs for joy, and as often as not the wrong way.
    run(w, m, who, dt, booha, near, now) {
      m.t += dt;
      if (m.walking) {
        const beat = Math.abs(Math.sin(m.t * 10));
        m.lift = beat * 13; m.tilt = Math.sin(m.t * 20) * 0.06; m.shape = 1;
        if (walk(m, who.speed * (0.55 + beat * 0.6), dt)) {
          if (Math.random() < 0.5) { m.i = (m.i + m.way + m.points.length) % m.points.length; face(w, m, who, m.points[m.i][0] - m.x); }
          else { m.walking = false; m.wait = between(who.rest); m.lift = 0; m.tilt = 0; }
        }
        return;
      }
      m.shape = 0; m.wait -= dt * (booha.moved ? 2.5 : 1);
      m.tilt = Math.sin(m.t * 16) * 0.018; m.tall = 1 + Math.abs(Math.sin(m.t * 8)) * 0.02;       // he can hardly sit still
      if (near < 260) face(w, m, who, booha.x - m.x);
      if (m.wait > 0) return;
      if (!mayGo(w, now)) { m.wait = 0.8; return; }
      m.way = Math.random() < 0.5 ? 1 : -1; m.i = (m.i + m.way + m.points.length) % m.points.length; m.walking = true; m.shape = 1; face(w, m, who, m.points[m.i][0] - m.x);
    },
    // October only watches.
    still(w, m, who, dt, booha, near) { m.t += dt; if (near < 500) face(w, m, who, booha.x - m.x); m.tall = 1 + Math.sin(m.t * 1.3) * 0.006; },
    // Poopika scurries, stops, and shows everyone how cute that was.
    scurry(w, m, who, dt, booha, near, now) {
      stroll(w, m, who, dt, booha, near, who.speed, now);
      m.t += dt;
      m.lift = Math.abs(Math.sin(m.t * 15)) * 4 * m.go;
      const since = !m.walking && m.rested ? m.rested - m.wait : 9, show = since < 1.5 ? Math.sin(since / 1.5 * Math.PI) : 0;
      m.tilt = Math.sin(m.t * 15) * 0.05 * m.go + Math.sin(since * 13) * 0.10 * show; m.tall = 1 + 0.10 * show; m.wide = 1 + 0.05 * show;
    },
    // Chillicothe walks towards October, stops short, and walks back.
    friend(w, m, who, dt, booha, near, now) {
      m.go += ((m.walking ? 1 : 0) - m.go) * Math.min(1, dt * 3);
      if (m.walking) { if (along(w, m, who, who.speed * m.go * dt)) { m.walking = false; m.wait = m.goal > 0 ? 4.5 : between(who.rest); } }
      else {
        m.wait -= dt; if (m.s > 1) m.flip = who.face[m.shape]; else if (near < 260) face(w, m, who, booha.x - m.x);
        if (m.wait <= 0) { if (mayGo(w, now)) { m.goal = m.s > 1 ? 0 : road(m)[m.points.length - 1]; m.walking = true; } else m.wait = 1; }
      }
      m.t += dt; const beat = Math.sin(m.t * 3.6);
      m.lift = Math.abs(beat) * 4 * m.go; m.tilt = beat * 0.035 * m.go;
      const low = !m.walking && m.s > 1 && m.wait < 2 ? 0.045 : 0; m.tall += (1 - low - m.tall) * Math.min(1, dt * 2);
    },
    // Takachika keeps looking behind him.
    nervous(w, m, who, dt) {
      m.t += dt; m.wait -= dt;
      if (m.wait <= 0) { m.flip = -m.flip; m.jolt = 1; m.wait = m.quick ? 1.6 + Math.random() * 3 : 0.45; m.quick = !m.quick; }
      m.jolt = Math.max(0, (m.jolt || 0) - dt * 4); m.tall = 1 - m.jolt * 0.035 + Math.sin(m.t * 3.4) * 0.006;
    },
    // Pugoo breathes. The room is quieter for it.
    sleep(w, m, who, dt) { m.t += dt; const breath = Math.sin(m.t * 1.05); m.tall = 1 + breath * 0.022; m.wide = 1 + breath * 0.008; },
    // Ena turns to follow Booha, and shakes with laughter when he is close.
    laugh(w, m, who, dt, booha, near) {
      m.t += dt; if (Math.abs(booha.x - m.x) > 14) face(w, m, who, booha.x - m.x);
      m.rear += ((near < 230 ? 1 : 0) - m.rear) * Math.min(1, dt * 4);
      const burst = Math.max(0, Math.sin(m.t * 1.7) + 0.55) * m.rear, shake = Math.sin(m.t * 27);
      m.tilt = shake * 0.016 * burst - m.flip * 0.05 * m.rear * Math.max(0, Math.sin(m.t * 1.7)); m.tall = 1 + Math.abs(shake) * 0.022 * burst + Math.sin(m.t * 1.3) * 0.006;
    },
    // Jubei works the same short line and does not rest.
    work(w, m, who, dt) {
      const end = road(m)[m.points.length - 1]; m.t += dt;
      const dig = Math.pow(Math.max(0, Math.sin(m.t * 2.4)), 3);
      m.walking = true;
      if (along(w, m, who, who.speed * (1 - dig) * dt)) m.goal = m.s > 1 ? 0 : end;
      m.tilt = m.flip * who.face[m.shape] * dig * 0.17; m.tall = 1 - dig * 0.05; m.lift = Math.abs(Math.sin(m.t * 4.8)) * 2 * (1 - dig);
    },
    // Mikachan slips into the dark when Booha comes, and returns closer.
    shadow(w, m, who, dt, booha, near) {
      m.t += dt; m.tilt = Math.sin(m.t * 0.9) * 0.03;
      if (m.out) {
        m.alpha -= dt / 0.6; if (m.alpha > -1.3) return;
        let best = -1, low = Infinity;
        m.points.forEach((p, n) => { const d = Math.hypot(p[0] - booha.x, p[1] - booha.y); if (n !== m.i && d > 120 && d < low && !(Math.abs(p[0] - booha.x) < 80 && booha.y < p[1] && booha.y > p[1] - w.size * 2.6)) { low = d; best = n; } });
        if (best >= 0) { m.i = best; [m.x, m.y] = m.points[best]; }
        m.out = false; m.alpha = 0; m.wait = between(who.rest); face(w, m, who, booha.x - m.x);
        return;
      }
      m.alpha = Math.min(1, m.alpha + dt / 1.4); m.wait -= dt;
      if (near < 300 && Math.abs(booha.x - m.x) > 14) face(w, m, who, booha.x - m.x);
      if (m.wait <= 0 && near < 230) m.out = true;
    },
  };

  // Ease every sway back to standing, for a Wanderer who has been spoken to.
  function settle(m, dt) {
    const k = Math.min(1, dt * 6);
    m.go -= m.go * k; m.lift -= m.lift * k; m.tilt -= m.tilt * k; m.lean -= m.lean * k; m.vx -= m.vx * k; m.vy -= m.vy * k;
    m.tall += (1 - m.tall) * k; m.wide += (1 - m.wide) * k; m.rear -= m.rear * k;
  }

  // The picture he shows now: Robert changes between walking and his watch.
  function dress(w, m, who) {
    w.act = null;
    if (!who.stop) return;
    if (m.shape === mapPose(w)) return;
    let img = w.images[0];
    if (m.shape === 1) {
      img = m.stop;
    }
    if (ready(img)) w.act = img; else m.shape = mapPose(w);
  }

  // Won this week ('plain'), he walks again like everyone else.
  const holdsCard = w => !!w.cardHost && w.cardMode !== 'plain';

  /* env: { booha: {x, y}, speaking: name or null }. Returns true for a mover. */
  const seenAt = { x: null, y: null, fx: 0, fy: -1 };
  function tick(w, now, dt, env) {
    const who = PEOPLE[w.name], kit = drawKit();
    if (!who || holdsCard(w) || w.away || !kit || calm()) return false;
    const base = kit.intendedImage(w);
    if (!w.move) {
      if (!w.revealDone || !ready(base)) return false;
      w.move = begin(w, who, base);
      if (who.stop) { w.move.stop = new Image(); w.move.stop.src = DIR + who.stop; }
    }
    const m = w.move, booha = env.booha;
    if (room.id !== w.roomId) { room.id = w.roomId; room.list.clear(); }
    room.list.set(w.name, { m, at: now });
    if (seenAt.x === null) { seenAt.x = booha.x; seenAt.y = booha.y; }
    const bx = booha.x - seenAt.x, by = booha.y - seenAt.y, bd = Math.hypot(bx, by);
    // Past 200 px is a new room, not a step.
    if (bd > 200) { seenAt.x = booha.x; seenAt.y = booha.y; }
    else if (bd > 6) { seenAt.fx = bx / bd; seenAt.fy = by / bd; seenAt.x = booha.x; seenAt.y = booha.y; }
    const moved = Math.hypot(booha.x - (seenAt.lx || 0), booha.y - (seenAt.ly || 0));
    if (moved > 0.6) { seenAt.lx = booha.x; seenAt.ly = booha.y; if (moved < 200) seenAt.at = now; }
    const step = Math.min(0.05, Math.max(0, dt)), near = Math.hypot(booha.x - m.x, booha.y - m.y);
    if (env.speaking === w.name) { m.wait = Math.max(m.wait, TALK_REST); m.walking = false; m.out = false; m.alpha = 1; m.sink = 0; m.ghosts = []; if (who.stop) m.shape = mapPose(w); m.still = now + TALK_REST * 1000; }
    if (now < (m.still || 0)) { settle(m, step); if (env.speaking === w.name) face(w, m, who, booha.x - m.x); }
    else STYLES[who.style](w, m, who, step, { x: booha.x, y: booha.y, fx: seenAt.fx, fy: seenAt.fy, moved: now - (seenAt.at || -1e9) < 120 }, near, now);
    m.puffs = m.puffs.filter(p => now - p.t < 2200);
    dress(w, m, who);
    place(w, m, who);
    return true;
  }

  // Feet to the picture's centre, which is what the rest of the page uses.
  function place(w, m, who) {
    const img = drawKit().intendedImage(w); if (!ready(img)) return;
    const h = drawnHeight(img, w.size);
    w.moveK = sizeAt(m.y, m.homeY);
    w.rx = m.x; w.ry = m.y - m.lift - h / 2 + (1 - who.foot[m.shape]) * h * poseScale(w) * w.moveK;
  }

  // A refresh in the same room makes new objects: he stays where he was.
  function carry(from, to) {
    if (!from || !to || !from.move || holdsCard(to)) return;
    ['move', 'moveK', 'rx', 'ry', 'act'].forEach(key => { to[key] = from[key]; });
  }

  // Away from his own spot: doors, games, arrows and the others come first.
  function roaming(w) {
    const m = w && w.move;
    return !!m && Math.hypot(m.x - w.x, m.y - m.homeY) > 8;
  }
  // Half the width of his tap area: his body, and never under a fingertip.
  function tapHalf(w, scale) {
    return w && w.move ? Math.max(44, (w.size || 22) * PEOPLE[w.name].half * scale) : 0;
  }
  // Far to near, so whoever stands lower in the picture is in front.
  function inOrder(list) {
    if (!list.some(w => w.move)) return list;
    const feet = w => (w.move ? w.move.y : w.ry + (w.size || 22) * 0.9);
    return list.slice().sort((a, b) => feet(a) - feet(b));
  }

  // A slow device: less smoke, and two behind Yukan, not four.
  let low = false;
  function quality(isLow) { low = !!isLow; }

  /* ── drawing ── */
  let soft = null;
  function smudge(ctx, rgb, x, y, rx, ry, alpha) {
    if (!soft) soft = {};
    if (!soft[rgb]) {
      const c = soft[rgb] = document.createElement('canvas'); c.width = c.height = 64;
      const g = c.getContext('2d'), f = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      f.addColorStop(0, `rgba(${rgb},1)`); f.addColorStop(0.5, `rgba(${rgb},.45)`); f.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = f; g.fillRect(0, 0, 64, 64);
    }
    ctx.globalAlpha = clamp(alpha, 0, 1); ctx.drawImage(soft[rgb], x - rx, y - ry, rx * 2, ry * 2);
  }
  // The others: Nulvane's possible selves, those behind Yukan. For show only.
  function drawGhosts(ctx, w, m) {
    const img = m.ghosts.length ? drawKit().intendedImage(w) : null; if (!ready(img)) return;
    const who = PEOPLE[w.name], h = drawnHeight(img, w.size) * poseScale(w);
    m.ghosts.slice().sort((a, b) => a.y - b.y).forEach(g => {
      const high = h * sizeAt(g.y, m.homeY), wide = high * img.naturalWidth / img.naturalHeight;
      ctx.globalAlpha = clamp(g.alpha, 0, 1); ctx.drawImage(img, g.x - wide / 2, g.y - high * who.foot[m.shape], wide, high);
    });
  }
  // On the ground, before he is drawn: his shadow, and Shoganai's smoke.
  function drawUnder(ctx, w, now) {
    const m = w.move; if (!m) return;
    const size = w.size * (w.moveK || 1) * PEOPLE[w.name].half * 1.5, up = clamp(m.lift / 60, 0, 0.6);
    ctx.save();
    drawGhosts(ctx, w, m);
    smudge(ctx, '0,0,0', m.x, m.y, size * (1 - up * 0.5), size * 0.24 * (1 - up * 0.5), 0.72 * (1 - up) * clamp(m.alpha, 0, 1) * (1 - m.sink));
    for (const p of m.puffs) {
      const k = clamp((now - p.t) / 2200, 0, 1), r = p.r * (1 + k * 1.6);
      smudge(ctx, '150,155,158', p.x + Math.sin(now / 1000 + p.r) * 6, p.y - k * 46, r, r, 0.24 * (1 - k));
    }
    ctx.restore();
  }
  // Turns the canvas so his picture sways about his feet. Returns his alpha.
  function pose(ctx, w, now) {
    const m = w.move; if (!m) return 1;
    const x = m.x, y = m.y - m.lift;
    if (m.sink > 0) {      // into the ground: only what is above it shows
      const h = w.size * 2 * (w.moveK || 1);
      ctx.beginPath(); ctx.rect(x - h, y - h * 1.4, h * 2, h * 1.4 + 2); ctx.clip(); ctx.translate(0, h * m.sink);
    }
    ctx.translate(x, y); ctx.rotate(m.tilt); ctx.transform(m.flip * m.wide, 0, m.lean, m.tall, 0, 0); ctx.translate(-x, -y);
    return clamp(m.alpha, 0, 1) * (m.hopAt ? clamp((now - m.hopAt) / 150, 0.2, 1) : 1);
  }

  window.KarasukiWandererMoves = Object.freeze({ PEOPLE, PATHS, STAYS, tick, carry, roaming, tapHalf, inOrder, drawUnder, pose, quality, sizeAt, homeFeet });
})();
