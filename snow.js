/* Winter snow: falling flakes that settle in little drifts on the tops of photos,
   buttons and panels.
   - Falling flakes and flying snowballs are drawn on one fixed canvas over the page.
     Each drift is drawn on its own small canvas placed in the page itself, so it
     scrolls with its photo and never comes loose from the edge.
   - Runs December to February only; outside that the snowflake button stays hidden.
   - The snowflake button (.snow-toggle) turns it on and off; the choice is remembered.
   - Starts off for visitors who ask their device to reduce motion (they can turn it on).
   - With a mouse, moving over a drift starts a snowball. It rolls along the top edge
     under the pointer, picking up snow and growing; click to throw it.
     If it gets too big it wobbles and collapses back into a heap of snow.
     On touch screens, tapping a drift scoops it up and tosses it.
     Snowballs burst where they land and leave a bit of snow.
   - Never blocks taps, and pauses while the tab is hidden. */
(function () {
  var month = new Date().getMonth(); // 0 = January
  if (month > 1 && month < 11) return; // only Dec, Jan, Feb

  var KEY = 'arakyal-snow';
  var LEDGES = '.card-media, .btn, .order-open, .insta-cell, .panel, .story-photo, .giving-panel, .gallery-main, .look img, footer';
  var COL = 4;        // drift resolution in px
  var MAX_PILE = 7;   // tallest a drift can get, in px
  var ABOVE = 12;     // drift canvas height above the edge (pile plus its shadow)
  var BELOW = 3;      // and below it, for the soft shadow
  var GRAVITY = 1500; // px per second squared, for snowballs
  var MAX_BALL = 26;  // biggest snowball radius, in px
  var CRUMBLE = 0.5;  // seconds a too-big snowball wobbles before it collapses

  var toggles = Array.prototype.slice.call(document.querySelectorAll('.snow-toggle'));
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var saved = null;
  try { saved = localStorage.getItem(KEY); } catch (e) {}
  var on = saved ? saved === 'on' : !reduce;

  var canvas, ctx, layer, flakes = [], ledges = [], live = [], w = 0, h = 0, dpr = 1, last = 0, raf = 0, ledgeTimer = 0;
  var balls = [], bits = [], held = null, grabbing = false, pointer = null, wasLight = null;
  var piles = new WeakMap();   // element -> Float32Array of drift heights
  var drifts = [];             // { el, cv, cx, l, t, wd } drift canvases in the page

  function isLight() { return document.documentElement.dataset.theme === 'light'; }
  function ballRadius(snow) { return Math.min(MAX_BALL, 3 + Math.sqrt(snow) * 1.3); }

  function makeFlake(anywhere) {
    var r = 1.2 + Math.random() * 2.6; // bigger flakes are nearer, so fall faster
    return {
      x: Math.random() * w,
      y: anywhere ? Math.random() * h : -10,
      r: r,
      vy: 18 + r * 16 + Math.random() * 10, // px per second
      sway: 10 + Math.random() * 22,
      phase: Math.random() * Math.PI * 2,
      speed: 0.4 + Math.random() * 0.8,
      a: 0.6 + Math.random() * 0.4,
      py: null // last drawn height, to detect landing
    };
  }

  // The drift on top of an element: one height per COL px, kept until the page closes
  function pileFor(el, width) {
    var cols = Math.max(1, Math.ceil(width / COL));
    var p = piles.get(el);
    if (!p || p.length !== cols) { p = new Float32Array(cols); p.dirty = true; piles.set(el, p); }
    return p;
  }

  function driftFor(el) {
    for (var i = 0; i < drifts.length; i++) if (drifts[i].el === el) return drifts[i];
    var cv = document.createElement('canvas');
    cv.setAttribute('aria-hidden', 'true');
    cv.style.cssText = 'position:absolute;pointer-events:none;';
    layer.appendChild(cv);
    var d = { el: el, cv: cv, cx: cv.getContext('2d'), l: null, t: null, wd: 0 };
    drifts.push(d);
    return d;
  }

  function findLedges() {
    ledges = Array.prototype.slice.call(document.querySelectorAll(LEDGES)).filter(function (el) {
      return el.offsetWidth > 40 && el.offsetHeight > 20 && !el.closest('dialog, .drawer');
    });
    // Drop drifts whose element has gone or is hidden now
    drifts = drifts.filter(function (d) {
      if (ledges.indexOf(d.el) !== -1) return true;
      d.cv.remove();
      return false;
    });
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth; h = window.innerHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var target = Math.min(w < 760 ? 45 : 100, Math.round(w * h / 14000));
    while (flakes.length < target) flakes.push(makeFlake(true));
    flakes.length = target;
    findLedges();
    drifts.forEach(function (d) { d.wd = 0; }); // resize their canvases on next draw
  }

  // Where the ledges near the screen are right now (they move as the page scrolls)
  function measure() {
    live = [];
    for (var n = 0; n < ledges.length; n++) {
      var r = ledges[n].getBoundingClientRect();
      if (r.bottom < -200 || r.top > h + 200 || r.width < 40) continue;
      live.push({ el: ledges[n], l: r.left, r: r.right, t: r.top, b: r.bottom, p: pileFor(ledges[n], r.width) });
    }
  }

  // Draw each drift on its own canvas, pinned in the page right on its element's top edge
  function drawDrifts(light) {
    var o = layer.getBoundingClientRect();
    var themeChanged = light !== wasLight;
    wasLight = light;
    for (var q = 0; q < live.length; q++) {
      var D = live[q], p = D.p, any = false;
      for (var z = 0; z < p.length; z++) if (p[z] > 0.3) { any = true; break; }
      if (!any && !drifts.some(function (d) { return d.el === D.el; })) continue;
      var d = driftFor(D.el);
      var wd = Math.ceil(D.r - D.l);
      var L = Math.round((D.l - o.left) * 10) / 10, T = Math.round((D.t - o.top) * 10) / 10;
      if (L !== d.l || T !== d.t) {
        d.cv.style.transform = 'translate(' + L + 'px,' + (T - ABOVE) + 'px)';
        d.l = L; d.t = T;
      }
      if (wd !== d.wd) {
        d.wd = wd;
        d.cv.width = Math.round(wd * dpr); d.cv.height = Math.round((ABOVE + BELOW) * dpr);
        d.cv.style.width = wd + 'px'; d.cv.style.height = (ABOVE + BELOW) + 'px';
        d.cx.setTransform(dpr, 0, 0, dpr, 0, 0);
        p.dirty = true;
      }
      if (!p.dirty && !themeChanged) continue;
      p.dirty = false;
      var c = d.cx;
      c.clearRect(0, 0, wd, ABOVE + BELOW);
      if (!any) continue;
      c.fillStyle = light ? '#ffffff' : 'rgba(250, 251, 255, 0.95)';
      c.shadowColor = light ? 'rgba(40, 60, 90, 0.28)' : 'rgba(0, 0, 0, 0.3)';
      c.shadowBlur = 3;
      c.beginPath();
      c.moveTo(0, ABOVE + 0.5);
      for (var s = 0; s < p.length; s++) c.lineTo(Math.min(s * COL + COL / 2, wd), ABOVE - p[s]);
      c.lineTo(wd, ABOVE + 0.5);
      c.closePath();
      c.fill();
    }
  }

  function deposit(p, i, amount) {
    // Spread each flake over a few columns so drifts come out rounded, not spiky
    for (var k = -2; k <= 2; k++) {
      var j = i + k;
      if (j < 0 || j >= p.length) continue;
      p[j] = Math.min(MAX_PILE, p[j] + amount * (k === 0 ? 1 : (k === -1 || k === 1) ? 0.6 : 0.25));
    }
    p.dirty = true;
  }

  function colAt(L, x) { return Math.min(L.p.length - 1, Math.max(0, Math.floor((x - L.l) / COL))); }

  // Which drift (if any) is under the pointer, with enough snow to make a ball
  function driftAt(x, y) {
    for (var m = 0; m < live.length; m++) {
      var L = live[m];
      if (x < L.l || x >= L.r) continue;
      var c = colAt(L, x);
      var ph = Math.max(L.p[c], c > 0 ? L.p[c - 1] : 0, c < L.p.length - 1 ? L.p[c + 1] : 0);
      if (ph >= 2 && y >= L.t - ph - 8 && y <= L.t + 2) return { L: L, c: c };
    }
    return null;
  }

  // Touch: scoop the snow around column c into a ball; the drift there is cleared
  function scoop(hit, x) {
    var p = hit.L.p, got = 0;
    for (var k = -6; k <= 6; k++) {
      var j = hit.c + k;
      if (j < 0 || j >= p.length) continue;
      var take = p[j] * (Math.abs(k) <= 3 ? 1 : 0.5);
      got += take; p[j] -= take;
    }
    p.dirty = true;
    var r = Math.max(4, ballRadius(got));
    return { x: x, y: hit.L.t - r, vx: 0, vy: 0, snow: got, r: r, spin: 0, track: [] };
  }

  // The ledge a carried ball should roll along: the one under the pointer,
  // anywhere over the element or a little above its top edge
  function ledgeUnder(x, y) {
    var best = null, bestD = 1e9;
    for (var m = 0; m < live.length; m++) {
      var L = live[m];
      if (x < L.l || x > L.r || y < L.t - 70 || y > L.b) continue;
      var dd = Math.abs(y - L.t);
      if (dd < bestD) { best = L; bestD = dd; }
    }
    return best;
  }

  // Move a carried ball: roll along the top edge under the pointer, picking up snow
  function carry(b, dt) {
    if (!pointer) return;
    // Too big: stop rolling, wobble, then fall in on itself
    if (b.crumble != null) {
      b.crumble += dt;
      if (b.crumble >= CRUMBLE) collapse(b);
      return;
    }
    if (b.r >= MAX_BALL - 0.6) { b.crumble = 0; return; }
    var L = ledgeUnder(pointer.x, pointer.y);
    var ease = Math.min(1, dt * 14), ox = b.x;
    b.ledge = L;
    if (L) {
      var tx = Math.max(L.l + b.r * 0.5, Math.min(L.r - b.r * 0.5, pointer.x));
      b.x += (tx - b.x) * ease;
      var c = colAt(L, b.x);
      b.y = L.t - L.p[c] - b.r + 1; // sits on the snow, right on the edge
      gather(b, L, dt);
    } else {
      // Off any edge: carried in the hand
      b.x += (pointer.x - b.x) * ease;
      b.y += (pointer.y - b.y) * ease;
      b.idle = b.snow >= 3 ? 0 : (b.idle || 0) + dt;
    }
    b.spin += (b.x - ox) / b.r; // turning as it rolls
    b.r += (ballRadius(b.snow) - b.r) * Math.min(1, dt * 8); // grow smoothly
    // A tiny ball started by brushing past a drift melts if you move on
    if (b.idle > 1.5) { balls.splice(balls.indexOf(b), 1); held = null; setGrab(false); }
  }

  function gather(b, L, dt) {
    var before = b.snow;
    var c0 = colAt(L, b.x - b.r * 0.9), c1 = colAt(L, b.x + b.r * 0.9);
    for (var j = c0; j <= c1; j++) {
      var take = Math.min(L.p[j], 45 * dt);
      if (take > 0) { L.p[j] -= take; b.snow += take * 0.6; }
    }
    if (b.snow > before) L.p.dirty = true;
    b.idle = b.snow > before || b.snow >= 3 ? 0 : (b.idle || 0) + dt;
  }

  // A snowball that got too big slumps into a heap of snow where it stood
  function collapse(b) {
    var L = b.ledge;
    for (var i = 0; i < 46; i++) {
      var a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * b.r;
      var x = b.x + Math.cos(a) * d, y = b.y + Math.sin(a) * d;
      bits.push({ x: x, y: y, vx: (x - b.x) * (2 + Math.random() * 4), vy: -40 + Math.random() * 80,
        r: 1 + Math.random() * 2.4, life: 0.35 + Math.random() * 0.4, age: 0, floor: L ? L.t - 1 : null });
    }
    if (L) {
      var c0 = colAt(L, b.x - b.r * 1.4), c1 = colAt(L, b.x + b.r * 1.4), mid = colAt(L, b.x);
      for (var j = c0; j <= c1; j++) {
        var k = 1 - Math.abs(j - mid) / (c1 - c0 + 1) * 2;
        L.p[j] = Math.min(MAX_PILE, L.p[j] + MAX_PILE * Math.max(0.25, k));
      }
      L.p.dirty = true;
    }
    balls.splice(balls.indexOf(b), 1);
    held = null;
    setGrab(false);
  }

  function splat(b, L) {
    var count = Math.round(10 + b.r * 1.5);
    for (var i = 0; i < count; i++) {
      var ang = -Math.PI * Math.random();
      var sp = 60 + Math.random() * (120 + b.r * 10);
      bits.push({ x: b.x, y: b.y, vx: Math.cos(ang) * sp + b.vx * 0.15, vy: Math.sin(ang) * sp, r: 0.8 + Math.random() * 1.8, life: 0.5 + Math.random() * 0.4, age: 0 });
    }
    if (L) deposit(L.p, colAt(L, b.x), b.r * 0.6);
  }

  // A snowball with a little texture that turns as it rolls; the light stays put
  var SPECKS = [[0.55, 0.3, 0.13], [0.35, 2.2, 0.1], [0.7, 3.6, 0.09], [0.2, 4.8, 0.08], [0.62, 5.5, 0.11], [0.45, 1.3, 0.07]];
  function drawBall(b, light) {
    ctx.save();
    if (b.crumble != null) {
      // shiver and sag before it gives way
      var k = b.crumble / CRUMBLE, sq = 0.18 * k * k;
      ctx.translate(b.x + Math.sin(b.crumble * 55) * 1.6 * k, b.y + b.r * sq);
      ctx.scale(1 + sq, 1 - sq);
      ctx.translate(-b.x, -b.y);
    }
    var g = ctx.createRadialGradient(b.x - b.r * 0.35, b.y - b.r * 0.4, b.r * 0.1, b.x, b.y, b.r);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(1, light ? '#d3dbe6' : '#dde3ec');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.clip();
    ctx.shadowColor = 'transparent';
    ctx.translate(b.x, b.y);
    ctx.rotate(b.spin);
    // packed-snow lumps and a seam, so the turning shows
    ctx.fillStyle = 'rgba(140, 155, 178, 0.35)';
    for (var i = 0; i < SPECKS.length; i++) {
      var s = SPECKS[i];
      ctx.beginPath();
      ctx.arc(Math.cos(s[1]) * s[0] * b.r, Math.sin(s[1]) * s[0] * b.r, Math.max(0.8, s[2] * b.r), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(140, 155, 178, 0.35)';
    ctx.lineWidth = Math.max(0.8, b.r * 0.07);
    ctx.beginPath();
    ctx.arc(0, b.r * 1.15, b.r * 1.05, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    ctx.restore();
  }

  function frame(t) {
    raf = 0;
    if (!on || document.hidden) return;
    var dt = last ? Math.min((t - last) / 1000, 0.05) : 0.016;
    last = t;
    ctx.clearRect(0, 0, w, h);
    measure();

    // White flakes with a faint shadow show on photos and the dark theme;
    // on the white light theme, pale blue-grey flakes with a softer shadow
    var light = isLight();
    var rgb = light ? '196, 210, 226' : '255, 255, 255';
    ctx.shadowColor = light ? 'rgba(40, 60, 90, 0.18)' : 'rgba(0, 0, 0, 0.35)';
    ctx.shadowBlur = light ? 2 : 3;

    for (var i = 0; i < flakes.length; i++) {
      var f = flakes[i];
      f.phase += f.speed * dt;
      f.y += f.vy * dt;
      var x = f.x + Math.sin(f.phase) * f.sway;

      // Did it land on a ledge since the last frame?
      var landed = false;
      if (f.py !== null) {
        for (var m = 0; m < live.length; m++) {
          var L = live[m];
          if (x < L.l || x >= L.r) continue;
          var c = colAt(L, x);
          var top = L.t - L.p[c];
          if (f.py <= top && f.y >= top) { deposit(L.p, c, f.r * 0.55); landed = true; break; }
        }
      }
      if (!landed && held && held.carried) {
        var dx = x - held.x, dy = f.y - held.y;
        if (dx * dx + dy * dy < held.r * held.r) { held.snow += f.r * 0.25; landed = true; }
      }
      if (landed || f.y - f.r > h) { flakes[i] = makeFlake(false); continue; }
      f.py = f.y;

      ctx.beginPath();
      ctx.arc(x, f.y, f.r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(' + rgb + ',' + f.a + ')';
      ctx.fill();
    }

    // Snowballs: a carried one rolls along the edge under the pointer,
    // thrown ones arc, spin and burst where they land
    ctx.shadowColor = light ? 'rgba(40, 60, 90, 0.28)' : 'rgba(0, 0, 0, 0.3)';
    ctx.shadowBlur = 3;
    if (held && held.carried) carry(held, dt);
    for (var bI = balls.length - 1; bI >= 0; bI--) {
      var b = balls[bI];
      if (b !== held) {
        var oy = b.y;
        b.vy += GRAVITY * dt;
        b.x += b.vx * dt; b.y += b.vy * dt;
        b.spin += b.vx * dt / b.r;
        if (b.x < b.r) { b.x = b.r; b.vx = -b.vx * 0.5; }
        if (b.x > w - b.r) { b.x = w - b.r; b.vx = -b.vx * 0.5; }
        var hitL = null;
        if (b.vy > 0) {
          for (var lm = 0; lm < live.length; lm++) {
            var LL = live[lm];
            if (b.x < LL.l || b.x >= LL.r) continue;
            var lt = LL.t - LL.p[colAt(LL, b.x)] - b.r;
            if (oy <= lt && b.y >= lt) { b.y = lt + b.r; hitL = LL; break; }
          }
        }
        if (hitL) { splat(b, hitL); balls.splice(bI, 1); continue; }
        if (b.y - b.r > h) { balls.splice(bI, 1); continue; }
      }
      drawBall(b, light);
    }

    // Bits of a burst snowball
    ctx.fillStyle = light ? '#ffffff' : 'rgba(250, 251, 255, 0.95)';
    for (var bt = bits.length - 1; bt >= 0; bt--) {
      var B = bits[bt];
      B.age += dt;
      if (B.age >= B.life) { bits.splice(bt, 1); continue; }
      B.vy += GRAVITY * 0.6 * dt;
      B.x += B.vx * dt; B.y += B.vy * dt;
      if (B.floor != null && B.y > B.floor - B.r) { B.y = B.floor - B.r; B.vy = 0; B.vx *= 0.8; }
      ctx.globalAlpha = 1 - B.age / B.life;
      ctx.beginPath();
      ctx.arc(B.x, B.y, B.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    drawDrifts(light);
    raf = requestAnimationFrame(frame);
  }

  function start() {
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.setAttribute('aria-hidden', 'true');
      canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:40;';
      ctx = canvas.getContext('2d');
      window.addEventListener('resize', function () { if (on) resize(); });
    }
    if (!layer) {
      // Holds the drift canvases; sits in the page so they scroll with it
      layer = document.createElement('div');
      layer.setAttribute('aria-hidden', 'true');
      layer.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;pointer-events:none;z-index:40;';
    }
    document.body.appendChild(layer);
    document.body.appendChild(canvas);
    canvas.style.display = '';
    resize();
    // Photos and panels shift as images load and sections fade in, so re-check now and then
    clearInterval(ledgeTimer);
    ledgeTimer = setInterval(findLedges, 2000);
    last = 0;
    if (!raf) raf = requestAnimationFrame(frame);
  }

  function stop() {
    clearInterval(ledgeTimer);
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    if (canvas) { ctx.clearRect(0, 0, w, h); canvas.style.display = 'none'; }
    if (layer) layer.remove();
    drifts.forEach(function (d) { d.cv.remove(); });
    drifts = [];
    piles = new WeakMap(); // melt the drifts
    flakes = []; balls = []; bits = []; live = []; held = null;
    setGrab(false);
  }

  function syncToggles() {
    toggles.forEach(function (b) {
      b.hidden = false;
      b.setAttribute('aria-pressed', String(on));
      b.setAttribute('aria-label', on ? 'Turn snow off' : 'Turn snow on');
      b.title = on ? 'Turn snow off' : 'Turn snow on';
    });
  }

  toggles.forEach(function (b) {
    b.addEventListener('click', function () {
      on = !on;
      try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch (e) {}
      syncToggles();
      if (on) start(); else stop();
    });
  });

  // Snowballs from the pointer
  function setGrab(v) {
    if (v === grabbing) return;
    grabbing = v;
    document.documentElement.style.cursor = v ? 'grabbing' : '';
  }

  // Let go of the held snowball: 'throw' uses the pointer's recent speed,
  // 'toss' pops it up, 'drop' just lets it fall
  function release(how) {
    if (!held) return;
    var b = held, tr = b.track, now = performance.now();
    held = null;
    b.carried = false;
    b.vx = 0; b.vy = 0;
    if (how === 'throw') {
      var first = null, lastP = tr[tr.length - 1];
      for (var i = 0; i < tr.length; i++) if (now - tr[i].t < 120) { first = tr[i]; break; }
      if (first && lastP && lastP.t - first.t > 10) {
        var k = 1000 / (lastP.t - first.t);
        b.vx = (lastP.x - first.x) * k * 1.3; b.vy = (lastP.y - first.y) * k * 1.3 - 250;
        var sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy), cap = 2800;
        if (sp > cap) { b.vx *= cap / sp; b.vy *= cap / sp; }
      }
      if (Math.abs(b.vx) + Math.abs(b.vy + 250) < 80) how = 'toss'; // mouse was still
    }
    if (how === 'toss') { b.vx = (Math.random() - 0.5) * 300; b.vy = -520 - Math.random() * 160; }
    setGrab(false);
  }

  function track(b, e) {
    b.track.push({ x: e.clientX, y: e.clientY, t: performance.now() });
    if (b.track.length > 12) b.track.shift();
  }

  var swallowClick = false;
  function interactive(el) {
    return el && el.closest && el.closest('a, button, input, select, textarea, summary, label, [role="button"]');
  }

  document.addEventListener('pointerdown', function (e) {
    if (!on || (e.button && e.button !== 0)) return;
    if (held && held.carried) {
      if (held.crumble != null) return; // already falling apart
      // Click to throw the snowball you've been rolling
      track(held, e);
      release('throw');
      if (!interactive(e.target)) { e.preventDefault(); swallowClick = true; }
      return;
    }
    if (held || e.pointerType === 'mouse') return;
    // Touch: tap a drift to scoop it up and toss it
    measure();
    var hit = driftAt(e.clientX, e.clientY);
    if (!hit) return;
    held = scoop(hit, e.clientX);
    balls.push(held);
    swallowClick = true; // scooping shouldn't also press the button underneath
  }, true);

  document.addEventListener('pointermove', function (e) {
    if (!on || e.pointerType !== 'mouse') return;
    pointer = { x: e.clientX, y: e.clientY };
    if (held && held.carried) { track(held, e); return; }
    if (held) return;
    // Mouse over a drift: start a snowball that rolls along the edge
    var hit = driftAt(e.clientX, e.clientY);
    if (!hit) return;
    held = { x: e.clientX, y: hit.L.t - 3, vx: 0, vy: 0, snow: 0, r: 3, spin: 0, track: [], carried: true };
    track(held, e);
    balls.push(held);
    setGrab(true);
  }, { passive: true });

  document.addEventListener('click', function (e) {
    if (swallowClick) { swallowClick = false; e.preventDefault(); e.stopPropagation(); }
  }, true);
  document.addEventListener('pointerup', function () {
    if (held && !held.carried) release('toss');
    setTimeout(function () { swallowClick = false; }, 0);
  });
  document.addEventListener('pointercancel', function () { if (held && !held.carried) release('toss'); });
  document.documentElement.addEventListener('mouseleave', function () { release('drop'); });
  window.addEventListener('blur', function () { release('drop'); });

  document.addEventListener('visibilitychange', function () {
    if (on && !document.hidden && !raf) { last = 0; raf = requestAnimationFrame(frame); }
  });

  syncToggles();
  if (on) start();
})();
