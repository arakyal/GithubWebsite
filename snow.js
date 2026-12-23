/* Winter snow: falling flakes that settle in little drifts on the tops of photos,
   buttons and panels, drawn on one canvas behind the header.
   - Runs December to February only; outside that the snowflake button stays hidden.
   - The snowflake button (.snow-toggle) turns it on and off; the choice is remembered.
   - Starts off for visitors who ask their device to reduce motion (they can turn it on).
   - Press on a drift to scoop it into a snowball; drag and let go to throw it
     (a tap just tosses it). Snowballs burst where they land and leave a bit of snow.
   - Never blocks taps, and pauses while the tab is hidden. */
(function () {
  var month = new Date().getMonth(); // 0 = January
  if (month > 1 && month < 11) return; // only Dec, Jan, Feb

  var KEY = 'arakyal-snow';
  var LEDGES = '.card-media, .btn, .order-open, .insta-cell, .panel, .story-photo, .giving-panel, .gallery-main, .look img, footer';
  var COL = 4;        // drift resolution in px
  var MAX_PILE = 7;   // tallest a drift can get, in px

  var toggles = Array.prototype.slice.call(document.querySelectorAll('.snow-toggle'));
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var saved = null;
  try { saved = localStorage.getItem(KEY); } catch (e) {}
  var on = saved ? saved === 'on' : !reduce;

  var canvas, ctx, flakes = [], ledges = [], live = [], w = 0, h = 0, dpr = 1, last = 0, raf = 0, ledgeTimer = 0;
  var balls = [], bits = [], held = null, grabbing = false;
  var GRAVITY = 1500; // px per second squared, for snowballs
  var piles = new WeakMap();

  function isLight() { return document.documentElement.dataset.theme === 'light'; }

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
    if (!p || p.length !== cols) { p = new Float32Array(cols); piles.set(el, p); }
    return p;
  }

  function findLedges() {
    ledges = Array.prototype.slice.call(document.querySelectorAll(LEDGES)).filter(function (el) {
      return el.offsetWidth > 40 && el.offsetHeight > 20 && !el.closest('dialog, .drawer');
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
  }

  function measure() {
    live = [];
    for (var n = 0; n < ledges.length; n++) {
      var r = ledges[n].getBoundingClientRect();
      if (r.bottom < 0 || r.top > h || r.width < 40) continue;
      live.push({ l: r.left, r: r.right, t: r.top, p: pileFor(ledges[n], r.width) });
    }
  }

  // Which drift (if any) is under the pointer, with enough snow to make a ball
  function driftAt(x, y) {
    for (var m = 0; m < live.length; m++) {
      var L = live[m];
      if (x < L.l || x >= L.r) continue;
      var c = Math.min(L.p.length - 1, Math.floor((x - L.l) / COL));
      var ph = Math.max(L.p[c], c > 0 ? L.p[c - 1] : 0, c < L.p.length - 1 ? L.p[c + 1] : 0);
      if (ph >= 2 && y >= L.t - ph - 8 && y <= L.t + 2) return { L: L, c: c };
    }
    return null;
  }

  // Scoop the snow around column c into a ball; the drift there is cleared
  function scoop(hit, x, y) {
    var p = hit.L.p, got = 0;
    for (var k = -6; k <= 6; k++) {
      var j = hit.c + k;
      if (j < 0 || j >= p.length) continue;
      var take = p[j] * (Math.abs(k) <= 3 ? 1 : 0.5);
      got += take; p[j] -= take;
    }
    var ball = { x: x, y: Math.min(y, hit.L.t - 4), vx: 0, vy: 0, r: Math.max(4, Math.min(10, 2.5 + Math.sqrt(got) * 1.1)), track: [] };
    return ball;
  }

  function splat(b, L) {
    for (var i = 0; i < 14; i++) {
      var ang = -Math.PI * Math.random();
      var sp = 60 + Math.random() * 180;
      bits.push({ x: b.x, y: b.y, vx: Math.cos(ang) * sp + b.vx * 0.15, vy: Math.sin(ang) * sp, r: 0.8 + Math.random() * 1.8, life: 0.5 + Math.random() * 0.4, age: 0 });
    }
    if (L) {
      var c = Math.min(L.p.length - 1, Math.max(0, Math.floor((b.x - L.l) / COL)));
      deposit(L.p, c, b.r * 0.6);
    }
  }

  function deposit(p, i, amount) {
    // Spread each flake over a few columns so drifts come out rounded, not spiky
    for (var k = -2; k <= 2; k++) {
      var j = i + k;
      if (j < 0 || j >= p.length) continue;
      p[j] = Math.min(MAX_PILE, p[j] + amount * (k === 0 ? 1 : (k === -1 || k === 1) ? 0.6 : 0.25));
    }
  }

  function frame(t) {
    raf = 0;
    if (!on || document.hidden) return;
    var dt = last ? Math.min((t - last) / 1000, 0.05) : 0.016;
    last = t;
    ctx.clearRect(0, 0, w, h);

    // Where the visible ledges are this frame (they move as the page scrolls)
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
          var c = Math.min(L.p.length - 1, Math.floor((x - L.l) / COL));
          var top = L.t - L.p[c];
          if (f.py <= top && f.y >= top) { deposit(L.p, c, f.r * 0.55); landed = true; break; }
        }
      }
      if (landed || f.y - f.r > h) { flakes[i] = makeFlake(false); continue; }
      f.py = f.y;

      ctx.beginPath();
      ctx.arc(x, f.y, f.r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(' + rgb + ',' + f.a + ')';
      ctx.fill();
    }

    // Draw the drifts as soft white ridges sitting on each ledge
    ctx.fillStyle = light ? '#ffffff' : 'rgba(250, 251, 255, 0.95)';
    ctx.shadowColor = light ? 'rgba(40, 60, 90, 0.28)' : 'rgba(0, 0, 0, 0.3)';
    ctx.shadowBlur = 3;
    for (var q = 0; q < live.length; q++) {
      var D = live[q], any = false;
      for (var z = 0; z < D.p.length; z++) if (D.p[z] > 0.3) { any = true; break; }
      if (!any) continue;
      ctx.beginPath();
      ctx.moveTo(D.l, D.t + 0.5);
      for (var s = 0; s < D.p.length; s++) {
        ctx.lineTo(Math.min(D.l + s * COL + COL / 2, D.r), D.t - D.p[s]);
      }
      ctx.lineTo(D.r, D.t + 0.5);
      ctx.closePath();
      ctx.fill();
    }

    // Snowballs: held ones follow the pointer, thrown ones arc and burst where they land
    for (var bI = balls.length - 1; bI >= 0; bI--) {
      var b = balls[bI];
      if (b !== held) {
        var oy = b.y;
        b.vy += GRAVITY * dt;
        b.x += b.vx * dt; b.y += b.vy * dt;
        if (b.x < b.r) { b.x = b.r; b.vx = -b.vx * 0.5; }
        if (b.x > w - b.r) { b.x = w - b.r; b.vx = -b.vx * 0.5; }
        var hitL = null;
        if (b.vy > 0) {
          for (var lm = 0; lm < live.length; lm++) {
            var LL = live[lm];
            if (b.x < LL.l || b.x >= LL.r) continue;
            var lc = Math.min(LL.p.length - 1, Math.floor((b.x - LL.l) / COL));
            var lt = LL.t - LL.p[lc] - b.r;
            if (oy <= lt && b.y >= lt) { b.y = lt + b.r; hitL = LL; break; }
          }
        }
        if (hitL) { splat(b, hitL); balls.splice(bI, 1); continue; }
        if (b.y - b.r > h) { balls.splice(bI, 1); continue; }
      }
      var g = ctx.createRadialGradient(b.x - b.r * 0.35, b.y - b.r * 0.4, b.r * 0.1, b.x, b.y, b.r);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(1, light ? '#d6dde8' : '#dfe5ee');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Bits of a burst snowball
    ctx.fillStyle = light ? '#ffffff' : 'rgba(250, 251, 255, 0.95)';
    for (var bt = bits.length - 1; bt >= 0; bt--) {
      var B = bits[bt];
      B.age += dt;
      if (B.age >= B.life) { bits.splice(bt, 1); continue; }
      B.vy += GRAVITY * 0.6 * dt;
      B.x += B.vx * dt; B.y += B.vy * dt;
      ctx.globalAlpha = 1 - B.age / B.life;
      ctx.beginPath();
      ctx.arc(B.x, B.y, B.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    raf = requestAnimationFrame(frame);
  }

  function start() {
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.setAttribute('aria-hidden', 'true');
      canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:40;';
      document.body.appendChild(canvas);
      ctx = canvas.getContext('2d');
      window.addEventListener('resize', function () { if (on) resize(); });
    }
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
    document.documentElement.style.cursor = v ? 'grab' : '';
  }

  function release(e, tossOnly) {
    if (!held) return;
    var b = held, tr = b.track, now = performance.now();
    held = null;
    // Throw with the pointer's speed over its last ~100ms; a tap just tosses it up
    var first = null;
    for (var i = 0; i < tr.length; i++) if (now - tr[i].t < 100) { first = tr[i]; break; }
    var lastP = tr[tr.length - 1];
    if (!tossOnly && first && lastP && lastP.t - first.t > 10) {
      var s = 1000 / (lastP.t - first.t);
      b.vx = (lastP.x - first.x) * s; b.vy = (lastP.y - first.y) * s;
      var sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy), cap = 2600;
      if (sp > cap) { b.vx *= cap / sp; b.vy *= cap / sp; }
    }
    if (tossOnly || Math.abs(b.vx) + Math.abs(b.vy) < 60) {
      b.vx = (Math.random() - 0.5) * 240; b.vy = -380 - Math.random() * 120;
    }
    document.documentElement.style.cursor = '';
    grabbing = false;
  }

  document.addEventListener('pointerdown', function (e) {
    if (!on || held || (e.button && e.button !== 0)) return;
    measure();
    var hit = driftAt(e.clientX, e.clientY);
    if (!hit) return;
    held = scoop(hit, e.clientX, e.clientY);
    held.track.push({ x: e.clientX, y: e.clientY, t: performance.now() });
    balls.push(held);
    swallowClick = true; // scooping shouldn't also press the button underneath
    if (e.pointerType === 'mouse') { e.preventDefault(); document.documentElement.style.cursor = 'grabbing'; grabbing = true; }
  }, true);

  document.addEventListener('pointermove', function (e) {
    if (!on) return;
    if (held) {
      held.x = e.clientX; held.y = e.clientY;
      held.track.push({ x: e.clientX, y: e.clientY, t: performance.now() });
      if (held.track.length > 12) held.track.shift();
    } else if (e.pointerType === 'mouse') {
      setGrab(!!driftAt(e.clientX, e.clientY));
    }
  }, { passive: true });

  var swallowClick = false;
  document.addEventListener('click', function (e) {
    if (swallowClick) { swallowClick = false; e.preventDefault(); e.stopPropagation(); }
  }, true);
  document.addEventListener('pointerup', function (e) { release(e, false); setTimeout(function () { swallowClick = false; }, 0); });
  document.addEventListener('pointercancel', function (e) { release(e, true); });
  window.addEventListener('blur', function () { release(null, true); });

  document.addEventListener('visibilitychange', function () {
    if (on && !document.hidden && !raf) { last = 0; raf = requestAnimationFrame(frame); }
  });

  syncToggles();
  if (on) start();
})();
