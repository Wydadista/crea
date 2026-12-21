/* Image measurements in normalized source coordinates. No bitmap or article
   text needs to be kept in a project after the analysis. */
(function (root) {
  function alphaBox({ data, width: w, height: h }) {
    let l = w,
      t = h,
      r = 0,
      b = 0;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        if (data[4 * (y * w + x) + 3] < 65) continue;
        l = Math.min(l, x);
        t = Math.min(t, y);
        r = Math.max(r, x + 1);
        b = Math.max(b, y + 1);
      }
    return r > l ? { x: l / w, y: t / h, r: r / w, b: b / h } : null;
  }
  // Look for a straight dark left edge, diagonal border and white interior
  // of a standard arrow. Checking the stem separately rejects most letters.
  function hasArrow({ data, width: w, height: h }) {
    const gray = new Uint8Array(w * h);
    for (let i = 0; i < gray.length; i++)
      gray[i] = (data[i * 4] + data[i * 4 + 1] * 2 + data[i * 4 + 2]) / 4;
    for (let y = 0; y < h - 12; y++)
      for (let x = 0; x < w - 9; x++) {
        const k = y * w + x;
        if (
          gray[k] > 112 ||
          gray[k + w] > 125 ||
          gray[k + w * 5] > 125 ||
          gray[k + w * 6 + 3] < 186
        )
          continue;
        for (const size of [14, 17, 20, 24, 28, 32, 36, 42, 48, 56, 64]) {
          if (y + size > h || x + size * 0.75 > w) break;
          const at = (a, b) =>
            gray[k + Math.round(size * a) + Math.round(size * b) * w];
          let hits = 0;
          for (const d of [0.22, 0.3, 0.38, 0.46, 0.54, 0.62]) {
            if (at(0, d) < 135 && at(0.1, d) > 178) hits++;
          }
          if (hits < 5) continue;
          let diag = 0;
          for (const d of [0.18, 0.26, 0.34, 0.42, 0.49]) {
            const u = d * 1.33;
            if (
              at(u - 0.13, d) > 170 &&
              Math.min(at(u, d), at(u - 0.04, d), at(u + 0.04, d)) < 140
            )
              diag++;
          }
          if (diag < 4) continue;
          if (
            at(0.26, 0.52) > 145 &&
            at(0.4, 0.75) > 150 &&
            Math.min(at(0.3, 0.8), at(0.33, 0.8), at(0.36, 0.8)) < 130 &&
            Math.min(at(0.51, 0.75), at(0.54, 0.75), at(0.57, 0.75)) < 130
          )
            return true;
        }
      }
    return false;
  }

  // Flood-fill textured cells outside recognized text. A large connected
  // region is more likely to be a photograph than a button or a separator.
  function photos({ width: w, height: h, data }, lines) {
    const cols = 24,
      rows = 18,
      grid = new Uint8Array(cols * rows);
    for (let row = 0; row < rows; row++)
      for (let col = 0; col < cols; col++) {
        const x = (col + 0.5) / cols,
          y = (row + 0.5) / rows;
        if (
          lines.some(
            (l) =>
              x >= l.x - 0.01 &&
              x <= l.r + 0.01 &&
              y >= l.y - 0.02 &&
              y <= l.b + 0.02,
          )
        )
          continue;
        const bins = new Set();
        let edges = 0,
          n = 0;
        for (
          let j = Math.floor((row * h) / rows);
          j < Math.floor(((row + 1) * h) / rows);
          j++
        )
          for (
            let i = Math.floor((col * w) / cols) + 1;
            i < Math.floor(((col + 1) * w) / cols);
            i++
          ) {
            const k = (w * j + i) * 4;
            bins.add(
              (data[k] >> 4) * 256 +
                (data[k + 1] >> 4) * 16 +
                (data[k + 2] >> 4),
            );
            if (Math.abs(data[k + 1] - data[k - 3]) > 5) edges++;
            n++;
          }
        if (bins.size >= 8 && edges > n * 0.15) grid[row * cols + col] = 1;
      }
    const out = [];
    for (let i = 0; i < grid.length; i++) {
      if (!grid[i]) continue;
      const todo = [i];
      grid[i] = 0;
      let l = cols,
        r = 0,
        t = rows,
        b = 0,
        count = 0;
      while (todo.length) {
        const cell = todo.pop(),
          x = cell % cols,
          y = Math.floor(cell / cols);
        l = Math.min(l, x);
        r = Math.max(r, x + 1);
        t = Math.min(t, y);
        b = Math.max(b, y + 1);
        count++;
        for (const next of [
          cell - cols,
          cell + cols,
          x > 0 ? cell - 1 : -1,
          x < cols - 1 ? cell + 1 : -1,
        ]) {
          if (grid[next]) {
            grid[next] = 0;
            todo.push(next);
          }
        }
      }
      if (count >= 10 && r - l >= 4 && b - t >= 3)
        out.push({ x: l / cols, y: t / rows, r: r / cols, b: b / rows, count });
    }
    return out.sort((a, b) => b.count - a.count).slice(0, 4);
  }
  const api = { hasArrow, alphaBox, photos };
  if (typeof module !== "undefined") module.exports = api;
  else root.ArticleAnalysis = api;
})(globalThis);
