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
    if (p.show?.titles && !r.fromTimeline) title(p, r);
  }
  function mark(p, r) {
    const cs = clips(p, r),
      a = cs.sort((x,y) => x.start-y.start).find((c) => r.fromTimeline || c.voiceNews) || cs[0];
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
        .filter((c) => !c.newsOverlay && kind(p, c) === "image")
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
    if (cs.some((c) => c.newsTitle || c.newsOverlay)) return;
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
  // Keep external clips fixed. If necessary, relocate a whole story lane
  // instead of moving individual frames or adding one track per clip.
  function allocate(p, order) {
    if (!T.overlaps(p.clips)) return;
    const managed = new Set(order.map((r) => r.id));
    const occupied = p.clips.filter((c) => !managed.has(c.story));
    const kinds = new Map(p.media.map((m) => [m.id, m.kind]));
    for (const r of order) {
      const groups = new Map();
      for (const c of clips(p, r)) {
        if (!groups.has(c.track)) groups.set(c.track, []);
        groups.get(c.track).push(c);
      }
      let lastVisual = -1;
      for (const [original, group] of [...groups].sort(([a], [b]) => a - b)) {
        if (T.overlaps(group))
          throw Error(
            "Controlla i tagli interni di “" +
              r.title +
              "”. Due clip occupano lo stesso intervallo.",
          );
        const visual = group.some((c) => kinds.get(c.mediaId) !== "audio");
        const floor = visual ? lastVisual + 1 : 0;
        const fits = (n) =>
          n >= floor &&
          n < T.MAX_TRACKS &&
          !!p.trackMuted?.[original] === !!p.trackMuted?.[n] &&
          T.canPlace(
            occupied,
            group.map((c) => ({ ...c, track: n })),
          );
        let track = original;
        if (!fits(track)) {
          track = floor;
          while (track < T.MAX_TRACKS && !fits(track)) track++;
          if (track === T.MAX_TRACKS)
            throw Error("Nessuna traccia compatibile per “" + r.title + "”.");
        }
        while (T.trackCount(p) <= track) T.addTrack(p);
        for (const c of group) {
          c.track = track;
          for (const segment of c.joinedSegments || []) segment.track = track;
        }
        if (visual) lastVisual = track;
        occupied.push(...group);
      }
    }
  }
  function retime(input, ids, speed) {
    const chosen = input.clips.filter((c) => ids.includes(c.id));
    if (
      !chosen.length ||
      !chosen.every(
        (c) =>
          c.story && !c.freeNews && input.news?.some((r) => r.id === c.story),
      )
    )
      return T.retime(input, ids, speed);
    const order = rows(input).map((r) => r.id);
    return T.retime(input, ids, speed, (p) => {
      const old = new Map(input.clips.map((c) => [c.id, c]));
      for (const r of p.news) {
        const cs = clips(p, r);
        if (!cs.some((c) => ids.includes(c.id))) continue;
        const before = cs.map((c) => old.get(c.id));
        // Move following cuts within each affected lane, preserving gaps.
        for (const track of new Set(cs.map((c) => c.track))) {
          let delta = 0;
          for (const c of cs
            .filter((c) => c.track === track)
            .sort((a, b) => old.get(a.id).start - old.get(b.id).start)) {
            const prev = old.get(c.id);
            c.start = prev.start + delta;
            delta += T.duration(c) - T.duration(prev);
          }
        }
        const audio = cs.filter((c) => c.voiceNews);
        if (!audio.some((c) => ids.includes(c.id))) continue;
        const prev = span(before.filter((c) => c.voiceNews)),
          next = span(audio);
        if (
          r.fit !== "manual" &&
          !cs.some((c) => c.freeNews) &&
          cs.some((c) => !c.newsOverlay && kind(p, c) === "image")
        )
          fit(p, r, r.fit || "ratio");
        for (const c of cs.filter(
          (c) => !c.freeNews && (c.newsOverlay || c.newsTitle),
        )) {
          const source = old.get(c.id);
          if (
            Math.abs(source.start - prev.start) < 0.001 &&
            Math.abs(T.duration(source) - prev.d) < 0.001
          )
            c.out = c.in + next.d * (c.speed || 1);
        }
      }
      schedule(
        p,
        order.map((key) => p.news.find((r) => r.id === key)),
      );
    });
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
    function bumper(role, owner, length) {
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
        if (owner) c.breakOwner = owner.id;
        if (cfg.simple || owner?.breakLength) {
          if (old.start >= length - 0.001) continue;
          if (end(old) > length || (kind(p, c) === "image" && Math.abs(end(old) - preset.duration) < 1e-6))
            c.out = c.in + (length - old.start) * (c.speed || 1);
        }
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
    function reserve(role, owner) {
      if (
        ["long", "normal", "intro", "outro", "extra"].includes(role) &&
        cfg[role]
      ) {
        const length = owner?.breakLength ?? cfg[role].duration;
        if (!Number.isFinite(length) || length < 0.001) throw Error("Durata non valida");
        breaks.push([role, t, owner, length]);
        t += length;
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
        reserve(r.after || (i % 2 === 0 && cfg.long ? "long" : "normal"), r);
      else if (cfg.close !== false && r.after !== "none") reserve("normal", r);
    });
    if (order.length) reserve("outro");
    allocate(p, order);
    const finish = t;
    for (const [role, start, owner, length] of breaks) {
      t = start;
      bumper(role, owner, length);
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
                !c.audioDetached &&
                p.media.find(m => m.id === c.mediaId)?.hasAudio !== false &&
                !c.muted &&
                !p.trackMuted?.[c.track] &&
                T.hasVolume(c)
              : !c.newsOverlay && ["image", "video"].includes(kind(p, c)),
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
  // Assign the existing timeline objects in place. Scheduling here would move
  // neighbouring stories and flatten the editor's deliberate gaps.
  function conversionClips(p, ids) {
    const wanted = new Set(T.linkedIds(p.clips, ids));
    const cs = p.clips.filter(c => wanted.has(c.id)).sort((a,b) => a.start-b.start);
    if (!cs.length || cs.length !== wanted.size)
      throw Error("Seleziona una o più clip audio o video nella timeline.");
    if (cs.some(c => c.story))
      throw Error("Una clip appartiene già a una notizia. Seleziona solo clip libere.");
    if (cs.some(c => c.broadcast || c.stingerId))
      throw Error("Escludi gli stacchetti e le clip della regia automatica.");
    if (!cs.some(c => ["audio","video"].includes(kind(p,c))))
      throw Error("Includi almeno una clip audio o video.");
    return cs;
  }
  function fromTimeline(p, ids, name) {
    const cs = conversionClips(p, ids);
    const title = name.trim();
    if (!title || title.length > 200) throw Error("Inserisci un nome da 1 a 200 caratteri.");
    const r = {id:id(), title, created:Date.now(), fit:"manual", fromTimeline:true};
    const first = rows(p)[0];
    p.newsStart = first
      ? Math.min(p.newsStart ?? span(clips(p, first)).start, cs[0].start)
      : cs[0].start;
    (p.news ??= []).push(r);
    p.markers ??= [];
    for (const c of cs) {
      for (const part of [c,...(c.joinedSegments || [])]) {
        part.story = r.id;
        part.freeNews = false;
        part.voiceNews = ["audio","video"].includes(kind(p,part));
      }
    }
    capture(p,r);
    mark(p,r);
    return r;
  }
  function compose(
    p,
    {
      source,
      audio,
      photos = [],
      overlay,
      title,
      linked = true,
      even = true,
      stretch = true,
      seconds = 5,
    },
  ) {
    const existing = source && p.clips.find((c) => c.id === source);
    if (
      source &&
      (!existing ||
        kind(p, existing) !== "audio" ||
        existing.groupId ||
        existing.broadcast ||
        existing.stingerId)
    )
      throw Error("Seleziona una registrazione o una clip audio singola.");
    if (!existing && audio?.kind !== "audio")
      throw Error("Scegli un file audio.");
    if (existing && !photos.length && !overlay)
      throw Error("Aggiungi almeno una foto o un titolo.");
    if (existing && !rows(p).length) p.newsStart = existing.start;
    const previous =
      existing?.story && p.news?.find((r) => r.id === existing.story);
    const r = previous || { id: id(), created: Date.now() };
    r.title = title.trim().slice(0, 200);
    if (!r.title) throw Error("Dai un nome alla notizia.");
    if (!previous) (p.news ??= []).push(r);
    p.markers ??= [];
    function add(m, track, start, len) {
      p.media.push({ ...m, zipAsset: true });
      const c = {
        id: id(),
        mediaId: m.id,
        track,
        start,
        in: 0,
        out: len,
        volume: 1,
        speed: 1,
        story: r.id,
        freeNews: !linked,
      };
      p.clips.push(c);
      return c;
    }
    const voice = existing || add(audio, 0, T.total(p.clips), audio.duration);
    Object.assign(voice, { story: r.id, voiceNews: true, freeNews: !linked });
    const start = voice.start,
      d = T.duration(voice);
    let track = -1;
    function layer() {
      do {
        track++;
        if (track >= T.MAX_TRACKS)
          throw Error("Nessuna traccia libera per le immagini.");
        if (track >= T.trackCount(p)) T.addTrack(p);
      } while (
        p.trackMuted?.[track] ||
        !T.canPlace(p.clips, [{ ...voice, id: id(), track }])
      );
      return track;
    }
    if (photos.length) {
      layer();
      const step = even ? d / photos.length : seconds;
      if (!even && step * (photos.length - 1) >= d)
        throw Error(
          "Le foto non entrano nella voce. Attiva la distribuzione uniforme.",
        );
      photos.forEach((m, i) =>
        add(m, track, start + i * step, Math.min(step, d - i * step)),
      );
    }
    if (overlay) {
      for (const c of clips(p, r))
        if (kind(p, c) === "image") track = Math.max(track, c.track);
      add(
        overlay,
        layer(),
        start,
        stretch ? d : Math.min(seconds, d),
      ).newsOverlay = true;
    }
    if (!existing && p.show?.titles && !overlay) api.title(p, r);
    if (!existing && p.show) schedule(p);
    mark(p, r);
    capture(p, r);
    return voice;
  }
  // A separator occupies one interval, even when it spans several tracks.
  function editBreak(input, clipId, delta = null) {
    const p = structuredClone(input);
    const target = p.clips.find(c => c.id === clipId);
    if (!target?.stingerId) throw Error("Seleziona uno stacchetto");
    const members = p.clips.filter(c => c.stingerId === target.stingerId);
    const visual = members.filter(c => ["image", "video"].includes(kind(p, c)));
    const start = Math.min(...members.map(c => c.start));
    const stop = T.total(visual.length ? visual : members);
    const old = stop - start;
    const length = delta === null ? 0 : Math.max(0.05, old + delta);
    const shift = length - old;
    const owner = target.broadcast && (p.news?.find(r => r.id === target.breakOwner) ||
      rows(p).find(r => Math.abs(T.total(clips(p, r)) - start) < 1e-5));
    if (owner) {
      if (length) owner.breakLength = length;
      else {
        owner.after = "none";
        delete owner.breakLength;
      }
    } else if (!length && ["intro", "outro"].includes(target.broadcast) && p.show) {
      delete p.show[target.broadcast];
    }
    const group = new Set(members);
    p.clips = p.clips.filter(c => {
      if (group.has(c)) {
        if (!length) return false;
        const remaining = start + length - c.start;
        if (remaining < 0.001) return false;
        const media = p.media.find(m => m.id === c.mediaId);
        const rate = c.speed || 1;
        const saved = p.show?.[c.broadcast]?.clips?.find(x =>
          x.mediaId === c.mediaId && Math.abs(x.start - (c.start - start)) < 1e-6);
        c.breakSourceOut ??= saved?.out ?? c.out;
        const extendPhoto = media.kind === "image" && Math.abs(end(c) - stop) < 1e-6;
        c.out = Math.min(extendPhoto ? 86400 : c.breakSourceOut, c.in + remaining * rate);
        return true;
      }
      if (c.start >= stop - 1e-7) {
        c.start = Math.max(0, c.start + shift);
        for (const segment of c.joinedSegments || []) segment.start += shift;
      }
      return true;
    });
    if (length && Math.abs(T.total(p.clips.filter(c => group.has(c) &&
        visual.includes(c))) - start - length) > 1e-6)
      throw Error("Durata oltre il limite del video");
    for (const m of p.markers || []) {
      if (m.time >= stop - 1e-7) m.time = Math.max(0, m.time + shift);
      else if (m.time > start + length) m.time = start + length;
    }
    if (p.newsStart >= stop - 1e-7) p.newsStart = Math.max(0, p.newsStart + shift);
    return T.validate(p);
  }
  // Half-open episode interval. Map both ends independently, once per edit.
  function cut(input, a, b) {
    const p = structuredClone(input), eps = 1e-8;
    const linked = c => c.story && !c.freeNews;
    const voices = p.clips.filter(c => linked(c) && c.voiceNews &&
      c.start < b - eps && end(c) > a + eps);
    if (!(Number.isFinite(a) && Number.isFinite(b) && a >= 0 &&
          b > a && b <= T.total(p.clips) + eps && voices.length))
      throw Error("Seleziona un intervallo sul parlato della notizia.");
    const map = t => t <= a ? t : t < b ? a : t - (b - a);
    const affected = new Set(voices.map(c => c.story));
    p.clips = p.clips.flatMap(c => {
      const stop = end(c), start = c.start;
      if ((!linked(c) && !c.broadcast && !c.stingerId) || stop <= a + eps) return [c];
      if (start >= b - eps) {
        move([c], map(start));
        return [c];
      }
      if (start >= a - eps && stop <= b + eps) return [];
      if (c.joinedSegments) throw Error("Separa prima le clip unite che attraversano il taglio.");
      const still = ["image","annotation","effect"].includes(kind(p,c));
      if (still) {
        c.start = map(start);
        c.out = c.in + (map(stop) - c.start) * (c.speed || 1);
        return [c];
      }
      const parts = [];
      c.sourceInstanceId ||= c.id;
      if (start < a - eps) parts.push({...c, out:T.sourceTime(c,a)});
      if (stop > b + eps) {
        const right = {...c, start:a, in:T.sourceTime(c,b)};
        if (parts.length) right.id = id();
        parts.push(right);
      }
      for (const part of parts) if (part.attachments)
        part.attachments = part.attachments.filter(x => x.sourceIn < part.out && x.sourceOut > part.in)
          .map(x => ({...x, parentId:part.id, id:part.id === c.id ? x.id : id()}));
      return parts;
    });
    for (const m of p.markers || []) if (m.story) m.time = map(m.time);
    for (const r of p.news || []) {
      if (!affected.has(r.id)) continue;
      if (!clips(p,r).length) {
        r.excluded = true;
        p.markers = (p.markers || []).filter(m => m.story !== r.id);
      } else {
        capture(p,r);
        mark(p,r);
      }
    }
    if (!T.canPlace([],p.clips)) throw Error("Una clip indipendente blocca lo spostamento.");
    return T.validate(p);
  }
  const api = {
    cut,
    editBreak,
    compose,
    conversionClips,
    fromTimeline,
    rows,
    clips,
    span,
    capture,
    restore,
    fit,
    title,
    assign,
    schedule,
    retime,
    adapt,
    check,
    clock,
    chapters,
    mark,
  };
  if (typeof module !== "undefined") module.exports = api;
  else root.News = api;
})(globalThis, typeof module !== "undefined" ? require("./model") : Timeline);
