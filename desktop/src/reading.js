/* Deterministic motion in project time. Build one route for Canvas and FFmpeg. */
(function (root, T) {
  const clamp = (x, l, r) => Math.min(r, Math.max(l, x));
  const stop = (c) => c.start + T.duration(c);
  const full = { x: 0, y: 0, width: 100, height: 100 };
  function map(c, m, t, aspect, fps) {
    const l = c.layout || full,
      w = l.width / 100,
      h = l.height / 100;
    const rw = aspect * w,
      rh = h,
      sw = m.width || 1920,
      sh = m.height || 1080;
    const source = T.sourceTime(c, t);
    let fx, fy, dx, dy;
    if (c.photoScroll) {
      const crop = T.photoScrollRect(c, source, sw, sh, rw, rh, fps);
      fx = sw / crop.width;
      fy = sh / crop.height;
      dx = -crop.x / crop.width;
      dy = -crop.y / crop.height;
    } else {
      const fit = Math.min(rw / sw, rh / sh);
      const rect = l.content;
      fx = rect ? rect.width / 100 : (sw * fit) / rw;
      fy = rect ? rect.height / 100 : (sh * fit) / rh;
      dx = rect ? rect.x / 100 : (1 - fx) / 2;
      dy = rect ? rect.y / 100 : (1 - fy) / 2;
      const z = T.zoomAt(c, source);
      fx *= z.scale;
      fy *= z.scale;
      dx = dx * z.scale - z.x * (z.scale - 1);
      dy = dy * z.scale - z.y * (z.scale - 1);
    }
    return (x, y) => [
      l.x / 100 + w * (x * fx + dx),
      l.y / 100 + h * (y * fy + dy),
    ];
  }
  function area(r) {
    return Math.max(0, r.r - r.x) * Math.max(0, r.b - r.y);
  }
  function safeArea(c, m, overlays, media, cfg, aspect, fps) {
    const l = c.layout || full;
    const margin = Math.max(0.018, Math.min(64, Number(cfg.size) || 36) / 1080);
    const project = map(c, m, c.start, aspect, fps);
    const [x, y] = project(0, 0),
      [r, b] = project(1, 1);
    let safe = {
      x: Math.max(0.035, l.x / 100, x),
      y: Math.max(0.055, l.y / 100, y),
      r: Math.min(0.955, (l.x + l.width) / 100, r) - margin / aspect,
      b: Math.min(0.93, (l.y + l.height) / 100, b) - margin,
    };
    for (const mask of overlays) {
      if (
        mask.start >= stop(c) ||
        stop(mask) <= c.start ||
        mask.track < c.track
      )
        continue;
      const img = media.get(mask.mediaId);
      const box = cfg.analysis?.[mask.mediaId]?.box;
      const transform = map(mask, img, mask.start, aspect, fps);
      const [left, top] = box
        ? transform(box.x, box.y)
        : mask.newsTitle
          ? [0, 0.75]
          : mask.layout
            ? transform(0, 0)
            : [0.76, 0];
      const [right, bottom] = box
        ? transform(box.r, box.b)
        : mask.layout
          ? transform(1, 1)
          : [1, 1];
      if (
        right <= safe.x ||
        bottom <= safe.y ||
        left >= safe.r + margin ||
        top >= safe.b + margin
      )
        continue;
      const choices = [
        { ...safe, r: Math.min(safe.r, left - margin / aspect - 0.015) },
        { ...safe, x: Math.max(safe.x, right + 0.015) },
        { ...safe, b: Math.min(safe.b, top - margin - 0.015) },
        { ...safe, y: Math.max(safe.y, bottom + 0.015) },
      ];
      safe = choices.sort((a, b) => area(b) - area(a))[0];
    }
    return safe;
  }
  function order(features) {
    const lines = (features?.lines || []).filter((l) => l.r > l.x && l.b > l.y);
    // Pick the dominant aligned column and discard navigation and sidebars.
    let best = 0,
      main = [];
    for (const anchor of lines) {
      const column = lines.filter(
        (l) =>
          Math.abs(l.x - anchor.x) < 0.075 ||
          (l.x < anchor.x + 0.03 && l.r > anchor.x + 0.12 && l.r - l.x > 0.4),
      );
      const score = column.reduce(
        (n, l) => n + (l.r - l.x) * (1 + Math.min(10, l.words) / 6),
        0,
      );
      if (score > best) {
        main = column;
        best = score;
      }
    }
    const photos = (features?.photos || []).filter(
      (p) =>
        !main.length ||
        main.some((l) => Math.min(l.r, p.r) - Math.max(l.x, p.x) > 0.08),
    );
    return [...main, ...photos].sort((a, b) => a.y - b.y);
  }
  function plan(p, fps = 30) {
    const cfg = p.pointer,
      media = new Map(p.media.map((m) => [m.id, m]));
    const aspect =
      (p.canvasSize?.width || 1920) / (p.canvasSize?.height || 1080);
    const overlays = p.clips.filter(
      (c) => c.newsOverlay || c.newsTitle || c.broadcast === "logo",
    );
    const photos = p.clips.filter(
      (c) =>
        media.get(c.mediaId)?.kind === "image" &&
        !c.newsOverlay &&
        !c.broadcast &&
        !c.stingerId,
    );
    const videos = p.clips.filter(
      (c) => media.get(c.mediaId)?.kind === "video",
    );
    const bounds = [
      ...new Set([...photos, ...videos].flatMap((c) => [c.start, stop(c)])),
    ].sort((a, b) => a - b);
    const route = [];
    const speed = clamp(+cfg.speed || 1, 0.5, 2),
      pause = clamp(cfg.pause ?? 0.65, 0, 1);
    let x = 0.41,
      y = 0.36;
    for (let i = 0; i < bounds.length - 1; i++) {
      let t = bounds[i];
      const until = bounds[i + 1];
      const c = photos
        .filter((c) => c.start <= t && t < stop(c))
        .sort((a, b) => b.track - a.track)[0];
      if (!c) continue;
      const m = media.get(c.mediaId),
        f = cfg.analysis?.[m.id];
      const article =
        c.frameKind === "screenshot" ||
        /screen.?shot|schermata|cattura/i.test(m.name) ||
        f?.lines?.length >= 2;
      if (cfg.mode === "screens" && !article) continue;
      if (
        f?.arrow ||
        videos.some(
          (v) =>
            v.start < until &&
            stop(v) > t &&
            (v.track > c.track || cfg.analysis?.[v.mediaId]?.arrow),
        )
      )
        continue;
      const safe = safeArea(c, m, overlays, media, cfg, aspect, fps);
      if (area(safe) < 0.001) continue;
      // Finish the previous curve in the common visible area, even if the
      // next screenshot is narrower or the title moves to the opposite side.
      const last = route.at(-1);
      if (last && last.end === t) {
        const left = Math.max(last.safe.x, safe.x),
          right = Math.min(last.safe.r, safe.r);
        const top = Math.max(last.safe.y, safe.y),
          bottom = Math.min(last.safe.b, safe.b);
        if (left <= right && top <= bottom) {
          x = last.X = clamp(x, left, right);
          y = last.Y = clamp(y, top, bottom);
        }
      }
      let seed = cfg.seed >>> 0;
      for (const ch of c.id)
        seed = Math.imul(seed ^ ch.charCodeAt(0), 16777619);
      const rand = () =>
        (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
      const xy = (u, v, at) => map(c, m, at, aspect, fps)(u, v);
      const targets = order(f);
      let index = 0;
      function move(seconds, u, v, bend = 0, line = null) {
        const end = Math.min(until, t + seconds);
        const [a, b] = xy(u, v, end);
        const fraction = (end - t) / seconds;
        const X = clamp(
          x + (clamp(a, safe.x, safe.r) - x) * fraction,
          safe.x,
          safe.r,
        );
        const Y = clamp(
          y + (clamp(b, safe.y, safe.b) - y) * fraction,
          safe.y,
          safe.b,
        );
        const segment = { t, end, x, y, X, Y, bend, safe };
        if (line && cfg.highlight)
          segment.line = { box: line, c, m, aspect, fps };
        route.push(segment);
        t = end;
        x = X;
        y = Y;
      }
      while (t < until) {
        let target;
        for (let n = 0; n < targets.length; n++) {
          const candidate = targets[index++ % targets.length];
          const [left, top] = xy(candidate.x, candidate.y, t);
          const [right, bottom] = xy(candidate.r, candidate.b, t);
          if (
            right > safe.x &&
            left < safe.r &&
            bottom > safe.y &&
            top < safe.b
          ) {
            target = candidate;
            break;
          }
        }
        const before = t;
        if (target?.words) {
          const l = target,
            w = l.r - l.x,
            base = l.b + 0.002;
          const start = l.x + w * (0.03 + rand() * 0.07),
            finish = l.r - w * 0.05;
          const [ax, ay] = xy(start, base, t);
          move(
            (0.26 +
              Math.min(0.85, Math.hypot(x - ax, y - ay) * 1.5) +
              rand() * 0.17) /
              speed,
            start,
            base,
            (rand() - 0.5) * 0.035,
          );
          const duration = clamp(0.27 * l.words + rand() * 0.3, 1.1, 4) / speed;
          if (t < until && l.number != null) {
            const number = clamp(l.number, start, finish);
            move(
              Math.max(0.25, (duration * (number - start)) / w),
              number,
              base,
              -0.004,
              l,
            );
            if (t < until)
              move(
                (0.5 + pause * (1 + rand() * 1.3)) / speed,
                number + 0.002,
                base,
                0,
                l,
              );
            if (t < until && finish - number > 0.035)
              move((duration * (finish - number)) / w, finish, base, 0.004, l);
          } else if (t < until) move(duration, finish, base, 0.005, l);
          if (t < until && rand() < pause * 0.43) {
            move(2 + 4 * rand(), finish, base, 0, l);
          }
        } else {
          const photo = target || { x: 0.11, r: 0.89, y: 0.14, b: 0.79 };
          const u = photo.x + (0.18 + rand() * 0.64) * (photo.r - photo.x);
          const v = photo.y + (0.17 + rand() * 0.66) * (photo.b - photo.y);
          move((1.35 + rand() * 1.95) / speed, u, v, (rand() - 0.5) * 0.082);
          if (t < until) move(0.38 / speed, u + 0.012, v - 0.008, 0.002);
          if (t < until && rand() < pause)
            move(2 + 4 * rand(), u + 0.012, v - 0.008);
        }
        if (!(t > before)) break;
      }
    }
    return route;
  }
  function highlight(s, t, w, h) {
    if (!s?.line) return null;
    const { box, c, m, aspect, fps } = s.line;
    const xy = map(c, m, t, aspect, fps);
    const [l, top] = xy(box.x, box.y),
      [r, b] = xy(box.r, box.b);
    const x = Math.round(Math.max(l - 0.003, s.safe.x) * w),
      y = Math.round(Math.max(top - 0.004, s.safe.y) * h);
    const width = Math.round(Math.min(r + 0.003, s.safe.r) * w) - x;
    const height = Math.round(Math.min(b + 0.004, s.safe.b) * h) - y;
    return width > 1 && height > 1 ? [x, y, width, height] : null;
  }
  const api = { map, order, plan, highlight };
  if (typeof module !== "undefined") module.exports = api;
  else root.ReadingMotion = api;
})(globalThis, typeof module !== "undefined" ? require("./model") : Timeline);
