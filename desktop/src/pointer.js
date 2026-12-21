// A versioned seed and stable clip IDs reproduce curves after a save or edit.
(function (root, T) {
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const reading =
    typeof module !== "undefined" ? require("./reading") : root.ReadingMotion;
  function plan(p, fps = 30) {
    const cfg = p.pointer;
    if (!["all", "screens"].includes(cfg?.mode)) return [];
    if (cfg.version === 2) return reading.plan(p, fps);
    const media = new Map(p.media.map((m) => [m.id, m]));
    const photos = p.clips
      .filter((c) => {
        const m = media.get(c.mediaId);
        return (
          m?.kind === "image" &&
          !c.broadcast &&
          !c.newsOverlay &&
          !c.stingerId &&
          (cfg.mode === "all" ||
            c.frameKind === "screenshot" ||
            (!c.frameKind && /screenshot|schermata|cattura/i.test(m.name)))
        );
      })
      .sort((a, b) => a.start - b.start || a.track - b.track);
    const segments = [];
    let x = 0.46,
      y = 0.4;
    const speed = clamp(Number(cfg.speed) || 1, 0.5, 2);
    for (const c of photos) {
      let seed = cfg.seed >>> 0;
      for (const ch of c.id)
        seed = Math.imul(seed ^ ch.charCodeAt(0), 16777619);
      const rand = () =>
        (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
      const stop = c.start + T.duration(c);
      let t = c.start;
      function add(duration, u, v, bend) {
        const end = Math.min(stop, t + duration);
        const fraction = Math.min(1, (end - t) / duration);
        const X = x + (clamp(u, 0.15, 0.77) - x) * fraction;
        const Y = y + (clamp(v, 0.22, 0.61) - y) * fraction;
        segments.push({ t, end, x, y, X, Y, bend: bend * fraction });
        t = end;
        x = X;
        y = Y;
      }
      while (t < stop) {
        const points = cfg.points?.[c.mediaId];
        const pt =
          Array.isArray(points) && points[Math.floor(rand() * points.length)];
        const u = Number.isFinite(pt?.x) ? pt.x : 0.16 + rand() * 0.6;
        const v = Number.isFinite(pt?.y) ? pt.y : 0.24 + rand() * 0.36;
        add((1.6 + rand() * 2.4) / speed, u, v, (rand() - 0.5) * 0.09);
        if (t < stop)
          add(
            0.45 / speed,
            x + (rand() - 0.5) * 0.042,
            y + (rand() - 0.5) * 0.03,
            0,
          );
        if (t < stop && rand() < (cfg.pause ?? 0.65))
          add(2 + 4 * rand(), x, y, 0);
      }
    }
    return segments;
  }
  function segment(plan, t) {
    let low = 0,
      high = plan.length;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (plan[mid].t <= t) low = mid + 1;
      else high = mid;
    }
    const s = plan[low - 1];
    if (!s || t >= s.end) return null;
    return s;
  }
  function highlight(plan, t, w, h) {
    return reading.highlight(segment(plan, t), t, w, h);
  }
  function at(plan, t, w, h) {
    const s = segment(plan, t);
    if (!s) return null;
    const f = (t - s.t) / (s.end - s.t),
      k = f * f * (3 - 2 * f);
    let x = s.x + (s.X - s.x) * k,
      y = s.y + (s.Y - s.y) * k + 4 * k * (1 - k) * s.bend;
    if (s.safe) {
      x = clamp(x, s.safe.x, s.safe.r);
      y = clamp(y, s.safe.y, s.safe.b);
    }
    return [Math.round(w * x), Math.round(h * y)];
  }
  // Rasterize the same black outline and white fill for Canvas and FFmpeg.
  function arrow(cfg, h) {
    const size = Math.max(
      8,
      Math.round((h / 1080) * clamp(+cfg.size || 36, 20, 64)),
    );
    const pixels = new Uint8ClampedArray(size * size * 4);
    const poly = [
      [1, 1],
      [1, 28],
      [8, 21],
      [14, 34],
      [20, 31],
      [14, 18],
      [25, 18],
    ];
    for (let j = 0; j < size; j++)
      for (let i = 0; i < size; i++) {
        const x = ((i + 0.5) * 36) / size,
          y = ((j + 0.5) * 36) / size;
        let inside = false,
          dist = Infinity;
        poly.forEach(([a, b], n) => {
          const [u, v] = poly[(n + 1) % poly.length],
            dx = u - a,
            dy = v - b;
          if (b > y !== v > y && x < a + ((y - b) * dx) / dy) inside = !inside;
          const k = clamp(
            ((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy),
            0,
            1,
          );
          dist = Math.min(dist, Math.hypot(x - a - k * dx, y - b - k * dy));
        });
        const value = dist < Math.max(1.25, 18 / size) ? 0 : 255;
        if (inside || !value)
          pixels.set([value, value, value, 255], 4 * (j * size + i));
      }
    return { pixels, size };
  }
  const api = { plan, at, arrow, highlight };
  if (typeof module !== "undefined") module.exports = api;
  else root.NaturalPointer = api;
})(globalThis, typeof module !== "undefined" ? require("./model") : Timeline);
