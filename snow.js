/* Winter snow: falling flakes that settle in little drifts on the tops of photos,
   buttons and panels, drawn on one canvas behind the header.
   - Runs December to February only; outside that the snowflake button stays hidden.
   - The snowflake button (.snow-toggle) turns it on and off; the choice is remembered.
   - Starts off for visitors who ask their device to reduce motion (they can turn it on).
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

  var canvas, ctx, flakes = [], ledges = [], w = 0, h = 0, dpr = 1, last = 0, raf = 0, ledgeTimer = 0;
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
    var target = Math.min(w < 760 ? 70 : 160, Math.round(w * h / 9000));
    while (flakes.length < target) flakes.push(makeFlake(true));
    flakes.length = target;
    findLedges();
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
    var live = [];
    for (var n = 0; n < ledges.length; n++) {
      var r = ledges[n].getBoundingClientRect();
      if (r.bottom < 0 || r.top > h || r.width < 40) continue;
      live.push({ l: r.left, r: r.right, t: r.top, p: pileFor(ledges[n], r.width) });
    }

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
          if (f.py <= top && f.y >= top) { deposit(L.p, c, f.r * 0.45); landed = true; break; }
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
    flakes = [];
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

  document.addEventListener('visibilitychange', function () {
    if (on && !document.hidden && !raf) { last = 0; raf = requestAnimationFrame(frame); }
  });

  syncToggles();
  if (on) start();
})();
