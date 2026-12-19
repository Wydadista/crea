window.pointerPreview = (() => {
  const dialog = $("pointerDialog");
  let plan, icon, key;
  function invalidate() {
    plan = null;
  }
  function draw(ctx, t, w, h) {
    if (!project.pointer) return;
    plan ||= NaturalPointer.plan(project);
    const pos = NaturalPointer.at(plan, t, w, h);
    if (!pos) return;
    if (key !== h + ":" + project.pointer.size) {
      const { pixels, size } = NaturalPointer.arrow(project.pointer, h);
      icon = document.createElement("canvas");
      icon.width = icon.height = size;
      icon
        .getContext("2d")
        .putImageData(new ImageData(pixels, size, size), 0, 0);
      key = h + ":" + project.pointer.size;
    }
    ctx.drawImage(icon, ...pos);
  }
  // Rank safe cells by local contrast. Store normalized targets, never pixels.
  async function targets(m) {
    const img = new Image();
    img.src = m.url;
    await img.decode();
    const cv = document.createElement("canvas");
    cv.width = 160;
    cv.height = 90;
    const g = cv.getContext("2d");
    g.drawImage(img, 0, 0, 160, 90);
    const data = g.getImageData(0, 0, 160, 90).data;
    const cells = [];
    for (let y = 20; y <= 48; y += 7)
      for (let x = 24; x <= 112; x += 11) {
        let score = 0;
        for (let j = y; j < y + 7; j++)
          for (let i = x; i < x + 11; i++) {
            const k = 4 * (160 * j + i);
            score +=
              Math.abs(data[k + 1] - data[k - 639]) +
              Math.abs(data[k + 1] - data[k - 3]);
          }
        cells.push({ x: (x + 5) / 160, y: (y + 3) / 90, score });
      }
    return cells
      .filter((c) => c.score > 300)
      .sort((a, b) => b.score - a.score)
      .slice(0, 10);
  }
  $("mouseSettings").onclick = () => {
    pause();
    const cfg = project.pointer;
    $("pointerMode").value = cfg?.mode || "off";
    $("pointerSpeed").value = cfg?.speed ?? 1;
    $("pointerSize").value = cfg?.size ?? 36;
    $("pointerPause").value = cfg?.pause ?? 0.65;
    $("pointerSmart").checked = !!cfg?.points;
    dialog.showModal();
  };
  async function apply(regenerate) {
    const cfg = {
      version: 1,
      mode: $("pointerMode").value,
      speed: +$("pointerSpeed").value,
      size: +$("pointerSize").value,
      pause: +$("pointerPause").value,
      seed:
        (!regenerate && project.pointer?.seed) ||
        crypto.getRandomValues(new Uint32Array(1))[0],
    };
    if (regenerate && cfg.mode === "off") cfg.mode = "all";
    const form = dialog.querySelector("fieldset");
    form.disabled = true;
    let failed = 0;
    try {
      if (cfg.mode !== "off" && $("pointerSmart").checked) {
        cfg.points = {};
        for (const m of project.media.filter((m) => m.kind === "image")) {
          if (!dialog.open) return;
          try {
            cfg.points[m.id] = await targets(m);
          } catch {
            failed++;
          }
        }
      }
      if (!dialog.open) return;
      checkpoint();
      if (cfg.mode === "off") delete project.pointer;
      else project.pointer = cfg;
      dialog.close();
      changed();
      if (failed)
        toast(
          "Analisi non disponibile per " +
            failed +
            " immagini. Movimento standard.",
        );
    } finally {
      form.disabled = false;
    }
  }
  $("pointerApply").onclick = () => apply(false);
  $("pointerNew").onclick = () => apply(true);
  $("pointerCancel").onclick = () => dialog.close();
  return { draw, invalidate };
})();
