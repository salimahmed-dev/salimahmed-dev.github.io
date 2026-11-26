/* =========================================================
   LEDGER CURRENTS: the moving lines behind my intro
   Thin currents travel along the ruled lines of a ledger,
   sometimes "posting" to the next line, and every current
   has a twin going the other way, so the page always balances.

   Change the look here (or on the <canvas> tag: data-seed,
   data-speed, data-lines). Same seed = same artwork.
   You can also try a seed in the address bar: ?seed=42
   ========================================================= */
(function () {
  "use strict";

  const SETTINGS = {
    seed: 2026,        // any whole number; each one draws a different page
    speed: 1,          // 0.5 = slower, 2 = faster
    lineCount: 64,     // currents on a computer; phones draw about half
    goldShare: 0.14,   // part of the currents drawn in gold (0 to 1)
    greenShare: 0.08,  // part drawn in Ethiopian green (0 to 1)
    pointer: true,     // lines move gently out of the way of the mouse
    colors: {
      ground: "#031130", // Prussian Blue
      ink: "#f3f7fe",    // Alice Blue, for the rules and most lines
      gold: "#d9ab4f",
      green: "#2fa866",
    },
  };

  // ---------- seeded randomness ----------
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // smooth 1D gradient noise, -1..1, from a seeded table
  function makeNoise(rand) {
    const g = new Float32Array(512);
    for (let i = 0; i < 256; i++) g[i] = g[i + 256] = rand() * 2 - 1;
    return function (x) {
      const i = Math.floor(x), f = x - i, k = i & 255;
      const a = g[k] * f, b = g[k + 1] * (f - 1);
      const u = f * f * f * (f * (f * 6 - 15) + 10);
      return (a + (b - a) * u) * 2;
    };
  }
  const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  function rgba(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a.toFixed(3)})`;
  }

  function create(canvas, options) {
    const opt = Object.assign({}, SETTINGS, options || {});
    opt.colors = Object.assign({}, SETTINGS.colors, (options && options.colors) || {});
    const ctx = canvas.getContext("2d", { alpha: false });
    const host = canvas.parentElement;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const base = document.createElement("canvas");   // ledger rules, streets: drawn once per size
    const veil = document.createElement("canvas");   // calm area behind the words: drawn once per size

    let W = 0, H = 0, dpr = 1, small = false;
    let rows = [], cols = [], nodes = [], currents = [];
    let t = 0, last = 0, raf = 0, running = false, visible = true, paused = false;
    const ptr = { x: -9999, y: -9999, tx: -9999, ty: -9999, on: 0, target: 0 };

    // ---------- build the page for this seed and size ----------
    function build() {
      const r = canvas.getBoundingClientRect();
      W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height));
      small = W < 640;
      dpr = Math.min(window.devicePixelRatio || 1, small ? 1 : 1.5);
      for (const c of [canvas, base, veil]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }

      const rand = mulberry32(opt.seed);
      const noise = makeNoise(rand);

      // ledger rows: even lines, about 56px apart
      const R = Math.max(9, Math.min(18, Math.round(H / 56)));
      const gap = H / (R + 1);
      rows = []; for (let k = 1; k <= R; k++) rows.push(k * gap);

      // thirteen columns of uneven width (thirteen months in the Ethiopian year)
      const widths = []; let sum = 0;
      for (let c = 0; c < 13; c++) { const w = 0.7 + rand() * 0.6; widths.push(w); sum += w; }
      cols = []; let acc = 0;
      for (let c = 0; c < 13; c++) { acc += widths[c]; cols.push((acc / sum) * W * 0.97 + W * 0.015); }

      // junctions: a few row x column crossings, like squares in a city
      nodes = [];
      const nCount = small ? 6 : 10;
      for (let i = 0; i < nCount; i++) {
        nodes.push({ x: cols[Math.floor(rand() * 12)], y: rows[Math.floor(rand() * R)], glow: 0 });
      }

      // currents, in balanced pairs: a twin runs the other way and posts the other way
      const pairs = Math.max(4, Math.round((small ? opt.lineCount * 0.5 : opt.lineCount) / 2));
      currents = [];
      for (let p = 0; p < pairs; p++) {
        const row = Math.floor(rand() * R);
        const roll = rand();
        const tone = roll < opt.goldShare ? "gold" : roll < opt.goldShare + opt.greenShare ? "green" : "ink";
        const post = rand() < 0.55 ? (rand() < 0.5 ? -1 : 1) : 0;
        const shared = {
          len: W * (0.16 + rand() * 0.3),
          v: 10 + rand() * 26,                      // px per second at speed 1
          amp: gap * (0.05 + rand() * 0.14),
          freq: 0.0016 + rand() * 0.0034,
          postAt: 0.3 + rand() * 0.4,
          alpha: tone === "ink" ? 0.1 + rand() * 0.18 : 0.34 + rand() * 0.2,
          width: tone === "ink" ? 1 : 1.25,
          color: opt.colors[tone],
          span: W * 1.6,
        };
        const x0 = rand() * shared.span, off = rand() * 1000;
        for (const dir of [1, -1]) {
          const to = Math.min(R - 1, Math.max(0, row + post * dir));
          const from = dir > 0 ? x0 : (x0 + shared.span * 0.37) % shared.span;  // the twin starts elsewhere on the line
          currents.push(Object.assign({}, shared, { dir, y0: rows[row], y1: rows[to], x0: from, off: off + (dir < 0 ? 500 : 0) }));
        }
      }
      currents.noise = noise;

      // static layer: rows, column rules, the double rule of the totals, a few streets between junctions
      const b = base.getContext("2d");
      b.setTransform(dpr, 0, 0, dpr, 0, 0);
      b.fillStyle = opt.colors.ground; b.fillRect(0, 0, W, H);
      b.lineWidth = 1;
      b.strokeStyle = rgba(opt.colors.ink, 0.045);
      b.beginPath();
      for (const y of rows) { b.moveTo(0, Math.round(y) + 0.5); b.lineTo(W, Math.round(y) + 0.5); }
      b.stroke();
      b.strokeStyle = rgba(opt.colors.ink, 0.028);
      b.beginPath();
      for (const x of cols) { b.moveTo(Math.round(x) + 0.5, 0); b.lineTo(Math.round(x) + 0.5, H); }
      b.stroke();
      const ty = Math.round(rows[R - 1]) + 0.5;               // the closing total: a double rule in gold
      b.strokeStyle = rgba(opt.colors.gold, 0.12);
      b.beginPath(); b.moveTo(0, ty + 3); b.lineTo(W, ty + 3); b.stroke();
      b.strokeStyle = rgba(opt.colors.ink, 0.06);
      b.beginPath();
      for (let i = 0; i < nodes.length - 1; i += 2) {
        const a = nodes[i], c = nodes[i + 1];
        b.moveTo(a.x, a.y);
        b.quadraticCurveTo((a.x + c.x) / 2 + (rand() - 0.5) * W * 0.2, (a.y + c.y) / 2 - gap * (1 + rand() * 2), c.x, c.y);
      }
      b.stroke();

      buildVeil();
    }

    // a soft calm area behind the headline and buttons, so the words stay easy to read
    function buildVeil() {
      const v = veil.getContext("2d");
      v.setTransform(dpr, 0, 0, dpr, 0, 0);
      v.clearRect(0, 0, W, H);
      const text = host.querySelector(".hero__text");
      if (!text) return;
      const hr = canvas.getBoundingClientRect(), tr = text.getBoundingClientRect();
      const x = tr.left - hr.left, y = tr.top - hr.top, w = tr.width, h = tr.height;
      const blur = small ? 40 : 72;
      v.shadowColor = rgba(opt.colors.ground, 0.9);
      v.shadowBlur = blur;
      v.shadowOffsetX = (W + 100) * dpr;               // draw the shape off-canvas; only its blurred shadow lands
      v.shadowBlur = blur * dpr;                       // (shadows ignore the scale, so both are in device pixels)
      v.fillStyle = "#000";
      v.fillRect(x - 24 - (W + 100), y - 24, w + 48, h + 48);
    }

    // ---------- one frame ----------
    function frame(time) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(base, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // ease the pointer
      ptr.on += (ptr.target - ptr.on) * 0.06;
      ptr.x += (ptr.tx - ptr.x) * 0.12; ptr.y += (ptr.ty - ptr.y) * 0.12;
      const push = 16 * ptr.on, sig2 = 2 * 95 * 95;

      const noise = currents.noise, steps = small ? 18 : 30;
      for (const n of nodes) n.glow *= 0.96;

      for (const c of currents) {
        const head = ((c.x0 + c.v * opt.speed * time) % c.span) - (c.span - W) / 2;
        const hx = c.dir > 0 ? head : W - head;
        const tx = hx - c.dir * c.len;
        const g = ctx.createLinearGradient(tx, 0, hx, 0);
        g.addColorStop(0, rgba(c.color, 0));
        g.addColorStop(0.65, rgba(c.color, c.alpha * 0.8));
        g.addColorStop(1, rgba(c.color, c.alpha));
        ctx.strokeStyle = g; ctx.lineWidth = c.width;
        ctx.beginPath();
        for (let i = 0; i <= steps; i++) {
          const u = i / steps, x = tx + (hx - tx) * u;
          const s = smooth(c.postAt - 0.18, c.postAt + 0.18, u);
          let y = c.y0 + (c.y1 - c.y0) * s + c.amp * noise(x * c.freq + c.off + time * 0.04);
          if (push > 0.1) {
            const dx = x - ptr.x, dy = y - ptr.y;
            y += Math.sign(dy || 1) * push * Math.exp(-(dx * dx + dy * dy) / sig2);
          }
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          if (i === steps) for (const n of nodes) if (Math.abs(n.x - x) < 14 && Math.abs(n.y - y) < 14) n.glow = 1;
        }
        ctx.stroke();
      }

      // the junctions: a small dot that glows as a current passes
      for (const n of nodes) {
        const near = ptr.on * Math.exp(-((n.x - ptr.x) ** 2 + (n.y - ptr.y) ** 2) / (2 * 140 * 140));
        const a = 0.18 + 0.5 * Math.max(n.glow, near);
        ctx.fillStyle = rgba(opt.colors.gold, a);
        ctx.beginPath(); ctx.arc(n.x, n.y, 1.8 + 1.2 * Math.max(n.glow, near), 0, Math.PI * 2); ctx.fill();
      }

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(veil, 0, 0);
    }

    function loop(now) {
      if (!running) return;
      raf = requestAnimationFrame(loop);
      const step = small ? 1000 / 30 : 0;                   // phones: about 30 frames a second
      if (now - last < step) return;
      const dt = Math.min(0.1, (now - (last || now)) / 1000);
      last = now; t += dt;
      frame(t);
    }
    function start() {
      if (running || paused || reduce.matches || !visible || document.hidden) return;
      running = true; last = 0; raf = requestAnimationFrame(loop);
    }
    function stop() { running = false; cancelAnimationFrame(raf); }
    function still() { stop(); frame(t || 14); }            // one finished frame for reduced motion

    // ---------- wiring ----------
    function refresh() { build(); reduce.matches ? still() : (frame(t), start()); }
    let rt = 0;
    new ResizeObserver(() => { clearTimeout(rt); rt = setTimeout(refresh, 120); }).observe(host);
    new IntersectionObserver((e) => { visible = e[0].isIntersecting; visible ? start() : stop(); }).observe(host);
    document.addEventListener("visibilitychange", () => (document.hidden ? stop() : start()));
    reduce.addEventListener("change", refresh);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(buildVeil);  // the words may move once fonts load

    if (opt.pointer) {
      host.addEventListener("pointermove", (e) => {
        if (e.pointerType !== "mouse" || reduce.matches) return;
        const r = canvas.getBoundingClientRect();
        ptr.tx = e.clientX - r.left; ptr.ty = e.clientY - r.top; ptr.target = 1;
        if (ptr.x < -999) { ptr.x = ptr.tx; ptr.y = ptr.ty; }
      }, { passive: true });
      host.addEventListener("pointerleave", () => { ptr.target = 0; }, { passive: true });
    }

    // the pause button (WCAG 2.2.2: anything that moves for more than 5 seconds can be stopped)
    const btn = host.querySelector(".loop-pause");
    if (btn) {
      const icon = (p) => p
        ? '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3.5v9l7.5-4.5z"/></svg>'
        : '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 3h2.5v10H4.5zM9 3h2.5v10H9z"/></svg>';
      const show = () => {
        btn.innerHTML = icon(paused);
        btn.setAttribute("aria-label", paused ? "Play the background animation" : "Pause the background animation");
        btn.setAttribute("aria-pressed", String(paused));
      };
      btn.addEventListener("click", () => { paused = !paused; paused ? stop() : start(); show(); });
      show();
    }

    refresh();
    return { start, stop, refresh, set(o) { Object.assign(opt, o); refresh(); } };
  }

  window.LedgerCurrents = { create, SETTINGS };

  // start the hero's canvas, reading data-seed, data-speed and data-lines, then ?seed= from the address bar
  const canvas = document.querySelector("canvas.hero-art");
  if (canvas && canvas.getContext) {
    const d = canvas.dataset, q = new URLSearchParams(location.search);
    const o = {};
    if (d.seed) o.seed = parseInt(d.seed, 10);
    if (d.speed) o.speed = parseFloat(d.speed);
    if (d.lines) o.lineCount = parseInt(d.lines, 10);
    if (q.get("seed")) o.seed = parseInt(q.get("seed"), 10) || o.seed;
    create(canvas, o);
  }
})();
