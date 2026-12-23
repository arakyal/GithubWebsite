// Arakyal — "Enter Church": a top-down pixel-art walk through a chapel modelled
// on Khor Virap. Everything is drawn in code; the only image is the vine-cross emblem.
(function () {
  'use strict';

  // The scene is laid out in logical pixels: 240 wide, north wall on top, door at the bottom
  var VW = 240, SCENE_H = 328;
  var GOLD = '#c9a45a', BRIGHT_GOLD = '#f2c14e', SKIN = '#e6bf96';
  // December to February the plain, the hill and Ararat are under snow, and it snows outside
  var WINTER = (function (m) { return m === 11 || m < 2; })(new Date().getMonth());
  var SNOW = '#f4f7fb', SNOW_SHADE = '#cdd7e3';

  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  var bg = document.createElement('canvas');     // walls, floor and altar, drawn once
  var dark = document.createElement('canvas');   // shadow layer with holes cut for lights
  var K = 0, scale = 3, viewH = 200, camY = 0;

  var emblem = new Image(), emblemReady = false;
  emblem.onload = function () { emblemReady = true; if (K) buildBackground(); };
  emblem.src = 'images/vine-cross.png';

  // ---- Drawing helpers ----
  function R(c, x, y, w, h, col) { c.fillStyle = col; c.fillRect(x, y, w, h); }
  function disc(c, x, y, r, col) { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
  function poly(c, pts, col) {
    c.fillStyle = col; c.beginPath(); c.moveTo(pts[0], pts[1]);
    for (var i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    c.closePath(); c.fill();
  }
  // Seeded random, so the stonework looks the same on every visit
  function seeded(seed) {
    return function () {
      seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  // Part of the emblem PNG (black line art), recoloured, at k device pixels per logical pixel
  function drawEmblem(c, k, color, sx, sy, sw, sh, dx, dy, dw, dh) {
    if (!emblemReady) return false;
    var o = document.createElement('canvas');
    o.width = Math.max(1, Math.round(dw * k)); o.height = Math.max(1, Math.round(dh * k));
    var oc = o.getContext('2d');
    oc.imageSmoothingQuality = 'high';
    // Twice, so the thin vine lines stay solid when scaled down
    oc.drawImage(emblem, sx, sy, sw, sh, 0, 0, o.width, o.height);
    oc.drawImage(emblem, sx, sy, sw, sh, 0, 0, o.width, o.height);
    oc.globalCompositeOperation = 'source-in';
    oc.fillStyle = color; oc.fillRect(0, 0, o.width, o.height);
    c.drawImage(o, dx, dy, dw, dh);
    return true;
  }

  function stone(c, rnd, x, y, w, h) {
    var cols = ['#51463d', '#5a4d42', '#4a4039', '#63503f', '#57493f', '#6a4f3e'];
    R(c, x, y, w, h, '#2b2420');
    for (var row = 0, yy = y; yy < y + h; yy += 8, row++) {
      var xx = x - (row % 2 ? 7 : 0) - ((rnd() * 4) | 0);
      while (xx < x + w) {
        var bw = 12 + ((rnd() * 9) | 0);
        var x0 = Math.max(x, xx), x1 = Math.min(x + w, xx + bw - 1);
        if (x1 > x0) {
          R(c, x0, yy, x1 - x0, 7, cols[(rnd() * cols.length) | 0]);
          R(c, x0, yy, x1 - x0, 1, 'rgba(255,255,255,0.05)');
        }
        xx += bw;
      }
    }
  }

  // Mount Ararat as seen from Khor Virap, on a 200x110 panel: Sis on the left, Masis on the right
  function drawArarat(c) {
    var sky = c.createLinearGradient(0, 0, 0, 84);
    if (WINTER) { sky.addColorStop(0, '#7f9fc4'); sky.addColorStop(1, '#e4ebf3'); }
    else { sky.addColorStop(0, '#4f8fd8'); sky.addColorStop(1, '#d6e8f6'); }
    R(c, 0, 0, 200, 84, sky);
    R(c, 14, 14, 22, 3, 'rgba(255,255,255,0.8)'); R(c, 18, 12, 12, 2, 'rgba(255,255,255,0.8)');
    R(c, 150, 10, 26, 3, 'rgba(255,255,255,0.8)'); R(c, 156, 8, 12, 2, 'rgba(255,255,255,0.8)');
    R(c, 84, 20, 16, 2, 'rgba(255,255,255,0.7)');
    // Sis (Lesser Ararat)
    poly(c, [26, 82, 40, 64, 49, 51, 54, 45, 59, 51, 68, 64, 82, 82], '#7385ad');
    poly(c, [54, 45, 59, 51, 68, 64, 82, 82, 58, 82], '#5f7099');
    poly(c, [50, 50, 54, 45, 58, 50, 56, 49, 54, 52, 52, 49], '#f4f7fc');
    // Masis (Greater Ararat)
    poly(c, [72, 82, 98, 62, 111, 48, 121, 34, 127, 26, 132, 22, 137, 25, 143, 33, 153, 47, 166, 62, 192, 82], '#7385ad');
    poly(c, [132, 22, 137, 25, 143, 33, 153, 47, 166, 62, 192, 82, 140, 82], '#5f7099');
    poly(c, [113, 45, 121, 34, 127, 26, 132, 22, 137, 25, 143, 33, 150, 43, 146, 41, 142, 47, 138, 41, 134, 49, 130, 42, 126, 48, 121, 42, 117, 47], '#f4f7fc');
    poly(c, [132, 22, 137, 25, 143, 33, 150, 43, 146, 41, 142, 47, 138, 41, 134, 49], '#d3dcee');
    if (WINTER) {
      // snow most of the way down both peaks
      poly(c, [36, 69, 40, 64, 49, 51, 54, 45, 59, 51, 68, 64, 72, 69, 66, 67, 61, 71, 56, 66, 50, 71, 44, 66], '#eef2f8');
      poly(c, [91, 68, 98, 62, 111, 48, 121, 34, 127, 26, 132, 22, 137, 25, 143, 33, 153, 47, 166, 62, 174, 68,
        166, 66, 158, 71, 150, 65, 142, 72, 134, 66, 126, 72, 118, 66, 110, 71, 102, 66, 96, 70], '#eef2f8');
      poly(c, [132, 22, 137, 25, 143, 33, 153, 47, 166, 62, 174, 68, 166, 66, 158, 71, 150, 65, 142, 72, 134, 66], '#d3dcee');
    }
    var haze = c.createLinearGradient(0, 68, 0, 84);
    haze.addColorStop(0, 'rgba(230,238,248,0)'); haze.addColorStop(1, 'rgba(230,238,248,0.8)');
    R(c, 0, 68, 200, 16, haze);
    // The Ararat plain, with vineyard rows
    var plain = c.createLinearGradient(0, 82, 0, 110);
    if (WINTER) { plain.addColorStop(0, '#e9eef4'); plain.addColorStop(1, '#c3cfdc'); }
    else { plain.addColorStop(0, '#9db36a'); plain.addColorStop(1, '#5e7d3a'); }
    R(c, 0, 82, 200, 28, plain);
    for (var y = 90; y < 110; y += 4) R(c, 0, y, 200, 1, WINTER ? 'rgba(70,90,120,0.16)' : 'rgba(40,60,20,0.25)');
    [20, 24, 96, 168, 174].forEach(function (x) {
      R(c, x, 77, 2, 8, WINTER ? '#4a4038' : '#3f5a2c');
      if (WINTER) R(c, x, 77, 2, 1, SNOW);
    });
  }

  // Arched window showing a slice of the Ararat panel, starting at panX
  function drawWindow(c, x, y, w, h, panX) {
    var r = w / 2, s = h / 110;
    c.save();
    c.beginPath(); c.moveTo(x, y + h); c.lineTo(x, y + r); c.arc(x + r, y + r, r, Math.PI, 0); c.lineTo(x + w, y + h); c.closePath();
    c.lineWidth = 4; c.strokeStyle = '#8a7764'; c.stroke();
    c.clip();
    c.translate(x - panX * s, y); c.scale(s, s);
    drawArarat(c);
    c.restore();
    R(c, x - 3, y + h, w + 6, 3, '#9a8773');
    if (WINTER) { R(c, x - 2, y + h - 1, w + 4, 2, SNOW); R(c, x - 1, y + h - 2, w - 6, 1, SNOW); }
    R(c, x - 3, y + h + 3, w + 6, 2, 'rgba(0,0,0,0.3)');
  }

  // Altar painting: the Virgin Mary holding the Christ child, 40x48
  function drawIcon(c, x, y) {
    R(c, x, y, 40, 48, '#7a5a1e'); R(c, x + 1, y + 1, 38, 46, '#d4a63c');
    R(c, x + 3, y + 3, 34, 42, '#8c6a22'); R(c, x + 4, y + 4, 32, 40, '#c79a3a');
    disc(c, x + 20, y + 15, 9, '#f3d981');
    poly(c, [x + 20, y + 6, x + 27, y + 9, x + 29, y + 18, x + 35, y + 26, x + 36, y + 44, x + 4, y + 44, x + 5, y + 26, x + 11, y + 18, x + 13, y + 9], '#1f3f7a');
    poly(c, [x + 20, y + 6, x + 27, y + 9, x + 29, y + 18, x + 35, y + 26, x + 36, y + 44, x + 28, y + 44, x + 26, y + 24], '#183263');
    R(c, x + 17, y + 11, 6, 7, SKIN); R(c, x + 18, y + 18, 4, 1, SKIN);
    R(c, x + 18, y + 14, 1, 1, '#2a1a12'); R(c, x + 21, y + 14, 1, 1, '#2a1a12');
    R(c, x + 19, y + 17, 2, 1, '#b06a55');
    R(c, x + 16, y + 10, 8, 1, GOLD); R(c, x + 20, y + 8, 1, 1, '#f3d981');
    R(c, x + 17, y + 19, 6, 4, '#8f2020');
    // Christ child
    disc(c, x + 20, y + 28, 6, '#f3d981');
    R(c, x + 18, y + 25, 4, 5, SKIN); R(c, x + 18, y + 24, 4, 1, '#5a3a1e');
    R(c, x + 18, y + 27, 1, 1, '#2a1a12'); R(c, x + 21, y + 27, 1, 1, '#2a1a12');
    R(c, x + 15, y + 31, 10, 10, '#f1e6c8'); R(c, x + 15, y + 31, 10, 1, GOLD); R(c, x + 19, y + 33, 2, 6, GOLD);
    R(c, x + 11, y + 35, 4, 3, SKIN); R(c, x + 25, y + 36, 4, 3, SKIN);
  }

  // ---- The chapel (static parts) ----
  function buildBackground() {
    bg.width = VW * K; bg.height = SCENE_H * K;
    var c = bg.getContext('2d'), rnd = seeded(301), x, y;
    c.setTransform(K, 0, 0, K, 0, 0);
    R(c, 0, 0, VW, SCENE_H, '#120e0c');

    // Floor slabs
    var slabs = ['#6b5f52', '#655a4e', '#70645a', '#5f554a'];
    for (y = 120; y < 312; y += 16) for (x = 16; x < 224; x += 16) {
      R(c, x, y, 16, 16, '#463d35');
      R(c, x, y, 15, 15, slabs[(rnd() * 4) | 0]);
      if (rnd() < 0.18) R(c, x + 2 + ((rnd() * 10) | 0), y + 3 + ((rnd() * 9) | 0), 3, 1, 'rgba(0,0,0,0.18)');
    }
    // Carpet from the door to the altar steps
    R(c, 104, 147, 32, 165, '#7a1c1c'); R(c, 106, 147, 1, 165, GOLD); R(c, 133, 147, 1, 165, GOLD);
    for (y = 158; y < 306; y += 16) {
      R(c, 119, y - 3, 2, 6, GOLD); R(c, 117, y - 1, 6, 2, GOLD); R(c, 119, y - 1, 2, 2, '#1f3f7a');
    }
    // The pit, with the top of its ladder
    R(c, 194, 234, 24, 22, '#3a3029'); R(c, 197, 237, 18, 16, '#050403');
    R(c, 202, 232, 1, 14, '#8a6a3a'); R(c, 209, 232, 1, 14, '#8a6a3a');
    for (y = 235; y < 246; y += 4) R(c, 202, y, 8, 1, '#8a6a3a');

    // Side walls, south wall and the door
    R(c, 0, 120, 16, 208, '#1a1512'); R(c, 15, 120, 1, 192, '#3a3029');
    R(c, 224, 120, 16, 208, '#1a1512'); R(c, 224, 120, 1, 192, '#3a3029');
    R(c, 16, 312, 208, 16, '#1a1512'); R(c, 16, 312, 208, 1, '#3a3029');
    var day = c.createLinearGradient(0, 312, 0, 328);
    day.addColorStop(0, '#b89f74'); day.addColorStop(1, '#f0e4c2');
    R(c, 106, 312, 28, 16, day); R(c, 104, 312, 2, 16, '#5a4d42'); R(c, 134, 312, 2, 16, '#5a4d42');

    // North wall
    stone(c, rnd, 0, 0, VW, 120);
    var shade = c.createLinearGradient(0, 0, 0, 60);
    shade.addColorStop(0, 'rgba(0,0,0,0.4)'); shade.addColorStop(1, 'rgba(0,0,0,0)');
    R(c, 0, 0, VW, 60, shade);
    R(c, 0, 114, VW, 6, 'rgba(0,0,0,0.25)');

    // Apse
    c.beginPath(); c.moveTo(72, 120); c.lineTo(72, 78); c.arc(120, 78, 48, Math.PI, 0); c.lineTo(168, 120);
    var glow = c.createRadialGradient(120, 100, 6, 120, 90, 70);
    glow.addColorStop(0, '#4a3a2c'); glow.addColorStop(1, '#1b1512');
    c.fillStyle = glow; c.fill();
    c.lineWidth = 5; c.strokeStyle = '#8a7764'; c.stroke();
    c.lineWidth = 1; c.strokeStyle = '#3a3029'; c.beginPath();
    for (var a = Math.PI; a <= Math.PI * 2 + 0.01; a += Math.PI / 12) {
      c.moveTo(120 + 45.5 * Math.cos(a), 78 + 45.5 * Math.sin(a));
      c.lineTo(120 + 50.5 * Math.cos(a), 78 + 50.5 * Math.sin(a));
    }
    c.stroke();
    for (y = 86; y < 120; y += 8) { R(c, 69.5, y, 5, 1, '#3a3029'); R(c, 165.5, y, 5, 1, '#3a3029'); }

    // The emblem: the whole vine carved above the apse, and its cross hung over the altar
    drawEmblem(c, K, GOLD, 0, 280, 1400, 300, 60, 2, 120, 25.7);
    disc(c, 120, 45, 20, 'rgba(242,193,78,0.10)'); disc(c, 120, 45, 13, 'rgba(242,193,78,0.12)');
    if (!drawEmblem(c, K, BRIGHT_GOLD, 618, 300, 164, 205, 110, 32, 20, 25)) {
      R(c, 119, 33, 2, 23, BRIGHT_GOLD); R(c, 112, 40, 16, 2, BRIGHT_GOLD);
    }
    drawIcon(c, 100, 58);

    drawWindow(c, 28, 40, 24, 52, 28.6);
    drawWindow(c, 188, 40, 24, 52, 106.6);

    // Bema (raised altar platform) and steps
    R(c, 56, 120, 128, 18, '#85776a'); R(c, 56, 137, 128, 1, '#a39483'); R(c, 56, 138, 128, 6, '#54493f');
    R(c, 100, 138, 40, 4, '#7a6c5f'); R(c, 100, 141, 40, 1, '#9a8b7c');
    R(c, 98, 142, 44, 5, '#6e6156'); R(c, 98, 146, 44, 1, '#8d7e70');
    // Altar table and candlesticks
    R(c, 96, 108, 48, 7, '#f1ebde'); R(c, 96, 115, 48, 17, '#ddd3bf');
    R(c, 96, 115, 48, 1, GOLD); R(c, 96, 130, 48, 2, GOLD);
    R(c, 119, 118, 2, 10, '#8f2020'); R(c, 115, 121, 10, 2, '#8f2020');
    R(c, 96, 132, 48, 2, 'rgba(0,0,0,0.3)');
    [97, 141].forEach(function (cx) {
      R(c, cx, 98, 2, 10, GOLD); R(c, cx - 1, 107, 4, 1, '#8c6a22'); R(c, cx, 94, 2, 4, '#f3ead0');
    });
    buildOutside();
    buildPit();
  }

  // ---- Things in the room ----
  var player = { x: 120, y: 298, dir: 3, walk: 0, moving: false };
  var stands = [{ x: 36, y: 162, lit: 3 }, { x: 204, y: 162, lit: 2 }];
  var columns = [{ x: 60, y: 206 }, { x: 180, y: 206 }, { x: 60, y: 276 }, { x: 180, y: 276 }];
  var priest = { x: 152, y: 162 };
  var MAX_CANDLES = 9;

  // Rectangles the player's feet can't enter
  var solids = [
    { x: 56, y: 120, w: 128, h: 25 }, { x: 98, y: 144, w: 44, h: 3 },   // bema and steps
    { x: 194, y: 234, w: 24, h: 22 },                                    // pit
    { x: 20, y: 247, w: 18, h: 8 },                                      // khachkar
    { x: priest.x - 6, y: priest.y - 5, w: 12, h: 6 }
  ];
  columns.forEach(function (o) { solids.push({ x: o.x - 7, y: o.y - 6, w: 14, h: 7 }); });
  stands.forEach(function (o) { solids.push({ x: o.x - 9, y: o.y - 5, w: 18, h: 6 }); });

  function canStand(x, y) {
    if (inPit) return canStandPit(x, y);
    if (outside) return canStandOut(x, y);
    if (y > 312) return x >= 110 && x <= 130 && y <= 324;   // doorway
    if (x < 20 || x > 220 || y < 126) return false;
    for (var i = 0; i < solids.length; i++) {
      var s = solids[i];
      if (x + 4 > s.x && x - 4 < s.x + s.w && y > s.y && y - 4 < s.y + s.h) return false;
    }
    return true;
  }

  // Where you can look closer. Each page is { pic, title, text }
  // The Lord's Prayer in classical Armenian, as prayed in the Armenian Church,
  // with a Western Armenian pronunciation guide and the English
  var HAYR_MER = [
    ['Հայր մեր որ յերկինս ես, սուրբ եղիցի անուն քո։', 'Hayr mer vor hergeens yes, soorp yegheetsee anoon ko.', 'Our Father, who art in heaven, hallowed be Thy name.'],
    ['Եկեսցէ արքայութիւն քո. եղիցին կամք քո որպէս յերկինս եւ յերկրի։', 'Yegestseh arkayootyoon ko, yegheetseen gamk ko vorbes hergeens yev hergree.', 'Thy kingdom come, Thy will be done, on earth as it is in heaven.'],
    ['Զհաց մեր հանապազորդ տուր մեզ այսօր։', 'Uzhats mer hanabazort door mez aysor.', 'Give us this day our daily bread.'],
    ['Թող մեզ զպարտիս մեր, որպէս եւ մեք թողումք մերոց պարտապանաց։', 'Togh mez uzbardees mer, vorbes yev mek toghoomk merots bardabanats.', 'And forgive us our debts, as we forgive our debtors.'],
    ['Եւ մի տանիր զմեզ ի փորձութիւն. այլ փրկեա ի չարէ։', 'Yev mee daneer uzmez ee portsootyoon, ayl prgya ee chareh.', 'And lead us not into temptation, but deliver us from evil.']
  ].map(function (l) { return { title: 'Hayr Mer — The Lord’s Prayer', hy: l[0], say: l[1], text: l[2] }; });

  var ALTAR = [
      { pic: 'cross', title: 'The Cross and the Vine', text: 'Over the altar hangs the cross wrapped in grapevine, the emblem of Arakyal. “I am the vine, you are the branches.” Arakyal (Առաքյալ) means apostle: one sent out, carrying the message.' },
      { pic: 'icon', title: 'Surp Asdvadzadzin', text: 'The Holy Mother of God holds the Christ child above the altar, as she does in Armenian churches the world over.' }
  ];
  var things = [
    { x: 120, y: 152, r: 11, label: 'Pray the Hayr Mer', pray: true },
    { x: 103, y: 152, r: 13, label: 'Look at the altar', pages: ALTAR },
    { x: 137, y: 152, r: 13, label: 'Look at the altar', pages: ALTAR },
    { x: 40, y: 128, r: 18, label: 'Look out the window', pages: [
      { pic: 'ararat', title: 'Mount Ararat', text: 'Through the window stand Sis and Masis, the two peaks of Ararat, over the vineyards of the plain. From Khor Virap the mountain feels close enough to touch.' }
    ] },
    { x: 200, y: 128, r: 18, label: 'Look out the window', pages: [
      { pic: 'ararat', title: 'Mount Ararat', text: 'Masis, the great peak, keeps its snow all year. Armenians everywhere carry this view with them.' }
    ] },
    { x: 36, y: 170, r: 17, label: 'Light a candle', stand: 0 },
    { x: 204, y: 170, r: 17, label: 'Light a candle', stand: 1 },
    { x: priest.x, y: priest.y + 8, r: 15, label: 'Speak with the priest', pages: [
      { title: 'Hayr Sourp', text: '“Parev, and welcome. Stay as long as you like. Light a candle, then step out through the door and climb the hill to the flag. And if you are not afraid of the dark, climb down into the pit. Someone is waiting there.”' }
    ] },
    { x: 30, y: 262, r: 17, label: 'Look at the khachkar', pages: [
      { title: 'Khachkar', text: 'A cross-stone, carved by hand. No two khachkars are the same. Carvings like this one are where our Khatchkar Tee began.' }
    ] },
    { x: 206, y: 246, r: 27, label: 'Climb down into the pit', descend: true },
  ];
  var nearby = null;

  // ---- Sprites ----
  function shadow(c, x, y, w) { c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(x, y, w, 2.5, 0, 0, 7); c.fill(); }

  // The player wears the Arakyal Vine and Cross Hoodie: black, with the vine, grapes and
  // cross printed tone-on-tone across the chest and sleeves, and Arakyal stitched on the hood
  function drawPlayer(c) {
    var p = player, HAIR = '#1d1410', HOOD = '#151518', EDGE = '#26262b', PRINT = '#4b4b54', PANTS = '#1c2233';
    var step = p.moving ? Math.floor(p.walk * 8) % 2 : -1;
    var x = Math.round(p.x) - 6, y = Math.round(p.y) - 18;
    shadow(c, p.x, p.y, 6);
    R(c, x + 3, y + 13, 6, 3, PANTS);
    R(c, x + 3, y + 16, 2, step === 0 ? 1 : 2, PANTS); R(c, x + 7, y + 16, 2, step === 1 ? 1 : 2, PANTS);
    if (step === 1) y -= 1;   // bob while walking
    R(c, x + 2, y + 7, 8, 7, HOOD);
    R(c, x + 2, y + 13, 8, 1, EDGE);                       // ribbed hem
    R(c, x + 3, y + 1, 6, 6, SKIN);
    if (p.dir === 0 || p.dir === 3) {
      R(c, x + 1, y + 7, 1, 6, HOOD); R(c, x + 10, y + 7, 1, 6, HOOD);   // long sleeves
      R(c, x + 1, y + 7, 1, 1, EDGE); R(c, x + 10, y + 7, 1, 1, EDGE);
      R(c, x + 1, y + 9, 1, 1, PRINT); R(c, x + 10, y + 9, 1, 1, PRINT); // vine running down the sleeves
      R(c, x + 1, y + 13, 1, 1, SKIN); R(c, x + 10, y + 13, 1, 1, SKIN);
    }
    if (p.dir === 0) {          // facing the door: the chest print, drawstrings and pocket
      R(c, x + 3, y + 7, 6, 1, EDGE);                                    // hood around the neck
      R(c, x + 2, y + 9, 8, 1, PRINT);                                   // the vine across the chest
      R(c, x + 3, y + 10, 1, 1, PRINT); R(c, x + 8, y + 10, 1, 1, PRINT); // grape clusters
      R(c, x + 6, y + 8, 1, 3, PRINT); R(c, x + 5, y + 9, 3, 1, '#5c5c66'); // the cross at its centre
      R(c, x + 4, y + 8, 1, 2, '#3a3a40'); R(c, x + 8, y + 8, 1, 2, '#3a3a40'); // drawstrings
      R(c, x + 4, y + 11, 4, 2, '#0e0e10');                              // front pocket
      R(c, x + 2, y, 8, 2, HAIR); R(c, x + 2, y + 2, 1, 2, HAIR); R(c, x + 9, y + 2, 1, 2, HAIR);
      R(c, x + 4, y + 4, 1, 1, HAIR); R(c, x + 7, y + 4, 1, 1, HAIR); R(c, x + 4, y + 6, 4, 1, '#3a2a20');
    } else if (p.dir === 3) {   // facing the altar: the hood, with Arakyal stitched across it
      R(c, x + 2, y, 8, 6, HAIR);
      R(c, x + 3, y + 6, 6, 4, EDGE); R(c, x + 4, y + 10, 4, 1, EDGE);
      R(c, x + 4, y + 7, 4, 1, '#8c8c96');
      R(c, x + 2, y + 9, 1, 1, PRINT); R(c, x + 9, y + 9, 1, 1, PRINT);
    } else {
      var left = p.dir === 1;
      R(c, x + 2, y, 8, 2, HAIR); R(c, left ? x + 6 : x + 2, y + 2, 4, 4, HAIR);
      R(c, left ? x + 4 : x + 7, y + 4, 1, 1, HAIR); R(c, left ? x + 3 : x + 6, y + 6, 3, 1, '#3a2a20');
      R(c, left ? x + 8 : x + 2, y + 6, 2, 3, EDGE);                    // the hood at the back of the neck
      R(c, x + 5, y + 8, 2, 5, EDGE); R(c, x + 5, y + 10, 1, 1, PRINT);  // sleeve, with the vine on it
      R(c, x + 5, y + 13, 2, 1, SKIN);
      R(c, left ? x + 3 : x + 8, y + 9, 1, 1, PRINT);
    }
  }

  function drawPriest(c, t) {
    var x = priest.x - 6, y = priest.y - 20, BLACK = '#0d0c0b';
    shadow(c, priest.x, priest.y, 6);
    R(c, x + 2, y + 9, 8, 11, BLACK); R(c, x + 1, y + 14, 10, 6, BLACK); R(c, x + 1, y + 14, 1, 6, '#2a2724');
    R(c, x + 5, y, 2, 1, BLACK); R(c, x + 4, y + 1, 4, 2, BLACK); R(c, x + 3, y + 3, 6, 3, BLACK);
    R(c, x + 2, y + 5, 2, 5, BLACK); R(c, x + 8, y + 5, 2, 5, BLACK);
    R(c, x + 4, y + 5, 4, 3, SKIN);
    if (t % 4 > 0.15) { R(c, x + 4, y + 6, 1, 1, '#1d1410'); R(c, x + 7, y + 6, 1, 1, '#1d1410'); }   // blinks
    R(c, x + 4, y + 8, 4, 3, '#b9b4aa');
    R(c, x + 6, y + 12, 1, 4, GOLD); R(c, x + 5, y + 13, 3, 1, GOLD);
  }

  function drawColumn(c, o) {
    shadow(c, o.x, o.y, 10);
    R(c, o.x - 9, o.y - 5, 18, 5, '#6e6156'); R(c, o.x - 8, o.y - 8, 16, 3, '#7d6f62');
    R(c, o.x - 6, o.y - 40, 12, 32, '#8a7b6c'); R(c, o.x - 6, o.y - 40, 3, 32, '#9c8d7d'); R(c, o.x + 3, o.y - 40, 3, 32, '#6f6257');
    for (var y = o.y - 32; y < o.y - 8; y += 8) R(c, o.x - 6, y, 12, 1, 'rgba(0,0,0,0.18)');
    R(c, o.x - 8, o.y - 44, 16, 4, '#7d6f62'); R(c, o.x - 9, o.y - 47, 18, 3, '#95877a');
  }

  function flame(c, x, y, t, seed) {
    var tall = Math.sin(t * 9 + seed * 3.1) > 0.2 ? 1 : 0;
    R(c, x, y - 2 - tall, 1, 2 + tall, '#ffb84a'); R(c, x, y - 1, 1, 1, '#fff1c2');
  }

  function drawStand(c, o, t) {
    shadow(c, o.x, o.y, 7);
    R(c, o.x - 1, o.y - 12, 2, 12, '#9a7a2e'); R(c, o.x - 4, o.y - 2, 8, 2, '#9a7a2e');
    R(c, o.x - 10, o.y - 16, 20, 5, '#b8922f'); R(c, o.x - 9, o.y - 16, 18, 2, '#d8c9a0');
    for (var i = 0; i < o.lit; i++) {
      var cx = o.x - 8 + i * 2, h = 4 + (i * 7) % 3;
      R(c, cx, o.y - 16 - h, 1, h, '#f3ead0');
      flame(c, cx, o.y - 16 - h, t, i + o.x);
    }
  }

  function drawKhachkar(c) {
    R(c, 18, 252, 22, 3, '#5a4d42');
    R(c, 20, 224, 18, 28, '#8a5a44'); R(c, 21, 222, 16, 2, '#9a6a52');
    R(c, 21, 225, 16, 1, '#6e4636'); R(c, 21, 225, 1, 26, '#6e4636'); R(c, 36, 225, 1, 26, '#6e4636');
    R(c, 28, 228, 2, 17, '#d2a688'); R(c, 24, 233, 10, 2, '#d2a688');
    R(c, 27, 227, 4, 1, '#d2a688'); R(c, 27, 245, 4, 1, '#d2a688'); R(c, 23, 232, 1, 4, '#d2a688'); R(c, 34, 232, 1, 4, '#d2a688');
    R(c, 26, 247, 6, 3, '#6e4636'); R(c, 28, 248, 2, 1, '#d2a688');
  }

  // ---- Outside: the hill beside the chapel, with the flag and Mount Ararat beyond ----
  var OUT_H = 340, outside = false;
  var bgOut = document.createElement('canvas'), crossSprite = null;
  var FLAG = { x: 176, y: 129 };
  var trees = [{ x: 128, y: 266 }, { x: 219, y: 310 }, { x: 212, y: 204 }];
  var WARRIOR = { x: 136, y: 326 };
  var NATIVITY = { x: 128, y: 200 };   // winter only
  // The skyline of the hill: it rises to its summit on the right, where the flag stands
  function ridge(x) { return 152 - 30 * Math.exp(-Math.pow((x - 176) / 48, 2)) - 6 * Math.exp(-Math.pow((x - 40) / 60, 2)); }

  function canStandOut(x, y) {
    if (x >= 55 && x <= 65 && y >= 286 && y <= 300) return true;      // the church doorway
    if (x < 6 || x > 234 || y > 334 || y < ridge(x) + 8) return false;
    if (x < 108 && y < 296) return false;                             // the church and the ground behind it
    if (Math.abs(x - FLAG.x) < 5 && y > FLAG.y - 5 && y < FLAG.y + 2) return false;
    if (Math.abs(x - WARRIOR.x) < 15 && y > WARRIOR.y - 7 && y < WARRIOR.y + 2) return false;
    if (WINTER && Math.abs(x - NATIVITY.x) < 19 && y > NATIVITY.y - 8 && y < NATIVITY.y + 2) return false;
    for (var i = 0; i < trees.length; i++) if (Math.abs(x - trees[i].x) < 6 && y > trees[i].y - 5 && y < trees[i].y + 2) return false;
    return true;
  }

  var outThings = [
    { x: WARRIOR.x, y: WARRIOR.y + 8, r: 20, label: 'Read the statue', pages: [
      { title: 'The Arakyal Warrior', text: 'The plaque reads: “He stands at the door of the church, sword planted, fist raised. He guards the line between the made and the generated.”' },
      { title: 'The Legend', text: 'In the age of the machines, a flood of designs came over the land. Crosses no hand had carved, saints no eye had seen, a thousand a minute, made in an instant by AI designers, and every one of them hollow.' },
      { title: 'The Legend', text: 'One warrior refused. He knelt at the altar and swore an oath: every cross he wore would be drawn by a human hand, argued over, and redrawn until it was true.' },
      { title: 'The Legend', text: 'He took up the sword against the AI designers and their endless prompts. Each time they flooded the market, he answered with something slower, harder, and real. They had speed. He had a hand that remembered.' },
      { title: 'The Oath', text: 'His oath is carried in every Arakyal piece: zero AI-generated art. This statue was carved by hand from Armenian tuff, the same rose stone as the churches.' }
    ] },
    { x: FLAG.x, y: FLAG.y + 6, r: 17, label: 'Look out from the hill', pages: [
      { pic: 'ararat', title: 'Mount Ararat', text: 'From the top of the hill the whole plain opens up, with Sis and Masis standing over it. This is the view Khor Virap is known for.' },
      { title: 'The Tricolour', text: 'The Armenian flag flies from the summit, red, blue and orange, with the cross and the vine above it.' }
    ] }
  ];
  if (WINTER) outThings.push({ x: NATIVITY.x, y: NATIVITY.y + 6, r: 20, label: 'Visit the manger', pages: [
    { pic: 'nativity', title: 'The Nativity', text: 'Mary and Joseph keep watch over the Christ child in the manger, under the star that led the Three Wise Men to Bethlehem.' },
    { title: 'Armenian Christmas', hy: 'Քրիստոս ծնաւ եւ յայտնեցաւ', say: 'Kristos dznav yev haytnetsav!', text: 'Christ is born and revealed! Armenians celebrate Christmas on January 6, together with Theophany, the baptism of Christ in the Jordan.' },
    { title: 'The Answer', hy: 'Օրհնեալ է յայտնութիւնն Քրիստոսի', say: 'Orhnyal e haytnutyunn Kristosi!', text: 'Blessed is the revelation of Christ! This is how the greeting is answered.' },
    { title: 'Shnorhavor Surb Dznund', text: 'Merry Christmas from Arakyal. Շնորհավոր Սուրբ Ծնունդ.' }
  ] });

  function buildOutside() {
    bgOut.width = VW * K; bgOut.height = OUT_H * K;
    var c = bgOut.getContext('2d'), rnd = seeded(915), x, y, i;
    c.setTransform(K, 0, 0, K, 0, 0);
    c.save(); c.translate(0, -8); c.scale(1.2, 1.2); drawArarat(c); c.restore();
    R(c, 0, 122, VW, 40, WINTER ? '#c3cfdc' : '#5e7d3a');

    // The hill, lighter toward the top, with terrace lines to show the climb
    var grass = c.createLinearGradient(0, 120, 0, OUT_H);
    if (WINTER) { grass.addColorStop(0, '#f5f8fb'); grass.addColorStop(1, '#d6dfe9'); }
    else { grass.addColorStop(0, '#b9b06a'); grass.addColorStop(1, '#7f8f4a'); }
    c.fillStyle = grass; c.beginPath(); c.moveTo(0, OUT_H);
    for (x = 0; x <= VW; x += 4) c.lineTo(x, ridge(x));
    c.lineTo(VW, OUT_H); c.closePath(); c.fill();
    if (WINTER) {
      c.strokeStyle = 'rgba(110,130,165,0.45)'; c.lineWidth = 1; c.beginPath();
      for (x = 0; x <= VW; x += 4) c[x ? 'lineTo' : 'moveTo'](x, ridge(x) + 0.5);
      c.stroke();
      var under = c.createLinearGradient(0, 120, 0, 175);
      under.addColorStop(0, 'rgba(140,160,190,0.22)'); under.addColorStop(1, 'rgba(140,160,190,0)');
      c.save(); c.beginPath(); c.moveTo(0, OUT_H);
      for (x = 0; x <= VW; x += 4) c.lineTo(x, ridge(x));
      c.lineTo(VW, OUT_H); c.closePath(); c.clip(); R(c, 0, 120, VW, 55, under); c.restore();
    }
    for (i = 1; i < 8; i++) for (x = 0; x < VW; x += 2) {
      R(c, x, Math.round(ridge(x) + i * 24 * (1 - 0.35 * Math.exp(-Math.pow((x - 176) / 70, 2))) + Math.sin(x * 0.11 + i) * 2), 2, 1, WINTER ? 'rgba(80,100,135,0.13)' : 'rgba(60,70,20,0.16)');
    }
    for (i = 0; i < 260; i++) {
      x = (rnd() * VW) | 0; y = (ridge(x) + 6 + rnd() * (OUT_H - ridge(x) - 8)) | 0;
      var hi = rnd() < 0.5;
      R(c, x, y, 2, 1, WINTER ? (hi ? 'rgba(255,255,255,0.6)' : 'rgba(90,110,145,0.16)') : hi ? 'rgba(255,250,190,0.22)' : 'rgba(50,70,20,0.22)');
    }
    [[150, 300, 7], [226, 250, 5], [140, 190, 4], [200, 320, 6], [118, 322, 5]].forEach(function (s) {
      R(c, s[0], s[1], s[2], s[2] - 2, '#8c857a'); R(c, s[0], s[1], s[2], 1, '#aaa397'); R(c, s[0], s[1] + s[2] - 2, s[2], 1, 'rgba(0,0,0,0.25)');
      if (WINTER) { R(c, s[0], s[1] - 1, s[2], 2, SNOW); R(c, s[0] + 1, s[1] - 2, s[2] - 2, 1, SNOW); }
    });

    // Dirt path from the church door up to the flag
    function path(width, col) {
      c.strokeStyle = col; c.lineWidth = width; c.lineJoin = c.lineCap = 'round';
      c.beginPath(); c.moveTo(60, 300); c.lineTo(112, 306); c.lineTo(156, 278); c.lineTo(190, 236); c.lineTo(152, 200); c.lineTo(184, 164); c.lineTo(176, 136); c.stroke();
    }
    if (WINTER) { path(10, '#c9cfd6'); path(7, '#dde2e8'); }
    else { path(10, '#a8925f'); path(7, '#cdb887'); }

    // The church: tuff walls, pitched roof, and a drum with a pointed dome and cross
    R(c, 20, 290, 80, 4, 'rgba(0,0,0,0.22)');
    stone(c, rnd, 20, 214, 80, 76);
    R(c, 20, 214, 80, 3, 'rgba(0,0,0,0.3)');
    stone(c, rnd, 48, 160, 24, 34);
    R(c, 53, 170, 2, 12, '#1b1512'); R(c, 59, 170, 2, 12, '#1b1512'); R(c, 65, 170, 2, 12, '#1b1512');
    poly(c, [44, 162, 60, 126, 76, 162], '#9a6a52'); poly(c, [60, 126, 76, 162, 60, 162], '#7a4f3c');
    R(c, 59, 114, 2, 13, BRIGHT_GOLD); R(c, 55, 118, 10, 2, BRIGHT_GOLD);
    poly(c, [14, 218, 60, 190, 106, 218], '#8a5a44'); poly(c, [60, 190, 106, 218, 60, 218], '#74493a');
    R(c, 14, 217, 92, 2, '#5e3a2c');
    R(c, 59, 240, 2, 14, '#2e2520'); R(c, 55, 244, 10, 2, '#2e2520');   // carved cross over the door
    c.fillStyle = '#8a7764'; c.beginPath(); c.moveTo(50, 290); c.lineTo(50, 272); c.arc(60, 272, 10, Math.PI, 0); c.lineTo(70, 290); c.fill();
    c.fillStyle = '#17110e'; c.beginPath(); c.moveTo(53, 290); c.lineTo(53, 273); c.arc(60, 273, 7, Math.PI, 0); c.lineTo(67, 290); c.fill();
    R(c, 28, 236, 5, 14, '#17110e'); R(c, 87, 236, 5, 14, '#17110e');
    if (WINTER) {
      poly(c, [14, 218, 60, 190, 106, 218, 98, 214, 90, 216, 80, 208, 70, 210, 60, 202, 50, 210, 40, 208, 30, 216, 22, 214], SNOW);
      poly(c, [60, 190, 106, 218, 98, 214, 90, 216, 80, 208, 70, 210, 60, 202], SNOW_SHADE);
      poly(c, [50, 146, 60, 126, 70, 146, 66, 143, 62, 147, 58, 142, 54, 147], SNOW);
      poly(c, [60, 126, 70, 146, 66, 143, 62, 147, 60, 140], SNOW_SHADE);
      R(c, 44, 161, 32, 2, SNOW); R(c, 17, 289, 3, 1, SNOW); R(c, 100, 289, 3, 1, SNOW);
      R(c, 50, 263, 20, 1, 'rgba(244,247,251,0.9)');
      R(c, 27, 235, 7, 1, SNOW); R(c, 86, 235, 7, 1, SNOW);
    }

    // The emblem's cross for the top of the flagpole, drawn once
    crossSprite = document.createElement('canvas');
    crossSprite.width = 11 * K; crossSprite.height = 14 * K;
    if (!drawEmblem(crossSprite.getContext('2d'), 1, BRIGHT_GOLD, 618, 300, 164, 205, 0, 0, 11 * K, 14 * K)) crossSprite = null;
  }

  function drawFlag(c, t) {
    var x = FLAG.x, y = FLAG.y, top = y - 46, cols = ['#D90012', '#0033A0', '#F2A800'];
    shadow(c, x, y, 5);
    R(c, x - 1, top, 2, 46, '#d9d4ca'); R(c, x, top, 1, 46, '#a9a49a'); R(c, x - 2, y - 2, 4, 2, '#8c857a');
    for (var i = 0; i < 30; i++) {
      var wave = Math.sin(i * 0.36 - t * 5), dy = Math.round(wave * (i / 30) * 2.4);
      for (var b = 0; b < 3; b++) R(c, x + 1 + i, top + 2 + b * 6 + dy, 1, 6, cols[b]);
      if (Math.cos(i * 0.36 - t * 5) < -0.2) R(c, x + 1 + i, top + 2 + dy, 1, 18, 'rgba(0,0,0,0.16)');
    }
    if (crossSprite) c.drawImage(crossSprite, x - 5.5, top - 14, 11, 14);
    else { R(c, x - 1, top - 12, 2, 12, BRIGHT_GOLD); R(c, x - 4, top - 9, 8, 2, BRIGHT_GOLD); }
  }

  // The Arakyal Warrior: carved from rose-orange Armenian tuff on a stone plinth, fist raised, sword planted
  function drawWarrior(c) {
    var x = WARRIOR.x, y = WARRIOR.y, by = y - 14;
    var B = '#b5765c', L = '#d29a7c', D = '#8f5643', G = '#6e3a2b';   // tuff, its lit faces, shadow, carved grooves
    shadow(c, x, y, 14);
    R(c, x - 12, y - 13, 24, 13, '#8f8377'); R(c, x + 8, y - 13, 4, 13, '#6e6156');
    R(c, x - 13, by, 26, 2, '#a39483'); R(c, x - 13, y - 1, 26, 1, '#5a4d42');
    R(c, x - 5, y - 9, 10, 4, GOLD); R(c, x - 4, y - 8, 8, 1, '#8c6a22');
    R(c, x - 2, by - 26, 12, 22, D); R(c, x + 8, by - 22, 4, 17, D);                 // cape
    R(c, x - 6, by - 9, 3, 9, B); R(c, x + 3, by - 9, 3, 9, B);                      // legs
    R(c, x - 7, by - 2, 5, 2, L); R(c, x + 3, by - 2, 5, 2, L);
    R(c, x - 5, by - 13, 10, 4, B); R(c, x - 5, by - 14, 10, 1, G);                  // tassets and belt
    R(c, x - 4, by - 21, 8, 7, B); R(c, x - 4, by - 21, 2, 7, L);                    // torso
    for (var i = 0; i < 6; i++) R(c, x - 3 + i, by - 20 + i, 1, 1, G);              // sash
    R(c, x - 8, by - 22, 4, 3, L); R(c, x + 4, by - 22, 4, 3, L);                    // pauldrons
    R(c, x - 9, by - 23, 1, 1, G); R(c, x + 8, by - 23, 1, 1, G);
    R(c, x - 2, by - 27, 5, 6, B); R(c, x - 2, by - 27, 1, 6, L);                    // helm
    R(c, x, by - 26, 1, 4, G); R(c, x - 1, by - 25, 3, 1, G);
    R(c, x, by - 29, 1, 2, L);
    R(c, x + 5, by - 28, 2, 7, B); R(c, x + 4, by - 32, 4, 4, L); R(c, x + 4, by - 30, 4, 1, G);   // raised fist
    R(c, x - 7, by - 20, 2, 5, B); R(c, x - 9, by - 17, 2, 2, B);                    // arm to the hilt
    R(c, x - 9, by - 15, 2, 15, L); R(c, x - 8, by - 15, 1, 14, G);                  // sword
    R(c, x - 11, by - 15, 6, 1, L); R(c, x - 9, by - 19, 2, 2, L);
    if (WINTER) {
      R(c, x - 13, y - 14, 26, 2, SNOW); R(c, x - 12, y - 15, 22, 1, SNOW);          // plinth
      R(c, x - 2, by - 28, 5, 1, SNOW); R(c, x - 8, by - 23, 4, 1, SNOW); R(c, x + 4, by - 23, 4, 1, SNOW);
      R(c, x + 4, by - 33, 4, 1, SNOW); R(c, x - 11, by - 16, 6, 1, SNOW);
    }
  }

  // In winter the trees are Christmas trees: snowy tiers, ornaments in the tricolour,
  // twinkling lights and a gold star
  var BAUBLES = [[-4, -8], [3, -10], [-1, -14], [5, -7], [-3, -19], [2, -22], [-2, -27], [3, -30], [0, -34], [-5, -11], [1, -17]];
  function drawChristmasTree(c, o, t) {
    var x = o.x, y = o.y, i;
    shadow(c, x, y, 8);
    R(c, x - 1, y - 6, 2, 6, '#5a4026');
    [[7, 6, 21], [6, 16, 31], [5, 26, 41]].forEach(function (tier) {
      var hw = tier[0], b = y - tier[1], tp = y - tier[2];
      poly(c, [x - hw, b, x, tp, x + hw, b], '#2f5a2c');
      poly(c, [x, tp, x + hw, b, x, b], '#244a22');
      R(c, x - hw + 1, b - 1, hw * 2 - 2, 1, SNOW);
      R(c, x - 1, tp + 1, 2, 1, SNOW);
    });
    var cols = ['#D90012', '#0033A0', '#F2A800'];
    for (i = 0; i < BAUBLES.length; i++) {
      var bx = x + BAUBLES[i][0], by = y + BAUBLES[i][1];
      R(c, bx, by, 1, 1, cols[i % 3]);
      var tw = Math.sin(t * 3 + i * 1.7 + o.x);
      if (tw > 0.55) R(c, bx, by, 1, 1, 'rgba(255,244,200,' + ((tw - 0.55) * 2).toFixed(2) + ')');
    }
    var glow = 0.25 + 0.15 * Math.sin(t * 2 + o.y);
    disc(c, x + 0.5, y - 43, 3.5, 'rgba(242,193,78,' + glow.toFixed(2) + ')');
    R(c, x, y - 46, 1, 6, BRIGHT_GOLD); R(c, x - 2, y - 44, 5, 1, BRIGHT_GOLD); R(c, x - 1, y - 45, 3, 3, BRIGHT_GOLD);
  }

  // The Nativity: a snowy wooden stable with Mary, Joseph and the Christ child, a lamb, and the star
  function drawNativity(c, X, Y, t) {
    var i;
    shadow(c, X, Y, 22);
    R(c, X - 15, Y - 23, 30, 21, '#4a3420');                                  // back wall
    for (i = -13; i < 15; i += 4) R(c, X + i, Y - 23, 1, 21, 'rgba(0,0,0,0.25)');
    disc(c, X, Y - 9, 13, 'rgba(255,190,90,0.16)');                             // lamplight
    R(c, X - 15, Y - 3, 30, 3, '#c9a24a'); R(c, X - 15, Y - 3, 30, 1, '#e0c060'); // straw
    R(c, X - 17, Y - 25, 3, 25, '#6b4a2b'); R(c, X + 14, Y - 25, 3, 25, '#6b4a2b'); // posts
    R(c, X - 16, Y - 25, 1, 25, '#8a6a3a'); R(c, X + 15, Y - 25, 1, 25, '#8a6a3a');
    poly(c, [X - 21, Y - 23, X, Y - 36, X + 21, Y - 23], '#7a5532');            // roof
    poly(c, [X, Y - 36, X + 21, Y - 23, X, Y - 23], '#5e4027');
    poly(c, [X - 22, Y - 23, X, Y - 37, X + 22, Y - 23, X + 17, Y - 25, X + 9, Y - 27, X, Y - 32, X - 9, Y - 27, X - 17, Y - 25], SNOW);
    poly(c, [X, Y - 37, X + 22, Y - 23, X + 17, Y - 25, X + 9, Y - 27, X, Y - 32], SNOW_SHADE);
    // Mary, kneeling in blue
    disc(c, X - 9, Y - 14, 3.5, 'rgba(242,193,78,0.45)');
    R(c, X - 12, Y - 11, 6, 9, '#1f3f7a'); R(c, X - 9, Y - 11, 3, 9, '#183263');
    R(c, X - 11, Y - 16, 5, 5, '#1f3f7a'); R(c, X - 10, Y - 15, 3, 3, SKIN);
    // Joseph, standing with his staff
    disc(c, X + 9, Y - 17, 3.5, 'rgba(242,193,78,0.45)');
    R(c, X + 6, Y - 14, 6, 12, '#7a5a3a'); R(c, X + 9, Y - 14, 3, 12, '#654a30');
    R(c, X + 7, Y - 19, 4, 5, '#5a3a1e'); R(c, X + 8, Y - 18, 2, 3, SKIN); R(c, X + 8, Y - 16, 2, 1, '#4a3020');
    R(c, X + 12, Y - 21, 1, 19, '#a07a48'); R(c, X + 11, Y - 22, 2, 1, '#a07a48');
    // The manger, with the Christ child in swaddling clothes
    disc(c, X + 0.5, Y - 9, 3, 'rgba(242,193,78,0.55)');
    R(c, X - 5, Y - 6, 11, 3, '#8a5a32'); R(c, X - 5, Y - 3, 1, 3, '#6b4a2b'); R(c, X + 5, Y - 3, 1, 3, '#6b4a2b');
    R(c, X - 5, Y - 7, 11, 1, '#e0c060');
    R(c, X - 3, Y - 9, 6, 2, '#f1e6c8'); R(c, X + 2, Y - 10, 2, 2, SKIN);
    // A lamb outside
    R(c, X - 27, Y - 5, 7, 4, '#eeeae2'); R(c, X - 27, Y - 6, 6, 1, '#f7f4ee');
    R(c, X - 29, Y - 6, 3, 3, '#3a3029'); R(c, X - 26, Y - 1, 1, 2, '#3a3029'); R(c, X - 22, Y - 1, 1, 2, '#3a3029');
    // The star over the stable
    var g = 0.3 + 0.2 * Math.sin(t * 2.2);
    var sg = c.createRadialGradient(X + 0.5, Y - 45.5, 0, X + 0.5, Y - 45.5, 8);
    sg.addColorStop(0, 'rgba(255,225,140,' + g.toFixed(2) + ')'); sg.addColorStop(1, 'rgba(255,225,140,0)');
    R(c, X - 8, Y - 54, 17, 17, sg);
    R(c, X, Y - 51, 1, 12, BRIGHT_GOLD); R(c, X - 4, Y - 46, 9, 1, BRIGHT_GOLD); R(c, X - 1, Y - 47, 3, 3, '#fff3c4');
    R(c, X, Y - 39, 1, 2, 'rgba(242,193,78,0.6)');
  }

  function drawTree(c, o, t) {
    if (WINTER) { drawChristmasTree(c, o, t || 0); return; }
    shadow(c, o.x, o.y, 6);
    R(c, o.x - 1, o.y - 8, 2, 8, '#5a4026');
    R(c, o.x - 4, o.y - 34, 8, 28, '#3f5a2c'); R(c, o.x - 3, o.y - 39, 6, 6, '#3f5a2c'); R(c, o.x - 2, o.y - 42, 4, 4, '#3f5a2c');
    R(c, o.x - 4, o.y - 34, 3, 28, '#4f6e36'); R(c, o.x - 3, o.y - 39, 2, 6, '#4f6e36'); R(c, o.x + 2, o.y - 32, 2, 24, '#314820');
    if (WINTER) {
      R(c, o.x - 2, o.y - 42, 4, 2, SNOW); R(c, o.x - 3, o.y - 39, 6, 1, SNOW);
      R(c, o.x - 4, o.y - 33, 8, 2, SNOW); R(c, o.x - 4, o.y - 25, 8, 1, SNOW); R(c, o.x - 4, o.y - 17, 8, 1, SNOW);
      R(c, o.x + 1, o.y - 24, 3, 1, SNOW_SHADE); R(c, o.x + 1, o.y - 16, 3, 1, SNOW_SHADE);
    }
  }

  // Winter: snow falling over the hill, and footprints that fill back in
  var snowfall = [], prints = [], lastSnowT = 0, stepGap = 0, lastStep = null;
  if (WINTER) {
    var snowRnd = seeded(77);
    for (var sf = 0; sf < 110; sf++) {
      var near = snowRnd() < 0.3;
      snowfall.push({ x: snowRnd() * VW, y: snowRnd() * OUT_H, v: near ? 20 + snowRnd() * 8 : 9 + snowRnd() * 6,
        size: near ? 2 : 1, ph: snowRnd() * 7, a: near ? 0.95 : 0.7 });
    }
  }
  function drawSnowfall(c, t, top, h) {
    var dt = Math.min(0.05, Math.max(0, t - lastSnowT));
    lastSnowT = t;
    for (var i = 0; i < snowfall.length; i++) {
      var f = snowfall[i];
      f.y += f.v * dt;
      if (f.y > h) { f.y -= h + 4; f.x = Math.random() * VW; }
      var x = (f.x + Math.sin(t * 0.8 + f.ph) * 3 + VW) % VW;
      c.fillStyle = 'rgba(255,255,255,' + f.a + ')';
      c.fillRect(Math.round(x), Math.round(top + f.y), f.size, f.size);
    }
  }
  function footprints(c, t) {
    if (outside && player.moving) {
      if (lastStep) stepGap += Math.hypot(player.x - lastStep.x, player.y - lastStep.y);
      if (stepGap > 5) {
        stepGap = 0;
        var side = (prints.length % 2) ? 1.5 : -1.5, horiz = player.dir === 1 || player.dir === 2;
        prints.push({ x: player.x + (horiz ? 0 : side), y: player.y - 1 + (horiz ? side * 0.6 : 0), t: t });
        if (prints.length > 80) prints.shift();
      }
    }
    lastStep = { x: player.x, y: player.y };
    for (var i = 0; i < prints.length; i++) {
      var age = (t - prints[i].t) / 14;
      if (age >= 1) continue;
      c.fillStyle = 'rgba(110,130,165,' + (0.4 * (1 - age)).toFixed(2) + ')';
      c.fillRect(Math.round(prints[i].x - 1), Math.round(prints[i].y), 2, 1);
    }
  }

  function renderOutside(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(bgOut, 0, -Math.round(camY * K));
    ctx.setTransform(K, 0, 0, K, 0, -Math.round(camY * K));
    if (WINTER) footprints(ctx, t);
    var list = [{ y: player.y, draw: drawPlayer }, { y: FLAG.y, draw: function (c) { drawFlag(c, t); } }, { y: WARRIOR.y, draw: drawWarrior }];
    trees.forEach(function (o) { list.push({ y: o.y, draw: function (c) { drawTree(c, o, t); } }); });
    if (WINTER) list.push({ y: NATIVITY.y, draw: function (c) { drawNativity(c, NATIVITY.x, NATIVITY.y, t); } });
    list.sort(function (a, b) { return a.y - b.y; });
    list.forEach(function (o) { o.draw(ctx); });
    if (WINTER) drawSnowfall(ctx, t, 0, OUT_H);
  }

  // ---- The pit below the chapel, where Saint Gregory tells his story ----
  var PIT_H = 220, inPit = false;
  var bgPit = document.createElement('canvas');
  var GREGORY = { x: 120, y: 100 }, LADDER = { x: 142, y: 118 }, LAMP = { x: 86, y: 114 };
  var fade = { a: 0, to: null };   // fade to black while climbing down or up

  function canStandPit(x, y) {
    if (Math.pow((x - 120) / 72, 2) + Math.pow((y - 134) / 60, 2) > 1) return false;   // the round floor
    if (Math.abs(x - GREGORY.x) < 9 && y > GREGORY.y - 6 && y < GREGORY.y + 3) return false;
    if (Math.abs(x - LADDER.x) < 8 && y > LADDER.y - 6 && y < LADDER.y + 2) return false;
    return true;
  }

  var pitThings = [
    { x: GREGORY.x, y: GREGORY.y + 8, r: 17, label: 'Speak with Saint Gregory', pages: [
      'Peace to you, child. Do not be afraid of the dark. I have lived in it a long time. I am Grigor. One day they will call me the Illuminator.',
      'My father, Anak, killed King Khosrov of Armenia. I was an infant then. I was carried away to Caesarea and raised there in the faith of Christ.',
      'As a man I came back to serve Khosrov’s son, King Trdat, hoping my service could repay what my father had done.',
      'The king ordered me to lay wreaths before the goddess Anahit. I would not. Then he learned whose son I was. He had me tortured and thrown into this pit to be forgotten.',
      'Thirteen years I have been here. A widow from the town lowers a loaf of bread to me each day. By that bread, and by the grace of God, I live.',
      'Above us, the king put to death the holy maidens Hripsime and Gayane and their companions. After that a madness took him, and he ran wild like a boar of the forest.',
      'His sister, Khosrovidukht, was shown in a dream that only the prisoner in the pit could heal him. So they will let down a rope, and find me alive.',
      'The king will be healed, and baptised with his whole court. In the year 301, Armenia will become the first nation to take the faith of Christ as its own.',
      'I will be made the first Catholicos. And where I see the Only-Begotten descend in a vision of light, we will build Holy Etchmiadzin.',
      'Now climb back to the light, and carry it further. That is what your name means, is it not? Arakyal. One who is sent.'
    ].map(function (text) { return { title: 'Սուրբ Գրիգոր Լուսավորիչ — Saint Gregory the Illuminator', text: text }; }) },
    { x: LADDER.x, y: LADDER.y + 6, r: 11, label: 'Climb back up', ascend: true }
  ];

  function musicVolume() { return muted ? 0 : VOLUME * (inPit ? 0.5 : 1); }
  function setPlace(to) {
    inPit = to === 'pit';
    if (inPit) { player.x = 122; player.y = 152; player.dir = 3; }
    else { player.x = 182; player.y = 250; player.dir = 2; }
    if (audio) audio.master.gain.setTargetAtTime(musicVolume(), audio.ctx.currentTime, 0.5);
  }
  function travel(to) { if (!fade.to) fade.to = to; }
  function drawFade() {
    if (fade.a <= 0) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = 'rgba(0,0,0,' + fade.a.toFixed(3) + ')';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  function buildPit() {
    bgPit.width = VW * K; bgPit.height = PIT_H * K;
    var c = bgPit.getContext('2d'), rnd = seeded(13), x, y;
    c.setTransform(K, 0, 0, K, 0, 0);
    R(c, 0, 0, VW, PIT_H, '#050403');
    // Round stone wall, seen from above with its far side rising behind the floor
    c.save(); c.beginPath(); c.arc(120, 116, 98, 0, 7); c.clip();
    stone(c, rnd, 20, 16, 200, 200);
    R(c, 20, 16, 200, 200, 'rgba(0,0,0,0.3)');
    c.restore();
    c.save(); c.beginPath(); c.ellipse(120, 132, 80, 70, 0, 0, 7); c.clip();
    var slabs = ['#6b5f52', '#655a4e', '#70645a', '#5f554a'];
    for (y = 56; y < 208; y += 16) for (x = 36; x < 204; x += 16) {
      R(c, x, y, 16, 16, '#3b332c'); R(c, x, y, 15, 15, slabs[(rnd() * 4) | 0]);
      if (rnd() < 0.25) R(c, x + 2 + ((rnd() * 10) | 0), y + 3 + ((rnd() * 9) | 0), 3, 1, 'rgba(0,0,0,0.2)');
    }
    c.restore();
    c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 3; c.beginPath(); c.ellipse(120, 132, 80, 70, 0, 0, 7); c.stroke();
    // Straw bed, the widow's bread on a cloth, a few fallen stones, and the lamp's clay bowl
    R(c, 50, 152, 36, 14, '#8a7340'); R(c, 50, 152, 36, 2, '#a38a50'); R(c, 50, 164, 36, 2, '#6e5a30');
    for (x = 54; x < 84; x += 5) R(c, x, 155, 1, 8, 'rgba(60,45,15,0.35)');
    disc(c, 166, 152, 6, '#d8cdb8'); R(c, 162, 149, 8, 4, '#b07a3c'); R(c, 163, 149, 6, 1, '#c99555');
    [[172, 108, 6], [64, 122, 5], [150, 184, 6], [96, 186, 4]].forEach(function (s) {
      R(c, s[0], s[1], s[2], s[2] - 2, '#5c554e'); R(c, s[0], s[1], s[2], 1, '#7a7269');
    });
    R(c, LAMP.x - 3, LAMP.y - 2, 6, 3, '#8a5a3a'); R(c, LAMP.x - 2, LAMP.y - 3, 4, 1, '#a8714a');
    // Rope ladder hanging down from the opening above
    R(c, LADDER.x - 4, 0, 1, LADDER.y, '#8a6a3a'); R(c, LADDER.x + 3, 0, 1, LADDER.y, '#8a6a3a');
    for (y = 4; y < LADDER.y; y += 6) R(c, LADDER.x - 4, y, 8, 1, '#a8854e');
  }

  function drawGregory(c, t) {
    var x = GREGORY.x - 6, y = GREGORY.y - 20, ROBE = '#5c4630', WHITE = '#e6e2d8';
    shadow(c, GREGORY.x, GREGORY.y, 6);
    c.strokeStyle = BRIGHT_GOLD; c.lineWidth = 1; c.beginPath(); c.arc(GREGORY.x, y + 4.5, 7.5, 0, 7); c.stroke();
    R(c, x + 2, y + 9, 8, 11, ROBE); R(c, x + 1, y + 14, 10, 6, ROBE); R(c, x + 9, y + 9, 1, 11, '#45341f');
    R(c, x + 4, y + 2, 4, 5, SKIN);
    R(c, x + 3, y + 1, 6, 2, WHITE); R(c, x + 3, y + 3, 1, 3, WHITE); R(c, x + 8, y + 3, 1, 3, WHITE);
    if (t % 5 > 0.15) { R(c, x + 4, y + 4, 1, 1, '#1d1410'); R(c, x + 7, y + 4, 1, 1, '#1d1410'); }   // blinks
    R(c, x + 4, y + 6, 4, 6, WHITE); R(c, x + 5, y + 12, 2, 1, WHITE);
    R(c, x + 5, y + 14, 2, 2, SKIN);
  }

  function renderPit(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#050403'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bgPit, 0, -Math.round(camY * K));
    ctx.setTransform(K, 0, 0, K, 0, -Math.round(camY * K));
    var list = [{ y: player.y, draw: drawPlayer }, { y: GREGORY.y, draw: function (c) { drawGregory(c, t); } }];
    list.sort(function (a, b) { return a.y - b.y; });
    list.forEach(function (o) { o.draw(ctx); });
    flame(ctx, LAMP.x, LAMP.y - 3, t, 4);

    // A shaft of daylight from the opening, the lamp, and a soft glow around the saint
    ctx.globalCompositeOperation = 'lighter';
    disc(ctx, 122, 140, 44, 'rgba(255,236,190,0.08)'); disc(ctx, 122, 140, 28, 'rgba(255,236,190,0.07)');
    disc(ctx, LAMP.x, LAMP.y - 4, 14, 'rgba(255,170,60,0.12)');
    disc(ctx, GREGORY.x, GREGORY.y - 14, 16, 'rgba(242,193,78,0.10)');
    ctx.globalCompositeOperation = 'source-over';

    var d = dark.getContext('2d'), flick = Math.sin(t * 7) * 1.5;
    d.setTransform(1, 0, 0, 1, 0, 0);
    d.globalCompositeOperation = 'source-over';
    d.clearRect(0, 0, dark.width, dark.height);
    d.fillStyle = 'rgba(4,3,2,0.78)'; d.fillRect(0, 0, dark.width, dark.height);
    d.globalCompositeOperation = 'destination-out';
    d.setTransform(K, 0, 0, K, 0, -Math.round(camY * K));
    light(d, 122, 140, 66, 0.95); light(d, 132, 60, 46, 0.5);
    light(d, LAMP.x, LAMP.y - 4, 34 + flick, 0.85);
    light(d, GREGORY.x, GREGORY.y - 10, 34, 0.75);
    light(d, player.x, player.y - 8, 30, 0.5);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(dark, 0, 0);
  }

  // ---- Look-closer panel ----
  var dialogEl = document.getElementById('dialog'), picEl = document.getElementById('picture');
  var promptEl = document.getElementById('prompt'), actEl = document.getElementById('act');
  var dialog = null;

  function drawPicture(kind) {
    var c = picEl.getContext('2d'), k = 3;
    c.setTransform(k, 0, 0, k, 0, 0);
    if (kind === 'ararat') { drawArarat(c); return; }
    if (kind === 'nativity') {
      var night = c.createLinearGradient(0, 0, 0, 84);
      night.addColorStop(0, '#0b1230'); night.addColorStop(1, '#2c3d6e');
      R(c, 0, 0, 200, 84, night);
      var sr = seeded(41);
      for (var si = 0; si < 40; si++) R(c, (sr() * 200) | 0, (sr() * 60) | 0, 1, 1, 'rgba(255,255,255,' + (0.3 + sr() * 0.6).toFixed(2) + ')');
      R(c, 0, 84, 200, 26, SNOW); R(c, 0, 84, 200, 2, SNOW_SHADE);
      c.save(); c.translate(100, 104); c.scale(1.6, 1.6); drawNativity(c, 0, 0, 1); c.restore();
      return;
    }
    stone(c, seeded(7), 0, 0, 200, 110);
    R(c, 0, 0, 200, 110, 'rgba(8,5,3,0.55)');
    if (kind === 'icon') {
      c.save(); c.translate(60, 7); c.scale(2, 2); drawIcon(c, 0, 0); c.restore();
    } else {
      var glow = c.createRadialGradient(100, 55, 4, 100, 55, 90);
      glow.addColorStop(0, 'rgba(242,193,78,0.28)'); glow.addColorStop(1, 'rgba(242,193,78,0)');
      R(c, 0, 0, 200, 110, glow);
      if (!drawEmblem(c, k, BRIGHT_GOLD, 0, 280, 1400, 300, 6, 35, 188, 40.3)) {
        R(c, 98, 25, 4, 60, BRIGHT_GOLD); R(c, 80, 42, 40, 4, BRIGHT_GOLD);
      }
    }
  }

  function showPage() {
    var page = dialog.pages[dialog.i], last = dialog.i === dialog.pages.length - 1;
    picEl.hidden = !page.pic;
    if (page.pic) drawPicture(page.pic);
    document.getElementById('dialog-title').textContent = page.title;
    document.getElementById('dialog-text').textContent = page.text;
    var hy = document.getElementById('dialog-hy'), say = document.getElementById('dialog-say');
    hy.hidden = !page.hy; hy.textContent = page.hy || '';
    say.hidden = !page.say; say.textContent = page.say || '';
    document.getElementById('dialog-text').className = page.hy ? 'en' : '';
    document.getElementById('dialog-more').textContent = (last ? (page.hy ? 'Amen' : 'Close') : 'Next') + (touch ? ' — tap' : ' — E or Space');
    dialogEl.hidden = false;
  }
  function openDialog(pages) { dialog = { pages: pages, i: 0 }; showPage(); }
  function closeDialog() { dialog = null; dialogEl.hidden = true; }

  function act() {
    if (!playing || fade.to) return;
    if (dialog) {
      if (++dialog.i < dialog.pages.length) showPage(); else closeDialog();
      return;
    }
    if (!nearby) return;
    if (nearby.descend) { travel('pit'); return; }
    if (nearby.ascend) { travel('church'); return; }
    if (nearby.leave) { window.location.href = '/'; return; }
    if (nearby.pray) { player.dir = 3; bell(); openDialog(HAYR_MER); return; }
    if (nearby.pages) { openDialog(nearby.pages); return; }
    var stand = stands[nearby.stand];
    if (stand.lit < MAX_CANDLES) {
      stand.lit++; bell();
      openDialog([{ title: 'A Candle', text: 'You light a candle and stand a moment in its glow.' }]);
    } else {
      openDialog([{ title: 'A Candle', text: 'The tray is full of light.' }]);
    }
  }

  // ---- Music: a slow chant-style melody over a held drone, made with Web Audio ----
  // (An original line in an Armenian church mode, not a recording of the hymn.)
  var MELODY = [
    [62, 2], [63, 1], [66, 1], [67, 2], [66, 1], [63, 1], [62, 4],
    [66, 1], [67, 1], [69, 2], [70, 1], [69, 1], [67, 2], [66, 1], [67, 1], [69, 4],
    [69, 2], [67, 1], [66, 1], [63, 2], [66, 1], [67, 1], [66, 2], [63, 2], [62, 4], [0, 2]
  ];
  var BEAT = 0.85, VOLUME = 0.55;
  var audio = null, muted = false;
  function hz(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }

  function startAudio() {
    if (audio) { audio.ctx.resume(); return; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    var ac = new AC();
    var master = ac.createGain();
    master.gain.value = 0;
    master.gain.linearRampToValueAtTime(muted ? 0 : VOLUME, ac.currentTime + 3);
    master.connect(ac.destination);
    // Stone-room echo from a burst of decaying noise
    var len = Math.floor(ac.sampleRate * 3.2), ir = ac.createBuffer(2, len, ac.sampleRate);
    for (var ch = 0; ch < 2; ch++) {
      var d = ir.getChannelData(ch);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
    }
    var echo = ac.createConvolver(), wet = ac.createGain(), bus = ac.createGain();
    echo.buffer = ir; wet.gain.value = 0.5;
    bus.connect(master); bus.connect(echo); echo.connect(wet); wet.connect(master);
    var soften = ac.createBiquadFilter();
    soften.type = 'lowpass'; soften.frequency.value = 1200; soften.connect(bus);
    // Drone on D, with the fifth above
    [[38, 'sine', 0.16], [50, 'triangle', 0.09], [57, 'triangle', 0.05]].forEach(function (n) {
      var o = ac.createOscillator(), g = ac.createGain();
      o.type = n[1]; o.frequency.value = hz(n[0]); g.gain.value = n[2];
      o.connect(g); g.connect(soften); o.start();
    });
    audio = { ctx: ac, master: master, bus: bus, soften: soften, next: ac.currentTime + 1.5, i: 0 };
    setInterval(schedule, 200);
    schedule();
  }

  function sing(midi, at, dur) {
    var ac = audio.ctx, g = ac.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(0.05, at + 0.35);
    g.gain.setTargetAtTime(0, at + dur, 0.35);
    g.connect(audio.soften);
    [[0, 'sawtooth', -7], [0, 'sawtooth', 7], [-12, 'sine', 0]].forEach(function (v) {
      var o = ac.createOscillator();
      o.type = v[1]; o.frequency.value = hz(midi + v[0]); o.detune.value = v[2];
      o.connect(g); o.start(at); o.stop(at + dur + 2.5);
    });
  }

  function schedule() {
    while (audio.next < audio.ctx.currentTime + 1.2) {
      var note = MELODY[audio.i];
      if (note[0]) sing(note[0], audio.next, note[1] * BEAT);
      audio.next += note[1] * BEAT;
      audio.i = (audio.i + 1) % MELODY.length;
    }
  }

  function bell() {
    if (!audio) return;
    var ac = audio.ctx, at = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
    o.type = 'triangle'; o.frequency.value = hz(86);
    g.gain.setValueAtTime(0.12, at); g.gain.exponentialRampToValueAtTime(0.001, at + 1.6);
    o.connect(g); g.connect(audio.bus); o.start(at); o.stop(at + 1.7);
  }

  var soundBtn = document.getElementById('sound');
  function toggleSound() {
    muted = !muted;
    soundBtn.textContent = muted ? 'Music off' : 'Music on';
    soundBtn.setAttribute('aria-pressed', String(!muted));
    if (audio) audio.master.gain.setTargetAtTime(musicVolume(), audio.ctx.currentTime, 0.2);
  }
  soundBtn.addEventListener('click', toggleSound);
  document.addEventListener('visibilitychange', function () {
    if (!audio) return;
    if (document.hidden) audio.ctx.suspend(); else audio.ctx.resume();
  });

  // ---- Input ----
  var keys = {}, pad = { x: 0, y: 0 };
  var touch = window.matchMedia('(pointer: coarse)').matches;
  var playing = false;
  var MOVE_KEYS = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };

  function useTouch() {
    if (document.body.classList.contains('touch')) return;
    touch = true; document.body.classList.add('touch'); resize();
  }
  window.addEventListener('touchstart', useTouch, { passive: true });

  window.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (MOVE_KEYS[e.code]) { keys[MOVE_KEYS[e.code]] = true; e.preventDefault(); return; }
    if (e.code === 'KeyM') { toggleSound(); return; }
    if (e.code === 'Escape' && dialog) { closeDialog(); return; }
    if (e.code === 'KeyE' || e.code === 'Space' || e.code === 'Enter') {
      if (e.target.tagName === 'BUTTON' || e.target.tagName === 'A') return;   // let buttons and links work
      e.preventDefault();
      if (!e.repeat) { if (playing) act(); else enter(); }
    }
  });
  window.addEventListener('keyup', function (e) { if (MOVE_KEYS[e.code]) keys[MOVE_KEYS[e.code]] = false; });
  window.addEventListener('blur', function () { keys = {}; });

  var padEl = document.getElementById('pad'), knob = padEl.firstElementChild;
  function padMove(e) {
    var b = padEl.getBoundingClientRect(), r = b.width / 2;
    var dx = (e.clientX - b.left - r) / r, dy = (e.clientY - b.top - r) / r;
    var len = Math.hypot(dx, dy);
    if (len > 1) { dx /= len; dy /= len; }
    pad.x = len < 0.2 ? 0 : dx; pad.y = len < 0.2 ? 0 : dy;
    knob.style.transform = 'translate(' + dx * r * 0.6 + 'px,' + dy * r * 0.6 + 'px)';
  }
  function padEnd() { pad.x = pad.y = 0; knob.style.transform = ''; }
  padEl.addEventListener('pointerdown', function (e) { padEl.setPointerCapture(e.pointerId); padMove(e); });
  padEl.addEventListener('pointermove', function (e) { if (padEl.hasPointerCapture(e.pointerId)) padMove(e); });
  padEl.addEventListener('pointerup', padEnd);
  padEl.addEventListener('pointercancel', padEnd);
  actEl.addEventListener('click', act);
  dialogEl.addEventListener('click', act);

  function enter() {
    if (playing) return;
    playing = true;
    document.getElementById('title').hidden = true;
    document.body.classList.add('playing');
    startAudio();
    canvas.focus();
  }
  document.getElementById('enter').addEventListener('click', enter);

  // ---- Sizing: whole pixels on big screens, fit-to-width on phones ----
  function resize() {
    var availW = window.innerWidth;
    var availH = window.innerHeight - 44 - (touch ? 160 : 0);
    scale = Math.min(availW / VW, availH / 190);
    if (scale >= 2) scale = Math.floor(scale);
    viewH = Math.min(SCENE_H, Math.floor(availH / scale));
    var k = Math.max(2, Math.min(5, Math.ceil(scale * (window.devicePixelRatio || 1))));
    canvas.width = VW * k; canvas.height = viewH * k;
    canvas.style.width = VW * scale + 'px'; canvas.style.height = viewH * scale + 'px';
    dark.width = canvas.width; dark.height = canvas.height;
    if (k !== K) { K = k; buildBackground(); }
  }
  window.addEventListener('resize', resize);

  // ---- Frame ----
  var motes = [], moteRnd = seeded(12);
  for (var m = 0; m < 26; m++) motes.push({ side: m % 2, u: moteRnd(), v: moteRnd(), s: 0.02 + moteRnd() * 0.03 });

  function update(dt) {
    var dx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0) + pad.x;
    var dy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0) + pad.y;
    var len = Math.hypot(dx, dy);
    player.moving = !dialog && !fade.to && len > 0.1;
    if (player.moving) {
      if (len > 1) { dx /= len; dy /= len; }
      player.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1 : 2) : (dy < 0 ? 3 : 0);
      var nx = player.x + dx * 62 * dt, ny = player.y + dy * 62 * dt;
      if (canStand(nx, player.y)) player.x = nx;
      if (canStand(player.x, ny)) player.y = ny;
      player.walk += dt;
    }
    // Through the church door, in either direction
    // Climbing down to the pit or back up, behind a fade to black
    if (fade.to) {
      fade.a += dt * 2.5;
      if (fade.a >= 1) { fade.a = 1; setPlace(fade.to); fade.to = null; }
    } else if (fade.a > 0) {
      fade.a = Math.max(0, fade.a - dt * 2.5);
    }
    if (!outside && player.y > 322) { outside = true; player.x = 60; player.y = 302; player.dir = 0; }
    else if (outside && player.y < 292 && player.x < 108) { outside = false; player.x = 120; player.y = 316; player.dir = 3; }

    nearby = null;
    var best = 1e9;
    (inPit ? pitThings : outside ? outThings : things).forEach(function (th) {
      var d = Math.hypot(player.x - th.x, player.y - th.y);
      if (d < th.r && d < best) { best = d; nearby = th; }
    });
    var show = playing && nearby && !dialog && !fade.to;
    promptEl.hidden = !show;
    if (show) promptEl.innerHTML = '<kbd>E</kbd> ' + nearby.label;
    actEl.classList.toggle('ready', !!show);
    actEl.textContent = dialog ? 'Next' : nearby && nearby.pray ? 'Pray' : nearby && nearby.stand !== undefined ? 'Light' : nearby && nearby.leave ? 'Leave' : 'Look';

    // The view slides from the door up to the top of the apse as you walk to the altar
    camY = (SCENE_H - viewH) * Math.max(0, Math.min(1, (player.y - 165) / 125));
    if (outside) camY = Math.max(0, Math.min(OUT_H - viewH, player.y - 14 - viewH * 0.6));
    if (inPit) camY = viewH >= PIT_H ? (PIT_H - viewH) / 2 : Math.max(0, Math.min(PIT_H - viewH, player.y - 14 - viewH * 0.55));
    camY = Math.round(camY * K) / K;
  }

  function light(c, x, y, r, strength) {
    var g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(0,0,0,' + strength + ')'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
  }

  function ray(c, pts) {
    var g = c.createLinearGradient(0, 92, 0, 214);
    g.addColorStop(0, 'rgba(255,230,170,0.22)'); g.addColorStop(1, 'rgba(255,230,170,0)');
    poly(c, pts, g);
  }

  function render(t) {
    if (inPit) { renderPit(t); return; }
    if (outside) { renderOutside(t); return; }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(bg, 0, -Math.round(camY * K));
    ctx.setTransform(K, 0, 0, K, 0, -Math.round(camY * K));

    // Draw back to front, so you can walk behind columns
    var list = [{ y: player.y, draw: drawPlayer }, { y: priest.y, draw: function (c) { drawPriest(c, t); } }, { y: 255, draw: drawKhachkar }];
    columns.forEach(function (o) { list.push({ y: o.y, draw: function (c) { drawColumn(c, o); } }); });
    stands.forEach(function (o) { list.push({ y: o.y, draw: function (c) { drawStand(c, o, t); } }); });
    list.sort(function (a, b) { return a.y - b.y; });
    list.forEach(function (o) { o.draw(ctx); });

    if (WINTER) [[28, 40], [188, 40]].forEach(function (wpos) {
      ctx.save();
      ctx.beginPath(); ctx.moveTo(wpos[0], wpos[1] + 52); ctx.lineTo(wpos[0], wpos[1] + 12);
      ctx.arc(wpos[0] + 12, wpos[1] + 12, 12, Math.PI, 0); ctx.lineTo(wpos[0] + 24, wpos[1] + 52); ctx.closePath();
      ctx.clip();
      for (var i = 0; i < 9; i++) {
        var fy = ((i * 0.37 + t * (0.18 + (i % 3) * 0.05)) % 1) * 56, fx = (i * 7.3 + Math.sin(t + i) * 2 + 24) % 24;
        R(ctx, Math.round(wpos[0] + fx), Math.round(wpos[1] - 2 + fy), 1, 1, 'rgba(255,255,255,0.9)');
      }
      ctx.restore();
    });
    R(ctx, 97, 91, 2, 3, '#ffb84a'); R(ctx, 141, 91, 2, 3, '#ffb84a');
    flame(ctx, 97, 94, t, 1); flame(ctx, 142, 94, t, 2);

    // Daylight from the windows, with dust drifting in it
    ctx.globalCompositeOperation = 'lighter';
    ray(ctx, [28, 92, 52, 92, 96, 214, 44, 214]);
    ray(ctx, [188, 92, 212, 92, 196, 214, 144, 214]);
    motes.forEach(function (mo) {
      var v = (mo.v + t * mo.s) % 1, y = 96 + v * 110;
      var x0 = mo.side ? 188 - v * 44 : 28 + v * 16, w = 24 + v * 28;
      var x = x0 + ((mo.u + Math.sin(t * 0.4 + mo.u * 9) * 0.04 + 1) % 1) * w;
      R(ctx, Math.round(x), Math.round(y), 1, 1, 'rgba(255,240,200,' + (0.5 * (1 - v)).toFixed(2) + ')');
    });
    stands.forEach(function (o) { if (o.lit) disc(ctx, o.x, o.y - 20, 12 + o.lit, 'rgba(255,170,60,0.10)'); });
    disc(ctx, 120, 96, 30, 'rgba(255,170,60,0.06)');
    ctx.globalCompositeOperation = 'source-over';

    // Shadow over the room, opened up around each light
    var d = dark.getContext('2d'), flick = Math.sin(t * 7) * 1.5;
    d.setTransform(1, 0, 0, 1, 0, 0);
    d.globalCompositeOperation = 'source-over';
    d.clearRect(0, 0, dark.width, dark.height);
    d.fillStyle = 'rgba(8,5,3,0.55)'; d.fillRect(0, 0, dark.width, dark.height);
    d.globalCompositeOperation = 'destination-out';
    d.setTransform(K, 0, 0, K, 0, -Math.round(camY * K));
    light(d, 40, 70, 84, 0.9); light(d, 200, 70, 84, 0.9);
    light(d, 60, 170, 60, 0.45); light(d, 180, 170, 60, 0.45);
    light(d, 120, 80, 92, 0.95); light(d, 120, 150, 64, 0.6);
    stands.forEach(function (o) { if (o.lit) light(d, o.x, o.y - 12, 34 + o.lit * 2 + flick, 0.85); });
    light(d, 120, 322, 60, 0.85);
    light(d, player.x, player.y - 8, 34, 0.5);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(dark, 0, 0);
  }

  var last = 0;
  function frame(now) {
    var t = now / 1000, dt = Math.min(0.05, t - last);
    last = t;
    update(dt);
    render(t);
    drawFade();
    requestAnimationFrame(frame);
  }

  if (touch) document.body.classList.add('touch');
  resize();
  requestAnimationFrame(frame);
})();
