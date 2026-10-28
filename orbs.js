/* Brain — two layers of energy:
   1) orbs falling in a cascade across the whole page.
   2) beams of energy rising toward the brain.
   Both go in the background (z-index 1, below the content).
   Pre-rendered sprites, no per-particle blur.
   Respects prefers-reduced-motion: a single static frame. */
(function () {
  if (window.__qorbs) return;
  window.__qorbs = 1;

  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var rnd = function (a, b) { return a + Math.random() * (b - a); };

  var COLORS = [
    [200, 162, 255], // lilac
    [255, 79, 216],  // pink
    [77, 232, 255],  // cyan
    [255, 159, 90]   // sunset
  ];

  /* ---------- halo sprites ---------- */
  var sprites = COLORS.map(function (rgb) {
    var s = document.createElement('canvas');
    s.width = s.height = 64;
    var g = s.getContext('2d');
    var grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(' + rgb + ',1)');
    grd.addColorStop(0.28, 'rgba(' + rgb + ',.55)');
    grd.addColorStop(0.62, 'rgba(' + rgb + ',.14)');
    grd.addColorStop(1, 'rgba(' + rgb + ',0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    return s;
  });

  function makeCanvas(z, op) {
    var c = document.createElement('canvas');
    c.style.cssText =
      'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:' +
      z + ';opacity:' + op;
    document.body.appendChild(c);
    return c;
  }

  var W = 0, H = 0, DPR = 1;
  var frames = [];        // functions that draw one frame
  var t0 = performance.now();
  var last = t0;
  var raf = 0;

  /* ---------- LAYER 1: orbs in a cascade ---------- */
  var c1 = makeCanvas(1, 0.88);
  c1.id = 'qorbs';
  var ctx1 = c1.getContext('2d');
  var drops = [];

  /* ---------- LAYER 2: beams toward the brain ---------- */
  var c2 = makeCanvas(1, 0.78);
  c2.id = 'qflow';
  var ctx2 = c2.getContext('2d');
  var beams = [];
  var target = { x: 0, y: 0 };

  function brainTarget() {
    var img = document.getElementById('bg');
    if (img && img.getBoundingClientRect) {
      var r = img.getBoundingClientRect();
      if (r.width > 40) {
        return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.42 };
      }
    }
    return { x: W * 0.68, y: H * 0.34 };
  }

  function spawnDrop(seed) {
    return {
      x: Math.random() * W,
      y: seed ? Math.random() * H : -rnd(0, H * 0.35),
      r: rnd(0.7, 3.1),
      vy: rnd(5, 26),
      drift: rnd(4, 18),
      ph: Math.random() * Math.PI * 2,
      tw: rnd(0.5, 1.8),
      k: Math.floor(Math.random() * COLORS.length),
      a: rnd(0.22, 0.62)
    };
  }

  function spawnBeam(seed) {
    var startX = rnd(-W * 0.05, W * 0.95);
    var startY = seed ? rnd(H * 0.35, H * 1.02) : H + rnd(8, 70);
    return {
      x: startX,
      y: startY,
      px: startX,
      py: startY,
      sp: rnd(46, 130),
      wob: rnd(0, Math.PI * 2),
      wobSp: rnd(1.2, 3.4),
      wobAmp: rnd(3, 14),
      w: rnd(1.0, 2.3),
      k: Math.floor(Math.random() * COLORS.length),
      a: rnd(0.24, 0.58)
    };
  }

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    [c1, c2].forEach(function (c) {
      c.width = Math.round(W * DPR);
      c.height = Math.round(H * DPR);
    });
    ctx1.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx2.setTransform(DPR, 0, 0, DPR, 0, 0);

    var n = Math.max(28, Math.min(78, Math.round((W * H) / 17000)));
    drops = [];
    for (var i = 0; i < n; i++) drops.push(spawnDrop(true));

    var nb = Math.max(26, Math.min(64, Math.round((W * H) / 20000)));
    beams = [];
    for (var j = 0; j < nb; j++) beams.push(spawnBeam(true));

    target = brainTarget();
  }

  /* ---------- drawing ---------- */
  function drawDrops(dt, now) {
    ctx1.clearRect(0, 0, W, H);
    ctx1.globalCompositeOperation = 'lighter';
    for (var i = 0; i < drops.length; i++) {
      var p = drops[i];
      p.y += p.vy * dt;
      p.ph += p.tw * dt;
      var x = p.x + Math.sin(p.ph) * p.drift;
      var rad = p.r * 7;
      if (p.y - rad > H) { p.y = -rad; p.x = Math.random() * W; }
      var tw = 0.62 + 0.38 * Math.sin(p.ph * 2.1);
      ctx1.globalAlpha = p.a * tw;
      ctx1.drawImage(sprites[p.k], x - rad, p.y - rad, rad * 2, rad * 2);
    }
    ctx1.globalAlpha = 1;
    ctx1.globalCompositeOperation = 'source-over';
  }

  function drawBeams(dt, now) {
    ctx2.clearRect(0, 0, W, H);
    ctx2.globalCompositeOperation = 'lighter';

    for (var i = 0; i < beams.length; i++) {
      var b = beams[i];
      var dx = target.x - b.x;
      var dy = target.y - b.y;
      var d = Math.sqrt(dx * dx + dy * dy) || 1;

      // it accelerates as it gets closer: suction effect
      var pull = 0.65 + 0.9 * (1 - Math.min(1, d / 900));
      var vx = (dx / d) * b.sp * pull;
      var vy = (dy / d) * b.sp * pull;

      b.wob += b.wobSp * dt;
      var perpX = -dy / d, perpY = dx / d;
      var off = Math.sin(b.wob) * b.wobAmp;

      b.px = b.x; b.py = b.y;
      b.x += vx * dt + perpX * off * dt * 3;
      b.y += vy * dt + perpY * off * dt * 3;

      var fresh = spawnBeam(false);
      if (d < 26 || b.y < -40 || b.x < -160 || b.x > W + 160) {
        beams[i] = fresh;
        continue;
      }

      // opacity: fades in on entry, fades out on arrival
      var fade = Math.min(1, Math.min(d, 160) / 160) * Math.min(1, (H + 40 - b.y) / 120);
      var a = b.a * Math.max(0, fade);
      var rgb = COLORS[b.k];

      var tx = b.x - vx * 0.095, ty = b.y - vy * 0.095;
      ctx2.strokeStyle = 'rgba(' + rgb + ',' + a + ')';
      ctx2.lineWidth = b.w;
      ctx2.lineCap = 'round';
      ctx2.beginPath();
      ctx2.moveTo(tx, ty);
      ctx2.lineTo(b.x, b.y);
      ctx2.stroke();

      // bright head
      var rad = 4 + b.w * 3;
      ctx2.globalAlpha = a * 1.4;
      ctx2.drawImage(sprites[b.k], b.x - rad, b.y - rad, rad * 2, rad * 2);
      ctx2.globalAlpha = 1;
    }
    ctx2.globalCompositeOperation = 'source-over';
  }

  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    drawDrops(dt, now);
    drawBeams(dt, now);
    raf = requestAnimationFrame(frame);
  }

  resize();
  window.addEventListener('resize', function () {
    resize();
    /* with reduced motion there is no loop: the static frame must be repainted
       or the canvases stay blank when the phone is rotated */
    if (reduce) {
      drawDrops(0, 0);
      drawBeams(0, 0);
    } else {
      target = brainTarget();
    }
  });

  if (reduce) {
    drawDrops(0, 0);
    drawBeams(0, 0);
  } else {
    last = performance.now();
    raf = requestAnimationFrame(frame);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { cancelAnimationFrame(raf); raf = 0; }
      else if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
    });
  }
})();
