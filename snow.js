/* Winter snow: light falling flakes drawn on one canvas behind the header.
   Runs December to February only, never blocks taps, and stays off for
   visitors who ask their device to reduce motion. */
(function () {
  var month = new Date().getMonth(); // 0 = January
  if (month > 1 && month < 11) return; // only Dec, Jan, Feb
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:40;';
  document.body.appendChild(canvas);
  var ctx = canvas.getContext('2d');

  var flakes = [], w = 0, h = 0, dpr = 1, running = true, last = 0;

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
      a: 0.6 + Math.random() * 0.4
    };
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth; h = window.innerHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var target = Math.min(w < 760 ? 70 : 160, Math.round(w * h / 9000));
    while (flakes.length < target) flakes.push(makeFlake(true));
    flakes.length = target;
  }

  function isLight() { return document.documentElement.dataset.theme === 'light'; }

  function frame(t) {
    if (!running) return;
    var dt = last ? Math.min((t - last) / 1000, 0.05) : 0.016;
    last = t;
    ctx.clearRect(0, 0, w, h);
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
      if (f.y - f.r > h) { flakes[i] = makeFlake(false); continue; }
      ctx.beginPath();
      ctx.arc(x, f.y, f.r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(' + rgb + ',' + f.a + ')';
      ctx.fill();
    }
    requestAnimationFrame(frame);
  }

  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', function () {
    running = !document.hidden;
    last = 0;
    if (running) requestAnimationFrame(frame);
  });

  resize();
  requestAnimationFrame(frame);
})();
