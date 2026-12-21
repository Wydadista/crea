window.pointerPreview = (() => {
  const dialog = $("pointerDialog");
  let plan, icon, key;
  function invalidate() {
    plan = null;
  }
  function draw(ctx, t, w, h) {
    if (!project.pointer) return;
    plan ||= NaturalPointer.plan(project, Number($("exportFps").value) || 30);
    const rect = NaturalPointer.highlight(plan, t, w, h);
    if (rect) {
      ctx.save();
      ctx.fillStyle = "rgba(255,212,71,0.28)";
      ctx.fillRect(...rect);
      ctx.restore();
    }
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
  const A = ArticleAnalysis;
  const progress = $("pointerSummary");
  let generation = 0;
  function snapshot(img, w, h, transparent = false) {
    const cv = document.createElement("canvas");
    cv.width = Math.max(1, Math.round(w));
    cv.height = Math.max(1, Math.round(h));
    const ctx = cv.getContext("2d", { willReadFrequently: true });
    if (!transparent) {
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, cv.width, cv.height);
    }
    ctx.drawImage(img, 0, 0, cv.width, cv.height);
    return {
      canvas: cv,
      read: () => ctx.getImageData(0, 0, cv.width, cv.height),
    };
  }
  function wait(v, type) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => finish(false), 4500);
      function finish(ok) {
        clearTimeout(timer);
        v["on" + type] = v.onerror = null;
        ok ? resolve() : reject(Error("Video non disponibile"));
      }
      v["on" + type] = () => finish(true);
      v.onerror = () => finish(false);
    });
  }
  async function sampleVideo(m, clips) {
    const v = document.createElement("video");
    v.muted = true;
    try {
      const ready = wait(v, "loadeddata");
      v.src = m.url;
      await ready;
      const ratio = Math.min(1, 1600 / v.videoWidth, 1000 / v.videoHeight);
      // Probe edited source ranges, not just the head of the original file.
      const total = clips.reduce((s, c) => s + c.out - c.in, 0);
      for (const fraction of [0.12, 0.5, 0.87]) {
        let offset = total * fraction;
        for (const c of clips) {
          if (offset > c.out - c.in) {
            offset -= c.out - c.in;
            continue;
          }
          const done = wait(v, "seeked");
          v.currentTime = c.in + offset;
          await done;
          if (
            A.hasArrow(
              snapshot(v, v.videoWidth * ratio, v.videoHeight * ratio).read(),
            )
          )
            return { arrow: true };
          break;
        }
      }
      return { arrow: false };
    } finally {
      v.removeAttribute("src");
      v.load();
    }
  }
  async function imageFeatures(m, overlay, detect) {
    const img = new Image();
    img.src = m.url;
    await img.decode();
    if (overlay)
      return { box: A.alphaBox(snapshot(img, 256, 144, true).read()) };
    const w = img.naturalWidth,
      h = img.naturalHeight;
    const scale = Math.min(1.6, 1800 / w, 2300 / h);
    const page = snapshot(img, w * scale, h * scale);
    if (detect) {
      const k = Math.min(1, 1600 / w, 1000 / h);
      if (A.hasArrow(snapshot(img, w * k, h * k).read()))
        return { arrow: true };
    }
    const small = snapshot(img, 384, 216).read();
    const blob = await new Promise((resolve) =>
      page.canvas.toBlob(resolve, "image/png"),
    );
    let lines = [],
      failed = false;
    try {
      lines = await studio.readArticle(
        new Uint8Array(await blob.arrayBuffer()),
      );
    } catch {
      failed = true;
    }
    return { lines, photos: A.photos(small, lines), failed };
  }
  function summary(cfg) {
    const rows = Object.values(cfg?.analysis || {});
    const lines = rows.flatMap((r) => r.lines || []);
    const photos = rows.reduce((n, r) => n + (r.photos?.length || 0), 0);
    const hidden = rows.filter((r) => r.arrow).length;
    const failed = rows.filter((r) => r.failed).length;
    return (
      lines.length +
      " righe · " +
      lines.filter((l) => l.number != null).length +
      " con cifre · " +
      photos +
      " aree foto · " +
      hidden +
      " cursori rilevati" +
      (failed ? " · Analisi incompleta per " + failed + " file" : "")
    );
  }
  async function analyzeNew(
    p,
    files,
    notify = () => {},
    cancelled = () => false,
  ) {
    const cfg = p.pointer;
    if (cfg?.version !== 2) return;
    const targets = [];
    for (const m of files) {
      const clips = p.clips.filter((c) => c.mediaId === m.id);
      if (!clips.length || !["image", "video"].includes(m.kind)) continue;
      if (
        m.kind === "video" &&
        (!cfg.detect || clips.every((c) => c.broadcast || c.stingerId))
      )
        continue;
      if (!cfg.analysis[m.id] || cfg.analysis[m.id].failed)
        targets.push({ m, clips });
    }
    for (const [i, { m, clips }] of targets.entries()) {
      if (cancelled()) return;
      notify(i + 1 + " / " + targets.length + " · " + m.name);
      try {
        cfg.analysis[m.id] =
          m.kind === "video"
            ? await sampleVideo(m, clips)
            : await imageFeatures(
                m,
                clips.every((c) => c.newsOverlay || c.broadcast || c.stingerId),
                cfg.detect,
              );
      } catch {
        cfg.analysis[m.id] = { failed: true };
      }
    }
  }
  // Import and photo edits are staged until analysis is finished or cancelled.
  async function prepare(p, files = p.media) {
    if (p.pointer?.version !== 2) return true;
    const d = el("dialog", "newsDialog");
    const label = el("p", "hint");
    const cancel = el("button", "", "Annulla");
    cancel.onclick = () => d.close();
    d.append(el("h2", "", "Lettura intelligente"), label, cancel);
    document.body.append(d);
    d.showModal();
    try {
      await analyzeNew(
        p,
        files,
        (text) => {
          label.textContent = text;
        },
        () => !d.open,
      );
      return d.open;
    } finally {
      d.close();
      d.remove();
    }
  }
  function options() {
    const manual = !$("pointerSmart").checked;
    $("pointerHighlight").disabled = manual;
    $("pointerDetect").disabled = manual;
  }
  $("pointerSmart").onchange = options;
  $("mouseSettings").onclick = () => {
    pause();
    const cfg = project.pointer;
    $("pointerMode").value = cfg?.mode || "off";
    $("pointerSpeed").value = cfg?.speed ?? 1;
    $("pointerSize").value = cfg?.size ?? 36;
    $("pointerPause").value = cfg?.pause ?? 0.65;
    $("pointerSmart").checked = !cfg || cfg.version === 2 || !!cfg.points;
    $("pointerHighlight").checked = !!cfg?.highlight;
    $("pointerDetect").checked = cfg?.detect ?? true;
    progress.textContent = cfg?.analysis
      ? summary(cfg)
      : "Scegli le immagini su cui mostrare il mouse.";
    options();
    dialog.showModal();
  };
  function busy(value) {
    dialog.querySelector("fieldset").disabled = value;
    $("pointerApply").disabled = value;
  }
  async function apply(regenerate) {
    const current = ++generation;
    const cfg = {
      version: $("pointerSmart").checked ? 2 : 1,
      mode: $("pointerMode").value,
      speed: +$("pointerSpeed").value,
      size: +$("pointerSize").value,
      pause: +$("pointerPause").value,
      highlight: $("pointerHighlight").checked,
      detect: $("pointerDetect").checked,
      seed:
        (!regenerate && project.pointer?.seed) ||
        crypto.getRandomValues(new Uint32Array(1))[0],
    };
    if (regenerate && cfg.mode === "off") cfg.mode = "all";
    busy(true);
    const cancelled = () => !dialog.open || generation !== current;
    try {
      if (cfg.mode !== "off" && cfg.version === 2) {
        cfg.analysis =
          project.pointer?.detect === cfg.detect
            ? { ...project.pointer.analysis }
            : {};
        await analyzeNew(
          { ...project, pointer: cfg },
          project.media,
          (s) => {
            progress.textContent = "Analisi " + s;
          },
          cancelled,
        );
      }
      if (cancelled()) return;
      checkpoint();
      if (cfg.mode === "off") delete project.pointer;
      else project.pointer = cfg;
      dialog.close();
      changed();
      if (cfg.analysis) toast(summary(cfg));
    } finally {
      if (current === generation) busy(false);
    }
  }
  dialog.addEventListener("close", () => {
    generation++;
    busy(false);
  });
  $("pointerApply").onclick = safe(() => apply(false));
  $("pointerNew").onclick = safe(() => apply(true));
  $("pointerCancel").onclick = () => dialog.close();
  return { draw, invalidate, prepare };
})();
