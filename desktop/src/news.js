(function (root, T) {
  const id = () => crypto.randomUUID(),
    end = (c) => c.start + T.duration(c),
    clips = (p, r) => p.clips.filter((c) => c.story === r.id),
    kind = (p, c) => p.media.find((m) => m.id === c.mediaId)?.kind;
  function span(cs) {
    const start = Math.min(...cs.map((c) => c.start));
    return { start, d: T.total(cs) - start };
  }
  function rows(p) {
    return (p.news || [])
      .filter((r) => clips(p, r).length)
      .sort((a, b) => span(clips(p, a)).start - span(clips(p, b)).start);
  }
  function move(cs, to) {
    const delta = to - span(cs).start;
    for (const c of cs) {
      c.start = Math.max(0, c.start + delta);
      for (const s of c.joinedSegments || []) s.start += delta;
    }
  }
  function capture(p, r) {
    const cs = structuredClone(clips(p, r));
    if (!cs.length) return;
    move(cs, 0);
    r.saved = cs;
  }
  function restore(p, r) {
    const cs = structuredClone(r.saved);
    move(cs, T.total(p.clips));
    for (const c of cs) {
      while (T.trackCount(p) <= c.track) T.addTrack(p);
      p.clips.push(c);
    }
    r.excluded = false;
    if (p.show?.titles) title(p, r);
  }
  function mark(p, r) {
    const cs = clips(p, r),
      a = cs.find((c) => c.voiceNews) || cs[0];
    if (!a) return;
    const m = p.markers.find((m) => m.story === r.id) || {
      story: r.id,
      id: id(),
    };
    if (!p.markers.includes(m)) p.markers.push(m);
    T.anchorMarker(m, a, a.start);
    m.name = r.title;
  }
  function fit(p, r, mode) {
    if (!mode || mode === "manual") return;
    const cs = clips(p, r),
      audio = cs.filter((c) => c.voiceNews),
      pics = cs
        .filter((c) => kind(p, c) === "image")
        .sort((a, b) => a.start - b.start);
    if (!audio.length || !pics.length) throw Error("Servono voce e foto.");
    const { start, d } = span(audio),
      sum = pics.reduce((s, c) => s + T.duration(c), 0);
    let t = start;
    for (const [i, c] of pics.entries()) {
      if (mode === "last" && i !== pics.length - 1) continue;
      if (mode === "keep" && c.start >= start + d)
        throw Error("Una foto inizia dopo la fine della voce.");
      if (["even", "ratio"].includes(mode)) {
        const len =
          mode === "even" ? d / pics.length : (d * T.duration(c)) / sum;
        c.start = t;
        t += len;
      } else t = mode === "keep" ? Math.min(end(c), start + d) : start + d;
      if (i === pics.length - 1) t = start + d;
      if (t - c.start < 0.001) throw Error("Spazio insufficiente per le foto.");
      c.out = c.in + (t - c.start) * (c.speed || 1);
    }
  }
  function title(p, r) {
    const cs = clips(p, r),
      { start, d } = span(cs);
    if (cs.some((c) => c.newsTitle)) return;
    const m = {
      id: id(),
      kind: "annotation",
      name: r.title,
      duration: d,
      hasAudio: false,
    };
    p.media.push(m);
    let track = Math.max(...cs.map((c) => c.track)) + 1;
    while (T.trackCount(p) <= track) T.addTrack(p);
    p.clips.push({
      id: id(),
      story: r.id,
      newsTitle: true,
      mediaId: m.id,
      track,
      start,
      in: 0,
      out: d,
      speed: 1,
      volume: 0,
      annotation: {
        type: "text",
        text: r.title,
        font: "Arial",
        size: 52,
        color: "#ffffff",
        background: "#15191f",
        backgroundEnabled: true,
        x: 50,
        y: 85,
        length: 25,
        angle: 0,
        lineWidth: 10,
        animate: 0,
      },
    });
  }
  function assign(p, role, preset) {
    const cfg = (p.show ??= {});
    if (!preset) {
      delete cfg[role];
      return;
    }
    const content = structuredClone(preset.content);
    for (const m of content.media) {
      const found = p.media.find((o) => o.path && o.path === m.path);
      const newId = found?.id || id();
      for (const c of content.clips) if (c.mediaId === m.id) c.mediaId = newId;
      if (!found) p.media.push({ ...m, id: newId, zipAsset: true });
    }
    cfg[role] = {
      name: preset.name,
      duration: preset.duration,
      clips: content.clips,
    };
  }
  function schedule(p, order = rows(p), at = p.newsStart ?? 0) {
    const cfg = p.show || {};
    if (!Number.isFinite(at) || at < 0) throw Error("Inizio non valido");
    if (
      order.some(
        (r) =>
          r.after && !["long", "normal", "extra", "none"].includes(r.after),
      )
    )
      throw Error("Separatore non valido");
    p.newsStart = at;
    p.clips = p.clips.filter((c) => !c.broadcast);
    p.markers = (p.markers || []).filter(
      (m) => !m.story || order.some((r) => r.id === m.story),
    );
    let t = at;
    function lane(c, first) {
      if (p.clips.length >= 5000) throw Error("Troppi elementi nella scaletta");
      c.track = first;
      while (p.trackMuted?.[c.track] || !T.canPlace(p.clips, [c])) {
        if (++c.track >= T.MAX_TRACKS) throw Error("Tracce insufficienti");
      }
      while (T.trackCount(p) <= c.track) T.addTrack(p);
      p.clips.push(c);
    }
    function bumper(role) {
      const preset = cfg[role];
      if (!preset) return;
      const link = id();
      for (const old of [...preset.clips].sort((a, b) => a.track - b.track)) {
        const c = {
          ...structuredClone(old),
          id: id(),
          start: t + old.start,
          broadcast: role,
          stingerId: link,
          linkId: link,
          stingerName: preset.name,
        };
        delete c.story;
        delete c.groupId;
        delete c.voiceNews;
        for (const s of c.joinedSegments || []) s.start += t;
        lane(
          c,
          Math.max(
            0,
            old.track - Math.min(...preset.clips.map((x) => x.track)),
          ),
        );
      }
      t += preset.duration;
    }
    // Place stories before assigning transition lanes so audio tails never block the voice.
    const breaks = [];
    function reserve(role) {
      if (
        ["long", "normal", "intro", "outro", "extra"].includes(role) &&
        cfg[role]
      ) {
        breaks.push([role, t]);
        t += cfg[role].duration;
      }
    }
    if (order.length) reserve("intro");
    order.forEach((r, i) => {
      const cs = clips(p, r);
      if (!cs.length) return;
      move(cs, t);
      mark(p, r);
      t += span(cs).d;
      if (i < order.length - 1)
        reserve(r.after || (i % 2 === 0 && cfg.long ? "long" : "normal"));
      else if (cfg.close !== false) reserve("normal");
    });
    if (order.length) reserve("outro");
    const finish = t;
    for (const [role, start] of breaks) {
      t = start;
      bumper(role);
    }
    const stop = Math.max(
      finish,
      ...p.clips.filter((c) => c.broadcast).map(end),
    );
    if (!order.length) return;
    const voices = order
      .flatMap((r) => clips(p, r))
      .filter(
        (c) =>
          c.voiceNews && !c.muted && !p.trackMuted?.[c.track] && T.hasVolume(c),
      );
    for (const role of ["logo", "music"]) {
      const m = p.media.find((x) => x.id === cfg[role]);
      if (!m) continue;
      for (let start = at; start < stop - 0.001;) {
        const d = Math.min(stop - start, role === "logo" ? 86400 : m.duration);
        if (d < 0.001 || p.clips.length >= 5000)
          throw Error("Sottofondo troppo breve");
        const c = {
          broadcast: role,
          id: id(),
          mediaId: m.id,
          start,
          in: 0,
          out: d,
          speed: 1,
          volume: 0.22,
        };
        if (role === "logo") c.layout = { x: 81, y: 4, width: 15, height: 15 };
        else if (cfg.duck !== false) {
          const times = new Set([0, d]);
          for (const v of voices)
            for (const s of [v.start - 0.25, v.start, end(v), end(v) + 0.25])
              if (s > start && s < start + d) times.add(s - start);
          c.volumePoints = [...times]
            .sort((a, b) => a - b)
            .map((time) => ({
              time,
              value:
                0.07 +
                0.15 *
                  Math.min(
                    1,
                    ...voices.map(
                      (v) =>
                        Math.max(
                          0,
                          v.start - start - time,
                          start + time - end(v),
                        ) / 0.25,
                    ),
                  ),
            }));
        }
        lane(
          c,
          role === "logo"
            ? Math.max(
                0,
                ...p.clips
                  .filter(
                    (x) => x.broadcast !== "logo" && kind(p, x) !== "audio",
                  )
                  .map((x) => x.track + 1),
              )
            : 0,
        );
        start += d;
      }
    }
  }
  function adapt(p, before) {
    if (!p.news?.some((r) => r.fit && r.fit !== "manual")) return;
    const old = new Map(before.clips.map((c) => [c.id, c]));
    let changed = false;
    for (const r of rows(p)) {
      if (!r.fit || r.fit === "manual") continue;
      if (
        clips(p, r).some(
          (c) =>
            c.voiceNews &&
            !c.freeNews &&
            old.has(c.id) &&
            Math.abs(T.duration(c) - T.duration(old.get(c.id))) > 1e-7,
        )
      ) {
        fit(p, r, r.fit);
        changed = true;
      }
    }
    if (changed) {
      schedule(p);
      if (!T.canPlace([], p.clips))
        throw Error("Spazio insufficiente per adattare le foto");
      T.validate(p);
    }
  }
  function check(p) {
    const issues = [],
      used = new Set();
    for (const r of rows(p)) {
      const cs = clips(p, r),
        { start, d } = span(cs),
        key = r.title.trim().toLowerCase();
      if (used.has(key))
        issues.push([start, "Possibile duplicato · " + r.title]);
      used.add(key);
      for (const audio of [true, false]) {
        const list = cs
          .filter((c) =>
            audio
              ? c.voiceNews &&
                !c.muted &&
                !p.trackMuted?.[c.track] &&
                T.hasVolume(c)
              : ["image", "video"].includes(kind(p, c)),
          )
          .sort((a, b) => a.start - b.start);
        let t = start;
        for (const c of [...list, { start: start + d, in: 0, out: 0 }]) {
          if (c.start > t + 0.04)
            issues.push([
              t,
              r.title +
                " · " +
                (audio ? "senza voce" : "senza immagini") +
                " per " +
                (c.start - t).toFixed(2) +
                " s",
            ]);
          t = Math.max(t, end(c));
        }
      }
      if (cs.some((c) => c.freeNews))
        issues.push([start, "Clip scollegata · " + r.title]);
    }
    let t = 0;
    for (const c of p.clips
      .filter((c) => !["music", "logo"].includes(c.broadcast))
      .sort((a, b) => a.start - b.start)) {
      if (c.start > t + 0.04)
        issues.push([t, "Spazio vuoto · " + (c.start - t).toFixed(2) + " s"]);
      t = Math.max(t, end(c));
    }
    return issues;
  }
  function clock(s) {
    const n = Math.floor(s + 0.00001);
    return [Math.floor(n / 3600), Math.floor(n / 60) % 60, n % 60]
      .slice(n >= 3600 ? 0 : 1)
      .map((x) => String(x).padStart(2, "0"))
      .join(":");
  }
  function chapters(p) {
    const a = rows(p).map((r) => [span(clips(p, r)).start, r.title]);
    if (a[0]?.[0] >= 1) a.unshift([0, "Introduzione"]);
    return a
      .map(([t, s]) => clock(t) + " " + s.replace(/[\r\n]+/g, " "))
      .join("\n");
  }
  const api = {
    rows,
    clips,
    span,
    capture,
    restore,
    fit,
    title,
    assign,
    schedule,
    adapt,
    check,
    clock,
    chapters,
    mark,
  };
  if (typeof module !== "undefined") module.exports = api;
  else root.News = api;
})(globalThis, typeof module !== "undefined" ? require("./model") : Timeline);
