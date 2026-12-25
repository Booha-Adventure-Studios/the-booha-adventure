/* ============================================================
   Akiya: stand-in rooms
   js/akiya-standins.js

   Plain drawn rooms (1536 x 1024) so the house can be walked before its
   pictures exist. An opening is drawn wherever the room has an arrow, so
   these also show where a finished picture needs one. Delete this file
   once every room in js/akiya-rooms.js has its `art`.
   ============================================================ */
(function () {
  'use strict';

  const W = 1536, H = 1024;
  const B = { x0: 340, x1: 1196, y0: 170, y1: 620 };           // the back wall
  const SPREAD = 768 / (768 - B.x0);                           // back edge to front edge

  const LOOK = {
    genkan: { wall: '#6b5b47', floor: '#5d5a55', kind: 'stone' },
    roka: { wall: '#6a5d4c', floor: '#6b4a2f', kind: 'planks' },
    chanoma: { wall: '#776648', floor: '#85794a', kind: 'tatami' },
    daidokoro: { wall: '#5e6257', floor: '#5a4a38', kind: 'planks' },
    ofuro: { wall: '#55686b', floor: '#4b5d61', kind: 'tiles' },
    kodomo: { wall: '#75625f', floor: '#80744c', kind: 'tatami' },
    nando: { wall: '#57483a', floor: '#54412f', kind: 'planks' },
    oshiire: { wall: '#5b4a37', floor: '#5c4630', kind: 'planks' },
  };

  function poly(c, points, fill) {
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
    c.fillStyle = fill; c.fill();
  }
  function line(c, x0, y0, x1, y1, color, width) {
    c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1);
    c.strokeStyle = color; c.lineWidth = width; c.stroke();
  }
  function box(c, x, y, w, h, color, depth = 26) {
    poly(c, [[x, y], [x + depth, y - depth], [x + w - depth, y - depth], [x + w, y]], color);
    poly(c, [[x, y], [x + depth, y - depth], [x + w - depth, y - depth], [x + w, y]], 'rgba(255,230,190,.12)');
    c.fillStyle = color; c.fillRect(x, y, w, h);
    const g = c.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, 'rgba(0,0,0,.12)'); g.addColorStop(1, 'rgba(0,0,0,.6)');
    c.fillStyle = g; c.fillRect(x, y, w, h);
    c.fillStyle = 'rgba(0,0,0,.35)';
    c.beginPath(); c.ellipse(x + w / 2, y + h + 4, w * 0.54, 13, 0, 0, Math.PI * 2); c.fill();
  }
  function shoji(c, x, y, w, h, cols, rows, paper) {
    c.fillStyle = '#2a1d13'; c.fillRect(x - 9, y - 9, w + 18, h + 18);
    c.fillStyle = paper; c.fillRect(x, y, w, h);
    for (let i = 1; i < cols; i++) line(c, x + w * i / cols, y, x + w * i / cols, y + h, '#2f2116', i === cols / 2 ? 12 : 4);
    for (let i = 1; i < rows; i++) line(c, x, y + h * i / rows, x + w, y + h * i / rows, '#2f2116', 4);
  }
  function lampCord(c, x, y) {
    line(c, x, 0, x, y - 14, '#120d09', 4);
    c.fillStyle = '#ffe3a6'; c.beginPath(); c.arc(x, y, 15, 0, Math.PI * 2); c.fill();
  }

  function shell(c, look) {
    c.fillStyle = look.wall; c.fillRect(0, 0, W, H);
    poly(c, [[0, 0], [W, 0], [B.x1, B.y0], [B.x0, B.y0]], '#2e2319');
    for (let i = 0; i <= 8; i++) {
      const x = B.x0 + (B.x1 - B.x0) * i / 8;
      line(c, x, B.y0, 768 + (x - 768) * SPREAD, 0, '#1b130d', 9);
    }
    poly(c, [[0, 0], [B.x0, B.y0], [B.x0, B.y1], [0, H]], 'rgba(0,0,0,.34)');
    poly(c, [[W, 0], [B.x1, B.y0], [B.x1, B.y1], [W, H]], 'rgba(0,0,0,.34)');
    poly(c, [[B.x0, B.y1], [B.x1, B.y1], [W, H], [0, H]], look.floor);
    const deep = c.createLinearGradient(0, B.y1, 0, H);
    deep.addColorStop(0, 'rgba(0,0,0,.42)'); deep.addColorStop(0.5, 'rgba(0,0,0,0)');
    poly(c, [[B.x0, B.y1], [B.x1, B.y1], [W, H], [0, H]], deep);
  }

  function floorLines(c, kind) {
    const across = { planks: 14, tatami: 4, tiles: 12, stone: 7 }[kind];
    const down = { planks: 0, tatami: 3, tiles: 8, stone: 4 }[kind];
    const ink = kind === 'tatami' ? '#2f2a18' : 'rgba(15,10,7,.6)';
    const thick = kind === 'tatami' ? 9 : 4;
    for (let i = 0; i <= across; i++) {
      const x = B.x0 + (B.x1 - B.x0) * i / across;
      line(c, x, B.y1, 768 + (x - 768) * SPREAD, H, ink, thick);
    }
    for (let i = 1; i <= down; i++) {
      const y = B.y1 + (H - B.y1) * Math.pow(i / (down + 1), 1.5);
      const half = 428 + (768 - 428) * (y - B.y1) / (H - B.y1);
      line(c, 768 - half, y, 768 + half, y, ink, thick);
    }
  }

  // Old plaster: stains, scratches and grain. Same every time for a room.
  function age(c, seed) {
    let s = seed * 7919 + 13;
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < 26; i++) {
      const x = rnd() * W, y = rnd() * H, r = 40 + rnd() * 170;
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(12,8,5,${0.1 + rnd() * 0.22})`); g.addColorStop(1, 'rgba(12,8,5,0)');
      c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 70; i++) {
      const x = rnd() * W, y = rnd() * H;
      line(c, x, y, x + (rnd() - 0.5) * 30, y + rnd() * 60, `rgba(${rnd() > 0.5 ? '10,7,5' : '210,190,150'},.13)`, 1 + rnd() * 2);
    }
    for (let i = 0; i < 5000; i++) {
      c.fillStyle = rnd() > 0.5 ? 'rgba(0,0,0,.14)' : 'rgba(255,235,200,.06)';
      c.fillRect(rnd() * W, rnd() * H, 2, 2);
    }
  }

  function opening(c, dir) {
    if (dir === 'left' || dir === 'right') {
      const flip = x => (dir === 'left' ? x : W - x);
      poly(c, [[62, 290], [268, 296], [268, 712], [62, 958]].map(([x, y]) => [flip(x), y]), '#20150d');
      poly(c, [[82, 318], [252, 318], [252, 722], [82, 928]].map(([x, y]) => [flip(x), y]), '#040304');
    } else if (dir === 'up') {
      c.fillStyle = '#20150d'; c.fillRect(646, 262, 244, B.y1 - 262);
      c.fillStyle = '#040304'; c.fillRect(664, 280, 208, B.y1 - 280);
    } else {
      poly(c, [[430, 966], [1106, 966], [1150, H], [386, H]], '#1a110a');
      line(c, 430, 966, 1106, 966, '#8a6a45', 6);
    }
  }

  const FURNISH = {
    genkan(c) {
      box(c, 372, 470, 230, 170, '#4a3220');
      for (let i = 0; i < 3; i++) line(c, 384, 512 + i * 40, 590, 512 + i * 40, '#1a110a', 5);
      box(c, 1010, 500, 66, 150, '#5b6468', 12);
      line(c, 1030, 500, 1016, 372, '#1d2a3a', 9); line(c, 1054, 500, 1068, 390, '#40201c', 9);
      c.fillStyle = '#20140e';
      [[470, 742], [524, 750]].forEach(([x, y]) => { c.beginPath(); c.ellipse(x, y, 34, 13, 0.3, 0, Math.PI * 2); c.fill(); });
      lampCord(c, 768, 130);
    },
    roka(c) {
      shoji(c, 378, 262, 226, 330, 4, 5, '#8d98a6');
      shoji(c, 932, 262, 226, 330, 4, 5, '#5d6470');
      poly(c, [[600, 592], [378, 592], [250, 850], [620, 850]], 'rgba(150,175,205,.13)');
    },
    chanoma(c) {
      shoji(c, 910, 250, 256, 340, 4, 5, '#6c727c');
      c.fillStyle = '#d9cfb2'; c.fillRect(424, 246, 96, 220);
      line(c, 472, 280, 466, 430, '#2a2320', 13);
      box(c, 418, 520, 74, 92, '#f2c26c', 10);
      box(c, 560, 748, 420, 50, '#4a2d1b', 60);
      [[600, 796], [916, 796]].forEach(([x, y]) => { c.fillStyle = '#2b190e'; c.fillRect(x, y, 26, 48); });
      c.fillStyle = '#5b2f2a'; c.beginPath(); c.ellipse(470, 846, 98, 28, 0, 0, Math.PI * 2); c.fill();
    },
    daidokoro(c) {
      shoji(c, 610, 236, 316, 180, 4, 2, '#4f6076');
      box(c, 366, 494, 800, 160, '#6a6f6b', 30);
      c.fillStyle = '#1d2224'; c.fillRect(640, 474, 250, 16);
      line(c, 764, 470, 764, 424, '#9aa3a5', 9); line(c, 764, 426, 806, 438, '#9aa3a5', 9);
      line(c, 372, 300, 580, 300, '#2b1d12', 13);
      [[400, 48], [456, 66], [520, 40]].forEach(([x, h]) => { c.fillStyle = '#7b5c43'; c.fillRect(x, 294 - h, 42, h); });
      box(c, 1010, 300, 150, 190, '#7d8178', 14);
      c.fillStyle = '#e4efe2'; c.fillRect(600, 100, 336, 18);
    },
    ofuro(c) {
      for (let i = 1; i < 12; i++) line(c, B.x0 + i * 71, B.y0, B.x0 + i * 71, B.y1, 'rgba(10,18,20,.35)', 3);
      for (let i = 1; i < 7; i++) line(c, B.x0, B.y0 + i * 64, B.x1, B.y0 + i * 64, 'rgba(10,18,20,.35)', 3);
      box(c, 930, 610, 370, 190, '#7a5a3a', 70);
      poly(c, [[968, 598], [1008, 556], [1222, 556], [1262, 598]], '#0d1a1f');
      c.fillStyle = '#1f1610'; c.fillRect(420, 268, 176, 236);
      const g = c.createLinearGradient(430, 278, 590, 494);
      g.addColorStop(0, '#8fa3a8'); g.addColorStop(1, '#2c3a40');
      c.fillStyle = g; c.fillRect(432, 280, 152, 212);
      box(c, 560, 770, 104, 58, '#8a6a45', 16);
      lampCord(c, 1080, 200);
    },
    kodomo(c) {
      shoji(c, 606, 250, 324, 230, 4, 3, '#59637a');
      box(c, 372, 662, 380, 74, '#a99b92', 62);
      c.fillStyle = '#d8cfc2'; c.beginPath(); c.ellipse(470, 622, 74, 22, 0, 0, Math.PI * 2); c.fill();
      box(c, 1010, 600, 160, 96, '#7c4030', 24);
      c.fillStyle = '#ffd98a'; c.beginPath(); c.arc(1090, 560, 24, 0, Math.PI * 2); c.fill();
      line(c, 960, 330, 1176, 330, '#2b1d12', 12);
      [990, 1056, 1122].forEach((x, i) => {
        c.fillStyle = ['#8a3f45', '#3f5a6a', '#7d7440'][i]; c.fillRect(x, 278, 34, 46);
        c.fillStyle = '#d9c3a5'; c.beginPath(); c.arc(x + 17, 264, 17, 0, Math.PI * 2); c.fill();
      });
    },
    nando(c) {
      [280, 392, 504].forEach(y => line(c, 356, y, 1180, y, '#24170d', 16));
      [[380, 82, 70], [480, 120, 58], [640, 70, 84], [760, 130, 62], [930, 96, 76], [1060, 100, 60]].forEach(([x, w, h], i) => {
        const y = [272, 384, 496][i % 3];
        c.fillStyle = ['#6d5335', '#4f4a40', '#6b3b2c'][i % 3]; c.fillRect(x, y - h, w, h);
        const y2 = [384, 496, 272][i % 3];
        c.fillStyle = ['#5a4a35', '#3f3b34', '#735a3b'][i % 3]; c.fillRect(x + 14, y2 - h * 0.8, w * 0.8, h * 0.8);
      });
      box(c, 1010, 690, 250, 150, '#5f4327', 40);
      box(c, 470, 620, 170, 96, '#4b3a26', 26);
      lampCord(c, 840, 190);
    },
    oshiire(c) {
      line(c, B.x0, 400, B.x1, 400, '#22160d', 26);
      [['#8f8678', 344], ['#6d7478', 300], ['#8a7368', 258]].forEach(([color, y]) => {
        c.fillStyle = color; c.beginPath(); c.roundRect ? c.roundRect(430, y, 460, 44, 20) : c.rect(430, y, 460, 44); c.fill();
      });
      box(c, 900, 500, 220, 130, '#5a4128', 24);
      c.fillStyle = '#e8dcc0'; c.fillRect(508, 712, 24, 48);
      c.fillStyle = '#ffcf70'; c.beginPath(); c.ellipse(520, 696, 8, 17, 0, 0, Math.PI * 2); c.fill();
    },
  };

  function paint(id, room) {
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const c = canvas.getContext('2d');
    const look = LOOK[id];
    shell(c, look);
    floorLines(c, look.kind);
    FURNISH[id](c);
    age(c, Object.keys(LOOK).indexOf(id) + 1);
    room.exits.forEach(exit => opening(c, exit.dir));
    return canvas;
  }

  window.BoohaAkiyaStandins = { paint };
})();
