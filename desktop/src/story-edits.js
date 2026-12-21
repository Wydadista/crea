/* Local photo edits and checks on incoming stories share the episode clock. */
(function (root, T, N) {
  const end = (c) => c.start + T.duration(c);
  const close = (a, b) => Math.abs(a - b) < 1e-7;
  const photo = (p, c) =>
    !!c &&
    !c.newsOverlay &&
    !c.newsTitle &&
    !c.broadcast &&
    !c.stingerId &&
    p.media.find((m) => m.id === c.mediaId)?.kind === "image";
  function editPhoto(input, id, action, files = []) {
    const p = structuredClone(input),
      c = p.clips.find((x) => x.id === id);
    if (!photo(p, c)) throw Error("Seleziona una foto o uno screenshot.");
    const story = p.news?.find((r) => r.id === c.story);
    if (c.groupId && action !== "replace")
      throw Error("Separa le clip unite prima di cambiare il numero di foto.");
    if (action === "fill") {
      const titles = p.clips.filter(
        (x) => x.story === c.story && (x.newsOverlay || x.newsTitle),
      );
      const boundary = (t) =>
        titles.some((x) => close(x.start, t) || close(end(x), t));
      const neighbours = p.clips.filter(
        (x) =>
          x !== c &&
          photo(p, x) &&
          x.track === c.track &&
          x.story === c.story &&
          !x.groupId &&
          !!x.freeNews === !!c.freeNews,
      );
      const left = neighbours.find(
        (x) => close(end(x), c.start) && !boundary(c.start),
      );
      const right = neighbours.find(
        (x) => close(x.start, end(c)) && !boundary(end(c)),
      );
      const target = left || right;
      if (!target)
        throw Error(
          "Nessuna foto adiacente nello stesso tema. Usa Sostituisci foto.",
        );
      const stop = left ? end(c) : end(target);
      if (!left) target.start = c.start;
      target.out = target.in + (stop - target.start) * (target.speed || 1);
      p.clips = p.clips.filter((x) => x !== c);
      id = target.id;
    } else {
      if (!files.length || files.some((m) => m.kind !== "image"))
        throw Error("Scegli solo immagini.");
      if (action === "replace" && files.length !== 1)
        throw Error("Seleziona una sola foto da sostituire.");
      for (const m of files)
        if (!p.media.some((x) => x.id === m.id))
          p.media.push({ ...m, zipAsset: !!story });
      const assign = (clip, m) => {
        clip.mediaId = m.id;
        if (/screen.?shot|schermata|cattura/i.test(m.name))
          clip.frameKind = "screenshot";
        else delete clip.frameKind;
      };
      if (action === "replace") {
        assign(c, files[0]);
        for (const x of p.clips)
          for (const saved of x.joinedSegments || [])
            if (saved.id === id) assign(saved, files[0]);
      } else if (["before", "after"].includes(action)) {
        const start = c.start,
          slot = T.duration(c) / (files.length + 1);
        if (slot < 0.02)
          throw Error("Intervallo troppo breve per le foto selezionate.");
        const additions = files.map((m) => {
          const item = {
            id: crypto.randomUUID(),
            track: c.track,
            in: 0,
            out: slot,
            volume: 1,
            speed: 1,
          };
          for (const key of [
            "story",
            "freeNews",
            "linkId",
            "layout",
            "backgroundBlur",
          ])
            if (c[key] !== undefined) item[key] = structuredClone(c[key]);
          assign(item, m);
          return item;
        });
        c.out = c.in + slot * (c.speed || 1);
        const seq = action === "before" ? [...additions, c] : [c, ...additions];
        seq.forEach((item, i) => (item.start = start + i * slot));
        p.clips.splice(p.clips.indexOf(c), 1, ...seq);
        id = additions[0].id;
      } else throw Error("Operazione foto sconosciuta.");
    }
    if (story) N.capture(p, story);
    return { project: T.validate(p), id };
  }

  const normal = (s) =>
    String(s || "")
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[\u0640\u064b-\u065f]/g, "")
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
  function descriptor(p, r, saved = false) {
    const cs = saved ? r.saved : N.clips(p, r);
    const media = new Map(p.media.map((m) => [m.id, m]));
    const sources = cs
      .filter((c) => c.voiceNews)
      .map((c) => {
        const m = media.get(c.mediaId);
        return {
          path: m?.path,
          digest: m?.digest,
          from: c.in,
          to: c.out,
          url: c.newsSource?.url,
        };
      });
    return {
      id: r.id,
      title: r.title,
      archive: r.archiveId,
      start: saved ? null : N.span(cs).start,
      sources,
    };
  }
  function match(a, b) {
    if (a.id === b.id || (a.archive && a.archive === b.archive))
      return "Stessa notizia";
    for (const u of a.sources)
      for (const v of b.sources) {
        const overlap = Math.min(u.to, v.to) - Math.max(u.from, v.from);
        if (
          overlap > 0.001 &&
          ((u.digest && u.digest === v.digest) ||
            (u.path &&
              u.path === v.path &&
              !(u.digest && v.digest && u.digest !== v.digest)))
        )
          return "Stessa registrazione e tratto in comune";
        if (u.url && u.url === v.url) return "Stesso articolo";
      }
    if (normal(a.title) && normal(a.title) === normal(b.title))
      return "Titolo uguale";
    return null;
  }
  // Only remove newly appended rows, retaining the position of every old clip.
  function skipAppended(old, p, rows, accepted) {
    const keep = new Set(accepted.map((a) => a.id)),
      removed = new Set();
    let shift = 0;
    for (const r of rows) {
      const cs = N.clips(p, r);
      if (!keep.has(r.id)) {
        shift += N.span(cs).d;
        removed.add(r.id);
      } else if (shift) {
        for (const c of cs) {
          c.start -= shift;
          for (const s of c.joinedSegments || []) s.start -= shift;
        }
        for (const m of p.markers || []) if (m.story === r.id) m.time -= shift;
      }
    }
    if (!removed.size) return;
    p.news = p.news.filter((r) => !removed.has(r.id));
    p.markers = p.markers.filter((m) => !removed.has(m.story));
    p.clips = p.clips.filter((c) => !removed.has(c.story));
    const used = new Set(old.media.map((m) => m.id));
    for (const c of p.clips) {
      used.add(c.mediaId);
      for (const a of c.attachments || []) used.add(a.mediaId);
    }
    p.media = p.media.filter((m) => used.has(m.id));
  }
  const api = { photo, editPhoto, descriptor, match, skipAppended };
  if (typeof module !== "undefined") module.exports = api;
  else root.StoryEdits = api;
})(
  globalThis,
  typeof module !== "undefined" ? require("./model") : Timeline,
  typeof module !== "undefined" ? require("./news") : News,
);
