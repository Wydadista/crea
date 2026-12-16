/* Absolute time, exclusive tracks and ripple limited to one timeline insertion. */
(function (root) {
  const n = (v, min, max) => Number.isFinite(v) && v >= min && v <= max;
  const api = {
    lensGeometry(effect, W, H) {
      const x = Math.min(W - 1, Math.round(effect.x * W / 100));
      const y = Math.min(H - 1, Math.round(effect.y * H / 100));
      const width = Math.max(1, Math.min(W - x, Math.round(effect.width * W / 100)));
      const height = Math.max(1, Math.min(H - y, Math.round(effect.height * H / 100)));
      const zoom = Math.min(effect.lens.zoom, W / width, H / height);
      const outWidth = Math.round(width * zoom);
      const outHeight = Math.round(height * zoom);
      return {
        x, y, width, height, outWidth, outHeight,
        outX: Math.min(W - outWidth, Math.round(effect.lens.x * W / 100)),
        outY: Math.min(H - outHeight, Math.round(effect.lens.y * H / 100)),
      };
    },
    MAX_TRACKS: 128,
    MIN_TRACK_HEIGHT: 32,
    MAX_VOLUME: 2,
    volumeAt(c, sourceTime) {
      const points = c.volumePoints;
      if (!points?.length) return c.volume;
      if (sourceTime <= points[0].time) return points[0].value;
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1],
          b = points[i];
        if (sourceTime <= b.time)
          return (
            a.value +
            ((b.value - a.value) * (sourceTime - a.time)) / (b.time - a.time)
          );
      }
      return points.at(-1).value;
    },
    hasVolume(c) {
      return c.volumePoints?.length
        ? c.volumePoints.some((p) => p.value > 0)
        : c.volume > 0;
    },
    anchorMarker(marker, clip, at) {
      marker.clipAnchor = {
        clipId: clip.id,
        sourceInstanceId: api.sourceFamily(clip),
        mediaId: clip.mediaId,
        sourceTime: api.sourceTime(clip, at),
      };
      marker.time = at;
      return marker;
    },
    markerClip(p, marker) {
      const a = marker.clipAnchor;
      if (!a) return null;
      const candidates = p.clips.filter(
        (c) =>
          c.mediaId === a.mediaId &&
          api.sourceFamily(c) === a.sourceInstanceId &&
          a.sourceTime >= c.in - 1e-8 &&
          a.sourceTime < c.out - 1e-8,
      );
      return candidates.find((c) => c.id === a.clipId) || candidates[0] || null;
    },
    markerTime(p, marker) {
      if (!marker.clipAnchor) return marker.time;
      const c = api.markerClip(p, marker);
      return c
        ? c.start + (marker.clipAnchor.sourceTime - c.in) / (c.speed || 1)
        : null;
    },
    freeOverlayTrack(p, sourceTrack, start, duration) {
      const count = api.trackCount(p);
      for (let track = sourceTrack + 1; track < count; track++) {
        if (
          !p.clips.some(
            (c) =>
              c.track === track &&
              c.start < start + duration - 1e-8 &&
              c.start + api.duration(c) > start + 1e-8,
          )
        )
          return track;
      }
      if (count >= api.MAX_TRACKS) throw Error("Nessuna traccia disponibile");
      return count;
    },
    empty: () => ({
      version: 2,
      trackCount: 1,
      defaultTrackHeight: 100,
      trackHeights: [100],
      trackMuted: [false],
      media: [],
      clips: [],
    }),
    trackCount: (p) =>
      p.trackCount ??
      Math.max(
        1,
        ...p.clips.map((c) => c.track + 1),
        p.trackHeights?.length || 0,
        p.trackMuted?.length || 0,
      ),
    insertTrack(p, index) {
      const count = api.trackCount(p);
      if (
        count >= api.MAX_TRACKS ||
        !Number.isInteger(index) ||
        index < 0 ||
        index > count
      )
        throw Error("Impossibile inserire la traccia");
      p.trackHeights ||= Array(count).fill(100);
      p.trackMuted ||= Array(count).fill(false);
      p.trackHeights.splice(index, 0, p.defaultTrackHeight ?? 100);
      p.trackMuted.splice(index, 0, false);
      for (const c of p.clips) {
        if (c.track >= index) c.track++;
        if (c.speedHomeTrack !== undefined && c.speedHomeTrack >= index)
          c.speedHomeTrack++;
      }
      p.trackCount = count + 1;
      return index;
    },
    removeTrack(p, index) {
      const count = api.trackCount(p);
      if (!Number.isInteger(index) || index < 0 || index >= count)
        throw Error("Traccia non valida");
      p.clips = p.clips.filter((c) => c.track !== index);
      for (const c of p.clips) {
        if (c.track > index) c.track--;
        if (c.speedHomeTrack === index) delete c.speedHomeTrack;
        else if (c.speedHomeTrack > index) c.speedHomeTrack--;
      }
      p.trackHeights ||= Array(count).fill(100);
      p.trackMuted ||= Array(count).fill(false);
      p.trackHeights.splice(index, 1);
      p.trackMuted.splice(index, 1);
      p.trackCount = Math.max(1, count - 1);
      if (count === 1) {
        p.trackHeights = [p.defaultTrackHeight ?? 100];
        p.trackMuted = [false];
      }
    },
    addTrack(p) {
      if (api.trackCount(p) >= api.MAX_TRACKS)
        throw Error("Limite di 128 tracce raggiunto");
      p.trackCount = api.trackCount(p) + 1;
      p.trackHeights ||= Array(p.trackCount - 1).fill(100);
      p.trackMuted ||= Array(p.trackCount - 1).fill(false);
      p.trackHeights.push(p.defaultTrackHeight ?? 100);
      p.trackMuted.push(false);
      return p.trackCount - 1;
    },
    overlaps(clips) {
      const tracks = new Map();
      for (const c of clips) {
        if (!tracks.has(c.track)) tracks.set(c.track, []);
        tracks.get(c.track).push(c);
      }
      for (const row of tracks.values()) {
        row.sort((a, b) => a.start - b.start);
        for (let i = 1; i < row.length; i++)
          if (row[i].start < row[i - 1].start + api.duration(row[i - 1]) - 1e-8)
            return true;
      }
      return false;
    },
    canPlace(clips, candidates) {
      const ids = new Set(candidates.map((c) => c.id));
      return (
        candidates.every(
          (c) =>
            c.start >= 0 &&
            Number.isInteger(c.track) &&
            c.track >= 0 &&
            c.track < api.MAX_TRACKS,
        ) &&
        !api.overlaps([...clips.filter((c) => !ids.has(c.id)), ...candidates])
      );
    },
    deleteFamilySegments(input, ids, closeGaps = false) {
      const p = JSON.parse(JSON.stringify(input)),
        selected = new Set(ids);
      const removed = p.clips.filter((c) => selected.has(c.id));
      p.clips = p.clips.filter((c) => !selected.has(c.id));
      if (closeGaps) {
        // Identity belongs to an insertion, never to a file. Legacy fragments with
        // no identity are independent; guessing by mediaId would move other inserts.
        for (const c of p.clips) {
          const holes = removed.filter(
            (r) =>
              r.sourceInstanceId &&
              r.sourceInstanceId === c.sourceInstanceId &&
              r.track === c.track &&
              r.start < c.start,
          );
          const shift = holes.reduce(
            (sum, r) =>
              sum + Math.max(0, Math.min(api.duration(r), c.start - r.start)),
            0,
          );
          c.start = Math.max(0, c.start - shift);
        }
        if (api.overlaps(p.clips))
          throw Error(
            "Chiusura spazio bloccata da un’altra clip: nessuna clip è stata spostata",
          );
      }
      return api.validate(p);
    },
    muteRange(input, ids, start, end, makeId) {
      if (!n(start, 0, 604800) || !n(end, start + 0.001, 604800))
        throw Error("Intervallo non valido");
      const p = JSON.parse(JSON.stringify(input));
      const chosen = new Set(ids);
      for (const at of [start, end]) {
        const added = [];
        api.split(p.clips, [...chosen], at, () => {
          const id = makeId();
          added.push(id);
          return id;
        });
        added.forEach((id) => chosen.add(id));
      }
      for (const c of p.clips)
        if (
          chosen.has(c.id) &&
          c.start >= start - 1e-8 &&
          c.start + api.duration(c) <= end + 1e-8
        )
          c.muted = true;
      return api.validate(p);
    },
    allClips(p) {
      return p.clips.flatMap((c) => [c, ...(c.attachments || [])]);
    },
    attachmentClip(parent, a) {
      const lo = Math.max(parent.in, a.sourceIn),
        hi = Math.min(parent.out, a.sourceOut);
      return {
        ...a,
        track: parent.track,
        parentId: parent.id,
        start: parent.start + (lo - parent.in) / (parent.speed || 1),
        in: (lo - a.sourceIn) / (parent.speed || 1),
        out: (hi - a.sourceIn) / (parent.speed || 1),
        speed: 1,
      };
    },
    expanded(p) {
      if (!p.clips.some((c) => c.attachments?.length)) return p;
      const out = { ...p, clips: [], trackMuted: [], trackHeights: [] };
      let layer = 0;
      for (const track of [...new Set(p.clips.map((c) => c.track))].sort(
        (a, b) => a - b,
      )) {
        const row = p.clips.filter((c) => c.track === track);
        const count = Math.max(
          0,
          ...row.map((c) => c.attachments?.length || 0),
        );
        for (const c of row) {
          out.clips.push({ ...c, attachments: undefined, track: layer });
          for (const [i, a] of (c.attachments || []).entries()) {
            const child = api.attachmentClip(c, a);
            if (child.out > child.in + 1e-8)
              out.clips.push({ ...child, track: layer + i + 1 });
          }
        }
        for (let i = 0; i <= count; i++) {
          out.trackMuted.push(!!p.trackMuted?.[track]);
          out.trackHeights.push(100);
        }
        layer += count + 1;
      }
      out.trackCount = Math.max(1, layer);
      if (out.trackCount > api.MAX_TRACKS)
        throw Error("Troppi livelli di composizione per esportare");
      // One application remains continuous across internal joined cuts.
      const merged = [];
      for (const c of out.clips.sort((a, b) => a.start - b.start)) {
        const previous =
          c.applicationId &&
          merged.find(
            (x) =>
              x.applicationId === c.applicationId &&
              x.track === c.track &&
              Math.abs(x.start + api.duration(x) - c.start) < 1e-7 &&
              Math.abs(x.out - c.in) < 1e-7,
          );
        if (previous) previous.out = c.out;
        else merged.push(c);
      }
      out.clips = merged;
      return out;
    },
    sequence(clips, clip) {
      const members = clip.groupId
        ? api
            .contiguousRuns(
              clips.filter(
                (c) => c.groupId === clip.groupId && c.track === clip.track,
              ),
            )
            .find((run) => run.some((c) => c.id === clip.id)) || [clip]
        : [clip];
      return {
        members,
        start: Math.min(...members.map((c) => c.start)),
        end: Math.max(...members.map((c) => c.start + api.duration(c))),
        track: clip.track,
      };
    },
    photoScrollPhase(c, source, fps = 30) {
      const a = c.photoScroll || { from: 0, to: 1 };
      const span = Math.max(1e-8, c.out - c.in - (c.speed || 1) / fps);
      const progress = Math.max(0, Math.min(1, (source - c.in) / span));
      return a.from + (a.to - a.from) * progress;
    },
    photoScrollExpression(c, source, fps) {
      const a = c.photoScroll;
      const span = Math.max(1e-8, c.out - c.in - (c.speed || 1) / fps);
      return `${a.from}+(${a.to - a.from})*max(0,min(1,((${source})-${c.in})/${span}))`;
    },
    photoScrollRect(c, source, sw, sh, width, height, fps = 30) {
      const k = Math.max(width / sw, height / sh);
      const w = Math.min(sw, width / k),
        h = Math.min(sh, height / k);
      return {
        x: (sw - w) / 2,
        y: (sh - h) * api.photoScrollPhase(c, source, fps),
        width: w,
        height: h,
      };
    },
    enablePhotoScroll(p, ids) {
      const wanted = new Set(ids);
      const clips = p.clips
        .filter(
          (c) =>
            wanted.has(c.id) &&
            p.media.find((m) => m.id === c.mediaId)?.kind === "image",
        )
        .sort((a, b) => a.track - b.track || a.start - b.start);
      const runs = [];
      for (const c of clips) {
        const run = runs.at(-1),
          previous = run?.at(-1);
        if (
          previous &&
          previous.track === c.track &&
          previous.mediaId === c.mediaId &&
          Math.abs(previous.start + api.duration(previous) - c.start) < 1e-7
        )
          run.push(c);
        else runs.push([c]);
      }
      for (const run of runs) {
        const start = run[0].start,
          end = run.at(-1).start + api.duration(run.at(-1));
        for (const c of run) {
          c.photoScroll = {
            from: (c.start - start) / (end - start),
            to: (c.start + api.duration(c) - start) / (end - start),
          };
          c.layout = { x: 0, y: 0, width: 100, height: 100 };
          delete c.zoom;
        }
        for (const c of run)
          for (const saved of c.joinedSegments || []) {
            if (p.media.find((m) => m.id === saved.mediaId)?.kind !== "image")
              continue;
            const visible = clips.find((v) => v.id === saved.id);
            saved.photoScroll = visible
              ? { ...visible.photoScroll }
              : { from: 0, to: 1 };
            saved.layout = { x: 0, y: 0, width: 100, height: 100 };
            delete saved.zoom;
          }
      }
      return clips;
    },
    disablePhotoScroll(clips) {
      for (const c of clips) {
        delete c.photoScroll;
        for (const saved of c.joinedSegments || []) delete saved.photoScroll;
      }
    },
    zoomEnvelope(frames, start, end, entry = 2, exit = 2) {
      if (
        !Number.isFinite(start) ||
        !Number.isFinite(end) ||
        end <= start ||
        !n(entry, 0.01, 604800) ||
        !n(exit, 0.01, 604800)
      )
        throw Error("Durate dello zoom non valide");
      const span = end - start,
        sum = entry + exit,
        ratio = Math.min(1, span / sum);
      const enterEnd = start + entry * ratio;
      const exitStart = sum >= span ? enterEnd : end - exit;
      const first = frames[0],
        detail = frames[1],
        last = frames.at(-1);
      return [
        { ...first, time: start },
        { ...detail, time: enterEnd },
        { ...detail, time: exitStart },
        { ...last, time: end },
      ];
    },
    sequenceZoom(clips, clip, frames, id, timing) {
      const scope = api.sequence(clips, clip);
      for (const c of scope.members)
        c.zoom = {
          from: frames[0].scale,
          to: frames[1].scale,
          x: frames[1].x,
          y: frames[1].y,
          applicationId: id,
          ...(timing
            ? { entryDuration: timing.entry, exitDuration: timing.exit }
            : {}),
          keys: frames.map((k) => ({
            ...k,
            time: c.in + (scope.start + k.time - c.start) * (c.speed || 1),
          })),
        };
      return scope;
    },
    zoomAt(c, source) {
      const z = c.zoom || { from: 1, to: 1, x: 0.5, y: 0.5 };
      if (z.keys?.length) {
        const keys = z.keys;
        if (source <= keys[0].time) return { ...keys[0] };
        for (let i = 1; i < keys.length; i++)
          if (source <= keys[i].time) {
            const a = keys[i - 1],
              b = keys[i];
            let u = Math.max(
              0,
              Math.min(1, (source - a.time) / (b.time - a.time || 1)),
            );
            u = u * u * (3 - 2 * u);
            return {
              scale: a.scale + (b.scale - a.scale) * u,
              x: a.x + (b.x - a.x) * u,
              y: a.y + (b.y - a.y) * u,
            };
          }
        return { ...keys.at(-1) };
      }
      const u = Math.max(0, Math.min(1, (source - c.in) / (c.out - c.in)));
      return { scale: z.from + (z.to - z.from) * u, x: z.x, y: z.y };
    },
    zoomExpression(c, field, source) {
      const z = c.zoom;
      if (!z?.keys?.length)
        return field === "scale"
          ? `${z?.from || 1}+(${(z?.to || 1) - (z?.from || 1)})*max(0,min(1,((${source})-${c.in})/${c.out - c.in}))`
          : String(z?.[field] ?? 0.5);
      let expr = String(z.keys.at(-1)[field]);
      for (let i = z.keys.length - 1; i > 0; i--) {
        const a = z.keys[i - 1],
          b = z.keys[i],
          u = `max(0,min(1,((${source})-${a.time})/${b.time - a.time || 1}))`;
        expr = `if(lt((${source}),${b.time}),${a[field]}+(${b[field] - a[field]})*(${u})*(${u})*(3-2*(${u})),${expr})`;
      }
      return expr;
    },
    insertionPoint(p, track, time, tolerance) {
      const row = p.clips.filter((c) => c.track === track);
      const edges = [
        ...new Set(row.flatMap((c) => [c.start, c.start + api.duration(c)])),
      ];
      return (
        edges
          .filter((at) => Math.abs(at - time) <= tolerance)
          .sort((a, b) => Math.abs(a - time) - Math.abs(b - time))[0] ?? null
      );
    },
    insertMedia(input, clip, at) {
      return api.insertMediaSequence(input, [{ ...clip, start: at }], at);
    },
    insertMediaSequence(input, clips, at) {
      const p = JSON.parse(JSON.stringify(input));
      const duration = clips.reduce((total, c) => total + api.duration(c), 0);
      const row = p.clips.filter((c) => c.track === clips[0].track);
      if (
        row.some(
          (c) => c.start < at - 1e-8 && c.start + api.duration(c) > at + 1e-8,
        )
      )
        throw Error("Inserisci fra due clip");
      const shifting = new Set(
        row.filter((c) => c.start >= at - 1e-8).map((c) => c.id),
      );
      for (const id of api.linkedIds(p.clips, [...shifting])) shifting.add(id);
      for (const c of p.clips) if (shifting.has(c.id)) c.start += duration;
      p.clips.push(...clips.map((c) => ({ ...c })));
      return api.validate(p);
    },
    moveInsert(input, ids, at, track) {
      const p = JSON.parse(JSON.stringify(input));
      const chosen = new Set(api.linkedIds(p.clips, ids));
      const moving = p.clips.filter((c) => chosen.has(c.id));
      if (!moving.length) throw Error("Nessun elemento da inserire");
      const start = Math.min(...moving.map((c) => c.start));
      const end = Math.max(...moving.map((c) => c.start + api.duration(c)));
      const sourceTrack = Math.min(...moving.map((c) => c.track));
      const rest = p.clips.filter((c) => !chosen.has(c.id));
      if (
        rest.some(
          (c) =>
            c.track === track &&
            c.start < at - 1e-8 &&
            c.start + api.duration(c) > at + 1e-8,
        )
      )
        throw Error("Inserisci fra due elementi");
      const shift = new Set(
        api.linkedIds(
          rest,
          rest
            .filter((c) => c.track === track && c.start >= at - 1e-8)
            .map((c) => c.id),
        ),
      );
      for (const c of rest) if (shift.has(c.id)) c.start += end - start;
      for (const c of moving) {
        c.start = at + c.start - start;
        c.track += track - sourceTrack;
        delete c.speedHomeTrack;
      }
      p.clips = [...rest, ...moving];
      return api.validate(p);
    },
    sourceFamily(c) {
      return c.sourceInstanceId || c.id;
    },
    colorSource(c) {
      return c.colorSourceId || api.sourceFamily(c);
    },
    clipColor(c) {
      let hash = 2166136261;
      for (const char of api.colorSource(c))
        hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
      hash ^= hash >>> 16;
      hash = Math.imul(hash, 0x85ebca6b);
      hash ^= hash >>> 13;
      return `hsl(${(hash >>> 0) % 360} 23% 22%)`;
    },
    closeTrimGap(p, previous, trimmed) {
      const start = Math.min(...previous.map((c) => c.start));
      const end = Math.max(...previous.map((c) => c.start + api.duration(c)));
      const head = Math.max(
        0,
        Math.min(...trimmed.map((c) => c.start)) - start,
      );
      const tail = Math.max(
        0,
        end - Math.max(...trimmed.map((c) => c.start + api.duration(c))),
      );
      if (head < 1e-8 && tail < 1e-8) return;
      const ids = new Set(trimmed.map((c) => c.id));
      const track = previous[0].track;
      // Close only the gap created by this trim. Existing spaces and unrelated
      // insertions must never become an implicit left-hand anchor.
      const shift = head;
      for (const c of trimmed) c.start -= shift;
      const families = new Set(
        previous.map((c) => c.sourceInstanceId).filter(Boolean),
      );
      const following = p.clips.filter(
        (c) =>
          !ids.has(c.id) &&
          c.track === track &&
          families.has(c.sourceInstanceId) &&
          c.start >= end - 1e-8,
      );
      const positions = following.map((c) => c.start);
      for (const c of following) c.start -= shift + tail;
      // Another source can block the downstream ripple. Keep the actual trim and
      // its left attachment rather than undoing the user's source cut on release.
      if (api.overlaps(p.clips))
        following.forEach((c, i) => {
          c.start = positions[i];
        });
    },
    // Compute against the original clips, never against the previous pointer move.
    photoEdge(p, c, side, delta, scale, manual = false, finish = false) {
      const end = (x) => x.start + api.duration(x);
      const kinds = new Map(p.media.map((m) => [m.id, m.kind]));
      const photo = (x) =>
        kinds.get(x.mediaId) === "image" &&
        !x.groupId &&
        !x.broadcast &&
        !x.newsOverlay &&
        !x.stingerId;
      if (!photo(c)) return null;
      const right = side === "right";
      const edge = right ? end(c) : c.start;
      const other = p.clips.find(
        (x) =>
          x.id !== c.id &&
          x.track === c.track &&
          Math.abs((right ? x.start : end(x)) - edge) < 1e-7,
      );
      const pair =
        !manual &&
        other &&
        photo(other) &&
        other.story === c.story &&
        !other.linkId &&
        !c.linkId &&
        !other.freeNews &&
        !c.freeNews
          ? other
          : null;
      const left = right ? c : pair,
        next = right ? pair : c;
      const min = left ? left.start + 0.02 : 0;
      const max = next ? end(next) - 0.02 : Infinity;
      if (min > max) return null;
      const raw = edge + delta;
      const fits = (t) => t >= min && t <= max;
      let target = null;
      if (!manual && (delta || finish)) {
        const candidates = p.clips.filter(
          (a) =>
            a.track !== c.track &&
            kinds.get(a.mediaId) === "audio" &&
            !a.broadcast &&
            !a.stingerId &&
            (!c.story || a.story === c.story),
        );
        if (finish) {
          const active = candidates.filter(
            (a) => a.start <= c.start + 1e-7 && end(a) > c.start + 0.02,
          );
          active.sort(
            (a, b) =>
              Number(!!b.voiceNews) - Number(!!a.voiceNews) ||
              b.start - a.start ||
              end(a) - end(b),
          );
          if (!active.length)
            throw Error("Nessun audio in corrispondenza dell’inizio della foto.");
          target = end(active[0]);
          if (!fits(target))
            throw Error(
              "La fine dell’audio supera la foto successiva. Usa il comando sull’ultima foto.",
            );
        } else {
          const times = candidates
            .map((a) => (right ? end(a) : a.start))
            .filter((t) => fits(t) && Math.abs(t - raw) * scale <= 12);
          times.sort((a, b) => Math.abs(a - raw) - Math.abs(b - raw));
          target = times[0] ?? null;
        }
      }
      const t = target ?? Math.max(min, Math.min(max, raw));
      const changes = [];
      if (left)
        changes.push({
          ...left,
          out: left.in + (t - left.start) * (left.speed || 1),
        });
      if (next)
        changes.push({
          ...next,
          start: t,
          in: next.in + (t - next.start) * (next.speed || 1),
        });
      if (!api.canPlace(p.clips, changes)) {
        if (finish) throw Error("C’è un’altra clip prima della fine dell’audio.");
        return null;
      }
      return { changes, target };
    },
    trimFamilySegment(input, id, trimmed, closeGaps = false) {
      const p = JSON.parse(JSON.stringify(input)),
        old = input.clips.find((c) => c.id === id),
        c = p.clips.find((c) => c.id === id);
      if (!old || !c) throw Error("Clip non disponibile");
      Object.assign(c, {
        in: trimmed.in,
        out: trimmed.out,
        start: trimmed.start,
      });
      if (closeGaps) api.closeTrimGap(p, [old], [c]);
      if (!api.canPlace(input.clips, p.clips))
        throw Error(
          "Chiusura spazio bloccata da un’altra clip: nessuna modifica applicata",
        );
      return api.validate(p);
    },
    trimStartAt(p, ids, at, closeGaps = false) {
      const crossed = api.splitTargets(p.clips, ids, at);
      if (crossed.length !== 1)
        throw Error("Posiziona la testina dentro una sola clip da accorciare.");
      const clip = p.clips.find((c) => c.id === crossed[0]);
      if (clip.start + api.duration(clip) - at < 0.02 - 1e-8)
        throw Error("Lascia almeno 0,02 secondi di clip dopo la testina.");
      const members = api.trimMembers(p, clip);
      const first = members.reduce((a, b) => a.start < b.start ? a : b);
      const project = clip.groupId
        ? api.trimJoined(p, first.id, "left", at - first.start, closeGaps)
        : api.trimFamilySegment(p, clip.id, {
            start: at,
            in: api.sourceTime(clip, at),
            out: clip.out,
          }, closeGaps);
      return { project, clip };
    },
    trimMembers(p, clip) {
      return p.clips.filter((c) => c.id === clip.id ||
        (clip.groupId && c.groupId === clip.groupId && c.track === clip.track));
    },
    trimReviewTime(p, clip, side, seconds, fallback = null) {
      const members = api.trimMembers(p, clip);
      if (!members.length) return fallback;
      const start = Math.min(...members.map((c) => c.start));
      const join = side === "left" ? start
        : Math.max(...members.map((c) => c.start + api.duration(c)));
      const preceding = side === "right" ? members.find((c) =>
        Math.abs(c.start + api.duration(c) - join) < 1e-8)
        : p.clips.find((c) =>
          c.track === clip.track && Math.abs(c.start + api.duration(c) - join) < 1e-8);
      const hasFollowing = side === "left" ||
        p.clips.some((c) => c.track === clip.track && Math.abs(c.start - join) < 1e-8);
      if (seconds > 0 && preceding && hasFollowing)
        return Math.max(preceding.start, join - seconds / (preceding.speed || 1));
      return fallback === null ? null : join;
    },
    makeStinger(p, ids, name) {
      if (typeof name !== "string" || !name.trim() || name.length > 120)
        throw Error("Scrivi un nome per lo stacchetto");
      const content = api.copySelection(p, api.linkedIds(p.clips, ids));
      const origin = Math.min(...content.clips.map((c) => c.start));
      const media = new Map(content.media.map((m) => [m.id, m]));
      const visual = content.clips.filter((c) =>
        ["video", "image"].includes(media.get(c.mediaId)?.kind),
      );
      if (!visual.length)
        throw Error("Lo stacchetto deve contenere un video o un’immagine");
      const duration =
        Math.max(...visual.map((c) => c.start + api.duration(c))) - origin;
      for (const c of content.clips) {
        c.muted = !!c.muted || !!p.trackMuted?.[c.track];
        c.start -= origin;
        for (const saved of c.joinedSegments || []) saved.start -= origin;
      }
      return {
        version: 1,
        name: name.trim(),
        duration,
        content,
        canvasSize: { ...p.canvasSize },
      };
    },
    stingerPosition(p, at, track, ids = []) {
      const clips = p.clips.filter((c) => c.track === track && !c.parentId);
      if (!p.clips.length) return 0;
      const end = (c) => c.start + api.duration(c);
      const selected = clips.filter((c) => ids.includes(c.id));
      // At a boundary prefer the clip ending there, rather than the next news item.
      const target =
        selected.sort((a, b) => end(b) - end(a))[0] ||
        clips.find((c) => Math.abs(end(c) - at) < 1e-7) ||
        clips.find((c) => c.start <= at && end(c) > at) ||
        clips.filter((c) => end(c) <= at).sort((a, b) => end(b) - end(a))[0];
      if (!target)
        throw Error("Seleziona la clip dopo cui inserire lo stacchetto");
      const members = target.groupId
        ? clips.filter((c) => c.groupId === target.groupId)
        : [target];
      return Math.max(...members.map(end));
    },
    insertStinger(input, preset, at, track, makeId, boundAudio = false) {
      if (
        !preset?.content?.clips?.length ||
        !n(at, 0, 604800) ||
        !n(preset.duration, 0.001, 604800)
      )
        throw Error("Stacchetto non valido");
      if (
        !Number.isInteger(track) ||
        track < 0 ||
        track >= api.trackCount(input)
      )
        throw Error("Traccia non valida");
      const p = JSON.parse(JSON.stringify(input)),
        content = JSON.parse(JSON.stringify(preset.content));
      if (boundAudio) {
        if (p.clips.some(c => c.voiceNews && c.start < at - 1e-7 &&
            c.start + api.duration(c) > at + 1e-7))
          throw Error("Inserisci lo stacchetto alla fine della voce");
        content.clips = content.clips.filter(c => {
          if (c.start >= preset.duration - 0.001) return false;
          if (c.start + api.duration(c) > preset.duration) {
            c.breakSourceOut = c.out;
            c.out = c.in + (preset.duration - c.start) * (c.speed || 1);
          }
          return true;
        });
      }
      const media = new Map(content.media.map((m) => [m.id, m]));
      const visualTracks = [
        ...new Set(
          content.clips
            .filter((c) => media.get(c.mediaId)?.kind !== "audio")
            .map((c) => c.track),
        ),
      ].sort((a, b) => a - b);
      const audioTracks = [
        ...new Set(
          content.clips
            .filter((c) => media.get(c.mediaId)?.kind === "audio")
            .map((c) => c.track),
        ),
      ].sort((a, b) => a - b);
      for (const c of p.clips) {
        if (
          c.track >= track &&
          c.track < track + visualTracks.length &&
          c.start < at - 1e-8 &&
          c.start + api.duration(c) > at + 1e-8
        )
          throw Error(
            "Posiziona la linea verde tra due clip per inserire lo stacchetto",
          );
        if (c.linkId) {
          const group = p.clips.filter((o) => o.linkId === c.linkId);
          if (
            group.some((o) => o.start < at - 1e-8) &&
            group.some((o) => o.start >= at - 1e-8)
          )
            throw Error(
              "Il punto di inserimento attraversa un gruppo: scegli un confine esterno",
            );
        }
      }
      for (const c of p.clips)
        if (c.start >= at - 1e-8) {
          c.start += preset.duration;
          for (const saved of c.joinedSegments || [])
            saved.start += preset.duration;
        }
      for (const m of p.markers || [])
        if (m.time >= at - 1e-8) m.time += preset.duration;
      while (api.trackCount(p) < track + visualTracks.length) api.addTrack(p);
      const audioDestinations = new Map();
      const existingMedia = new Map(p.media.map((m) => [m.id, m]));
      for (const sourceTrack of audioTracks) {
        const parts = content.clips.filter(
          (c) =>
            c.track === sourceTrack && media.get(c.mediaId)?.kind === "audio",
        );
        let destination = -1;
        for (
          let lane = track + visualTracks.length;
          lane < api.trackCount(p);
          lane++
        ) {
          if (
            p.trackMuted?.[lane] ||
            [...audioDestinations.values()].includes(lane)
          )
            continue;
          const row = p.clips.filter((c) => c.track === lane);
          if (row.some((c) => existingMedia.get(c.mediaId)?.kind !== "audio"))
            continue;
          if (
            row.some((c) =>
              parts.some(
                (part) =>
                  at + part.start < c.start + api.duration(c) - 1e-8 &&
                  at + part.start + api.duration(part) > c.start + 1e-8,
              ),
            )
          )
            continue;
          destination = lane;
          break;
        }
        if (destination === -1) destination = api.addTrack(p);
        audioDestinations.set(sourceTrack, destination);
      }
      for (const c of content.clips) {
        const destination =
          media.get(c.mediaId)?.kind === "audio"
            ? audioDestinations.get(c.track)
            : track + visualTracks.indexOf(c.track);
        c.track = destination - track;
        for (const saved of c.joinedSegments || []) saved.track = c.track;
      }
      // Repeated uses of a saved preset share its already imported media; the
      // timeline copies still get independent clip and group identities.
      const reuse = new Map();
      for (const m of content.media) {
        const existing = p.media.find(
          (other) => other.path === m.path && other.kind === m.kind,
        );
        if (existing) {
          reuse.set(m.id, existing.id);
          m.id = existing.id;
        }
      }
      for (const c of content.clips) {
        c.mediaId = reuse.get(c.mediaId) || c.mediaId;
        for (const a of c.attachments || [])
          a.mediaId = reuse.get(a.mediaId) || a.mediaId;
        for (const saved of c.joinedSegments || [])
          saved.mediaId = reuse.get(saved.mediaId) || saved.mediaId;
      }
      const result = api.pasteSelection(p, content, at, track, makeId);
      const link = makeId();
      for (const c of result.project.clips.filter((c) =>
        result.ids.includes(c.id),
      )) {
        c.linkId = link;
        c.stingerId = link;
        c.stingerName = preset.name;
        for (const saved of c.joinedSegments || []) saved.track = c.track;
      }
      return {
        ...result,
        project: api.validate(result.project),
        duration: preset.duration,
      };
    },
    copySelection(p, ids) {
      const clips = p.clips.filter((c) => ids.includes(c.id));
      if (!clips.length) throw Error("Seleziona gli elementi da copiare");
      const used = new Set(
        clips.flatMap((c) => [
          c.mediaId,
          ...(c.attachments || []).map((a) => a.mediaId),
        ]),
      );
      return JSON.parse(
        JSON.stringify({
          clips: clips.map((c) => ({
            ...c,
            colorSourceId: api.colorSource(c),
          })),
          media: p.media.filter((m) => used.has(m.id)),
        }),
      );
    },
    pasteSelection(input, clipboard, start, track, makeId) {
      if (!clipboard?.clips?.length) throw Error("Nessun elemento copiato");
      if (
        !n(start, 0, 604800) ||
        !Number.isInteger(track) ||
        track < 0 ||
        track >= api.trackCount(input)
      )
        throw Error("Posizione o traccia di destinazione non valida");
      if (input.clips.length + clipboard.clips.length > 1000)
        throw Error("Limite di 1000 elementi raggiunto");
      const p = JSON.parse(JSON.stringify(input)),
        content = JSON.parse(JSON.stringify(clipboard)),
        timeOrigin = Math.min(...content.clips.map((c) => c.start)),
        trackOrigin = Math.min(...content.clips.map((c) => c.track)),
        mapping = () => new Map(),
        ids = mapping(),
        families = mapping(),
        groups = mapping(),
        links = mapping(),
        media = mapping(),
        remap = (map, key) => {
          if (!map.has(key)) map.set(key, makeId());
          return map.get(key);
        };
      for (const m of content.media) {
        const existing = p.media.find(
          (other) =>
            other.id === m.id && other.path === m.path && other.kind === m.kind,
        );
        const id = existing?.id || makeId();
        media.set(m.id, id);
        if (!existing) p.media.push({ ...m, id });
      }
      for (const c of content.clips) remap(ids, c.id);
      const added = content.clips.map((c) => {
        const next = {
          ...c,
          id: ids.get(c.id),
          colorSourceId: api.colorSource(c),
          mediaId: media.get(c.mediaId),
          sourceInstanceId: remap(families, api.sourceFamily(c)),
          start: start + c.start - timeOrigin,
          track: track + c.track - trackOrigin,
        };
        if (c.attachments)
          next.attachments = c.attachments.map((a) => ({
            ...a,
            id: makeId(),
            parentId: next.id,
            mediaId: media.get(a.mediaId) || a.mediaId,
            ...(a.applicationId
              ? {
                  applicationId: remap(
                    groups,
                    "application:" + a.applicationId,
                  ),
                }
              : {}),
          }));
        if (c.groupId) next.groupId = remap(groups, c.groupId);
        if (c.linkId) next.linkId = remap(links, c.linkId);
        if (c.stingerId) {
          next.stingerId = next.linkId || remap(links, c.stingerId);
          delete next.breakOwner;
          delete next.broadcast;
        }
        if (c.joinedSegments)
          next.joinedSegments = c.joinedSegments.map((segment) => ({
            ...segment,
            colorSourceId: api.colorSource(segment),
            id: remap(ids, segment.id),
            mediaId: media.get(segment.mediaId),
            sourceInstanceId: remap(families, api.sourceFamily(segment)),
            groupId: next.groupId,
            ...(segment.linkId ? { linkId: remap(links, segment.linkId) } : {}),
            start: start + segment.start - timeOrigin,
            track: track + segment.track - trackOrigin,
          }));
        if (c.detachedFrom && ids.has(c.detachedFrom))
          next.detachedFrom = ids.get(c.detachedFrom);
        else delete next.detachedFrom;
        delete next.speedHomeTrack;
        return next;
      });
      if (!api.canPlace(p.clips, added))
        throw Error(
          "Spazio insufficiente per incollare: nessun elemento è stato modificato",
        );
      const lastTrack = Math.max(...added.map((c) => c.track));
      while (api.trackCount(p) <= lastTrack) api.addTrack(p);
      p.clips.push(...added);
      return { project: api.validate(p), ids: added.map((c) => c.id) };
    },
    familyIds(p, ids) {
      const families = new Set(
        p.clips.filter((c) => ids.includes(c.id)).map(api.sourceFamily),
      );
      return p.clips
        .filter((c) => families.has(api.sourceFamily(c)))
        .map((c) => c.id);
    },
    retime(input, ids, speed, arrange) {
      const p = JSON.parse(JSON.stringify(input));
      api.validate(p);
      const chosen = p.clips.filter((c) => ids.includes(c.id));
      if (!chosen.length) return p;
      // An unselected clip always separates runs. Only selected neighbours can
      // move to accommodate one another; their existing gaps stay intact.
      const selectedIds = new Set(ids),
        runs = [];
      let run = null,
        lastTrack = -1;
      for (const c of [...p.clips].sort(
        (a, b) => a.track - b.track || a.start - b.start,
      )) {
        if (c.track !== lastTrack || !selectedIds.has(c.id)) run = null;
        lastTrack = c.track;
        if (!selectedIds.has(c.id)) continue;
        if (!run) {
          run = [];
          runs.push(run);
        }
        run.push(c);
      }
      for (const clips of runs) {
        let oldEnd, newEnd;
        for (const c of clips) {
          const oldSpeed = c.speed || 1,
            oldStart = c.start,
            oldDuration = api.duration(c);
          const target =
            speed === null ? (c.speedReference ?? 1) : api.parseSpeed(speed);
          if (speed !== null && target > oldSpeed && !c.workSpeedActive) {
            c.speedReference =
              c.speedReference === undefined && oldSpeed > 1 ? 1 : oldSpeed;
            c.workSpeedActive = true;
          }
          if (speed === null) c.workSpeedActive = false;
          c.start =
            oldEnd === undefined
              ? oldStart
              : newEnd + Math.max(0, oldStart - oldEnd);
          oldEnd = oldStart + oldDuration;
          c.speed = target;
          delete c.speedHomeTrack;
          newEnd = c.start + api.duration(c);
        }
      }
      if (arrange) arrange(p);
      if (api.overlaps(p.clips))
        throw Object.assign(
          Error("Spazio insufficiente sulla traccia per la durata richiesta."),
          { code: "RETIME_OCCUPIED" },
        );
      api.validate(p);
      return p;
    },
    audioDetachTargets(p, clipId) {
      const clip = p.clips.find((c) => c.id === clipId);
      if (!clip || p.media.find((m) => m.id === clip.mediaId)?.kind !== "video")
        return [];
      return p.clips
        .filter(
          (c) =>
            c.id === clipId ||
            (clip.groupId && c.groupId === clip.groupId && c.track === clip.track),
        )
        .filter((c) => {
          const m = p.media.find((m) => m.id === c.mediaId);
          return m?.kind === "video" && m.hasAudio && !c.audioDetached;
        })
        .sort((a, b) => a.start - b.start);
    },
    detachAudio(input, clipId, makeId) {
      const p = JSON.parse(JSON.stringify(input));
      api.validate(p);
      const videos = api.audioDetachTargets(p, clipId);
      if (!videos.length)
        throw Error("Questa clip non ha audio da separare o è già stata separata.");
      const sourceIds = new Set(videos.map((c) => c.mediaId));
      if (
        p.clips.length + videos.length > 1000 ||
        p.media.length + sourceIds.size > 1000
      )
        throw Error("Limite di elementi del progetto raggiunto");
      const mutedTrack = !!p.trackMuted?.[videos[0].track];
      const track = api.insertTrack(p, videos[0].track + 1);
      const groupId = videos.length > 1 ? makeId() : undefined;
      const sources = new Map();
      for (const source of sourceIds) {
        const media = p.media.find((m) => m.id === source);
        const id = makeId();
        sources.set(source, id);
        const audioMedia = {
          ...media,
          id,
          kind: "audio",
          name: "Audio · " + media.name,
        };
        delete audioMedia.width;
        delete audioMedia.height;
        delete audioMedia.fps;
        delete audioMedia.codec;
        p.media.push(audioMedia);
      }
      const audioIds = [];
      for (const video of videos) {
        const id = makeId();
        const audio = {
          ...JSON.parse(JSON.stringify(video)),
          id,
          mediaId: sources.get(video.mediaId),
          track,
          muted: !!video.muted || mutedTrack,
          sourceInstanceId: groupId ?? id,
          colorSourceId: api.colorSource(video),
          detachedFrom: video.id,
        };
        for (const key of [
          "groupId", "linkId", "joinedSegments", "layout", "zoom", "effect",
          "backgroundBlur", "photoScroll", "annotation", "aspectUnlocked",
          "speedHomeTrack", "audioDetached",
        ])
          delete audio[key];
        if (groupId) audio.groupId = groupId;
        video.muted = true;
        video.audioDetached = true;
        for (const saved of video.joinedSegments || []) {
          saved.muted = true;
          saved.audioDetached = true;
        }
        p.clips.push(audio);
        audioIds.push(id);
      }
      api.validate(p);
      return { project: p, audioId: audioIds[0], audioIds };
    },
    projectSize(p) {
      if (p.canvasSize) return { ...p.canvasSize };
      const m = p.media.find(
        (m) =>
          ["video", "image"].includes(m.kind) &&
          Number.isInteger(m.width) &&
          Number.isInteger(m.height) &&
          m.width >= 2 &&
          m.height >= 2,
      );
      return m
        ? { width: m.width, height: m.height }
        : { width: 1920, height: 1080 };
    },
    outputSize(p, height) {
      if (height === "original") return api.projectSize(p);
      const h = Number(height);
      if (![720, 1080, 1440, 2160].includes(h))
        throw Error("Risoluzione non valida");
      const size = api.projectSize(p);
      return {
        width: Math.round((h * size.width) / size.height / 2) * 2,
        height: h,
      };
    },
    sourceMinimum(kind) {
      return ["image", "annotation", "effect"].includes(kind) ? -604800 : 0;
    },
    transformLayout(layout, reference, next) {
      const initial = reference || { x: 0, y: 0, width: 100, height: 100 };
      const old = layout || { x: 0, y: 0, width: 100, height: 100 };
      const sx = next.width / initial.width,
        sy = next.height / initial.height;
      return {
        ...JSON.parse(JSON.stringify(old)),
        x: Math.max(-100, Math.min(100, next.x + (old.x - initial.x) * sx)),
        y: Math.max(-100, Math.min(100, next.y + (old.y - initial.y) * sy)),
        width: Math.max(1, Math.min(200, old.width * sx)),
        height: Math.max(1, Math.min(200, old.height * sy)),
      };
    },
    resizeBox(box, handle, dx, dy, locked = true) {
      let left = box.x,
        top = box.y,
        right = box.x + box.width,
        bottom = box.y + box.height;
      if (handle.includes("w")) left += dx;
      if (handle.includes("e")) right += dx;
      if (handle.includes("n")) top += dy;
      if (handle.includes("s")) bottom += dy;
      let width = Math.max(1, right - left),
        height = Math.max(1, bottom - top);
      if (locked) {
        const fx = width / box.width,
          fy = height / box.height;
        const factor =
          handle.length === 1
            ? handle === "e" || handle === "w"
              ? fx
              : fy
            : Math.abs(fx - 1) > Math.abs(fy - 1)
              ? fx
              : fy;
        width = box.width * factor;
        height = box.height * factor;
        if (handle.includes("w")) left = box.x + box.width - width;
        else if (!handle.includes("e")) left = box.x + (box.width - width) / 2;
        if (handle.includes("n")) top = box.y + box.height - height;
        else if (!handle.includes("s")) top = box.y + (box.height - height) / 2;
      }
      return { x: left, y: top, width, height };
    },
    parseSpeed(value) {
      const text = String(value).trim().replace(",", ".");
      if (!/^[0-9]+(?:\.[0-9]+)?$/.test(text))
        throw Error("Inserisci una velocità numerica, ad esempio 2,4");
      const speed = Number(text);
      if (speed === 0) return 1;
      if (!n(speed, 0.1, 16)) throw Error("Velocità consentita: 0,1–16×");
      return speed;
    },
    duration: (c) => (c.out - c.in) / (c.speed || 1),
    total: (clips) =>
      Math.max(0, ...clips.map((c) => c.start + api.duration(c))),
    sourceTime: (c, t) => c.in + (t - c.start) * (c.speed || 1),
    active: (clips, t) =>
      clips
        .filter((c) => t >= c.start && t < c.start + api.duration(c))
        .sort((a, b) => a.track - b.track),
    migrate(p) {
      if (p?.version !== 1) return p;
      let start = 0;
      return {
        version: 2,
        media: p.media,
        clips: [
          ...p.clips.map((c) => {
            const next = { ...c, start, track: 0, speed: 1 };
            start += c.out - c.in;
            return next;
          }),
          ...p.music.map((c) => ({ ...c, track: 1, speed: 1 })),
        ],
      };
    },
    split(clips, ids, time, makeId) {
      const selected = new Set(Array.isArray(ids) ? ids : [ids]);
      let count = 0;
      for (let i = clips.length - 1; i >= 0; i--) {
        const c = clips[i];
        if (!selected.has(c.id)) continue;
        const offset = time - c.start,
          d = api.duration(c);
        if (offset < 0.02 || offset > d - 0.02) continue;
        const cut = api.sourceTime(c, time),
          id = typeof makeId === "function" ? makeId() : makeId;
        c.colorSourceId ||= api.colorSource(c);
        c.sourceInstanceId ||= c.id;
        clips.splice(
          i,
          1,
          { ...JSON.parse(JSON.stringify(c)), out: cut },
          {
            ...JSON.parse(JSON.stringify(c)),
            id,
            in: cut,
            start: time,
            ...(c.attachments
              ? {
                  attachments: c.attachments
                    .filter((a) => a.sourceOut > cut + 1e-8)
                    .map((a) => ({
                      ...JSON.parse(JSON.stringify(a)),
                      id:
                        typeof makeId === "function"
                          ? makeId()
                          : `${id}-` + a.id,
                      parentId: id,
                    })),
                }
              : {}),
          },
        );
        if (c.photoScroll) {
          const phase =
            c.photoScroll.from +
            (c.photoScroll.to - c.photoScroll.from) * (offset / d);
          clips[i].photoScroll.to = phase;
          clips[i + 1].photoScroll.from = phase;
        }
        if (clips[i].attachments)
          clips[i].attachments = clips[i].attachments.filter(
            (a) => a.sourceIn < cut - 1e-8,
          );
        count++;
      }
      return count;
    },
    move(
      clips,
      ids,
      delta,
      td = 0,
      trackCount = Math.max(1, ...clips.map((c) => c.track + 1)),
    ) {
      const chosen = clips.filter((c) => ids.includes(c.id));
      if (!chosen.length) return;
      delta = Math.max(delta, -Math.min(...chosen.map((c) => c.start)));
      td = Math.max(
        -Math.min(...chosen.map((c) => c.track)),
        Math.min(trackCount - 1 - Math.max(...chosen.map((c) => c.track)), td),
      );
      const proposals = chosen.map((c) => ({
        ...c,
        start: c.start + delta,
        track: c.track + td,
      }));
      if (!api.canPlace(clips, proposals)) return false;
      for (const c of chosen) {
        c.start += delta;
        c.track += td;
      }
      return true;
    },
    snap(clips, origins, delta, trackDelta, threshold) {
      const ids = new Set(origins.map((o) => o.c.id));
      let correction = threshold + 1;
      for (const o of origins)
        for (const other of clips) {
          if (ids.has(other.id)) continue;
          for (const [edge, target] of [
            [o.start, other.start + api.duration(other)],
            [o.start + api.duration(o.c), other.start],
            ...(other.track !== o.track + trackDelta
              ? [
                  [o.start, other.start],
                  [
                    o.start + api.duration(o.c),
                    other.start + api.duration(other),
                  ],
                ]
              : []),
          ]) {
            const d = target - edge - delta;
            if (Math.abs(d) <= threshold && Math.abs(d) < Math.abs(correction))
              correction = d;
          }
        }
      return Math.max(
        -Math.min(...origins.map((o) => o.start)),
        delta + (Math.abs(correction) <= threshold ? correction : 0),
      );
    },
    contiguousRuns(clips) {
      const sorted = [...clips].sort(
          (a, b) => a.track - b.track || a.start - b.start,
        ),
        runs = [];
      for (const c of sorted) {
        const run = runs.at(-1),
          previous = run?.at(-1);
        if (
          previous &&
          previous.track === c.track &&
          Math.abs(c.start - previous.start - api.duration(previous)) <= 1e-8
        )
          run.push(c);
        else runs.push([c]);
      }
      return runs;
    },
    groupSelected(clips, ids, makeId, acrossTracks = false) {
      const chosen = clips.filter((c) => ids.includes(c.id));
      chosen.forEach((c) => {
        delete c.groupId;
        delete c.joinedSegments;
      });
      const runs =
        acrossTracks && new Set(chosen.map((c) => c.track)).size > 1
          ? [chosen]
          : [...new Set(chosen.map(api.sourceFamily))].flatMap((family) =>
              api.contiguousRuns(
                chosen.filter((c) => api.sourceFamily(c) === family),
              ),
            );
      for (const run of runs)
        if (run.length > 1) {
          const id = makeId();
          run.forEach((c) => (c.groupId = id));
        }
    },
    linkedIds(clips, ids) {
      const result = new Set(ids);
      let size;
      do {
        size = result.size;
        for (const key of ["groupId", "linkId"]) {
          const groups = new Set(
            clips
              .filter((c) => result.has(c.id))
              .map((c) => c[key])
              .filter(Boolean),
          );
          for (const c of clips) if (groups.has(c[key])) result.add(c.id);
        }
      } while (size !== result.size);
      return [...result];
    },
    linkSelected(clips, ids, makeId) {
      const chosen = api.linkedIds(clips, ids);
      if (chosen.length < 2) return;
      const id = makeId();
      for (const c of clips) if (chosen.includes(c.id)) c.linkId = id;
    },
    splitTargets(clips, ids, time) {
      const crossed = clips.filter(
        (c) => time - c.start > 1e-8 && c.start + api.duration(c) - time > 1e-8,
      );
      if (ids.length)
        return crossed.filter((c) => ids.includes(c.id)).map((c) => c.id);
      if (crossed.length > 1)
        throw Error(
          "Più elementi sotto il cursore: seleziona quello da tagliare",
        );
      return crossed.map((c) => c.id);
    },
    cutSelection(input, ids) {
      const clipboard = api.copySelection(input, ids);
      const project = JSON.parse(JSON.stringify(input));
      project.clips = project.clips.filter((c) => !ids.includes(c.id));
      return { project, clipboard };
    },
    trimJoined(input, id, side, delta, closeGaps = false) {
      const p = JSON.parse(JSON.stringify(input));
      const clip = p.clips.find((c) => c.id === id);
      if (!clip?.groupId) throw Error("Elemento non unito");
      const visible = p.clips
        .filter((c) => c.groupId === clip.groupId)
        .sort((a, b) => a.start - b.start);
      const archive = visible.find((c) => c.joinedSegments)?.joinedSegments;
      const members = archive
        ? JSON.parse(JSON.stringify(archive))
        : JSON.parse(JSON.stringify(visible));
      if (archive) {
        const anchor = visible[0],
          original = members.find((c) => c.id === anchor.id);
        const offset =
          anchor.start -
          original.start -
          (anchor.in - original.in) / (original.speed || 1);
        const trackDelta = anchor.track - original.track;
        for (const c of members) {
          c.start += offset;
          c.track += trackDelta;
        }
      }
      for (const c of members) {
        const current = visible.find((v) => v.id === c.id);
        if (current) {
          const {
            in: sourceIn,
            out: sourceOut,
            start: sourceStart,
            ...properties
          } = current;
          Object.assign(c, properties);
        }
        c.groupId = clip.groupId;
        if (clip.linkId) c.linkId = clip.linkId;
        else delete c.linkId;
      }
      const saved = JSON.parse(JSON.stringify(members));
      for (const c of saved) delete c.joinedSegments;
      const first = members[0],
        last = members.at(-1);
      if ((side === "left" ? visible[0] : visible.at(-1)).id !== id)
        throw Error(
          "Separa gli elementi uniti per modificare i confini interni",
        );
      const start = visible[0].start,
        end = visible.at(-1).start + api.duration(visible.at(-1));
      const edge =
        side === "left"
          ? Math.max(
              0,
              api.sourceMinimum(
                p.media.find((m) => m.id === first.mediaId).kind,
              ) < 0
                ? 0
                : first.start - first.in / (first.speed || 1),
              Math.min(end - 0.02, start + delta),
            )
          : Math.max(start + 0.02, end + delta);
      const left = side === "left" ? edge : start;
      const right = side === "right" ? edge : end;
      const result = [];
      for (const c of members) {
        const rate = c.speed || 1,
          oldEnd = c.start + api.duration(c);
        const media = p.media.find((m) => m.id === c.mediaId);
        const limit = ["image", "annotation", "effect"].includes(media.kind)
          ? 86400
          : media.duration;
        const from = c === first ? left : Math.max(left, c.start);
        const to = c === last ? right : Math.min(right, oldEnd);
        if (to - from < 0.001) continue;
        c.out = Math.min(limit, c.in + (to - c.start) * rate);
        c.in += (from - c.start) * rate;
        c.start = from;
        delete c.joinedSegments;
        result.push(c);
      }
      if (!result.length) throw Error("Durata non valida");
      result[0].joinedSegments = saved;
      p.clips = p.clips
        .filter((c) => c.groupId !== clip.groupId)
        .concat(result);
      if (closeGaps) api.closeTrimGap(p, visible, result);
      if (!api.canPlace([], p.clips)) throw Error("Intervallo occupato");
      return api.validate(p);
    },
    snapMove(clips, origins, delta, trackDelta, options = {}) {
      if (!options.enabled) return { delta, latch: null };
      const scale = options.scale || 40,
        ids = new Set(origins.map((o) => o.c.id)),
        candidates = [];
      for (const o of origins)
        for (const other of clips) {
          if (ids.has(other.id)) continue;
          const sameTrack = other.track === o.track + trackDelta;
          for (const edge of sameTrack
            ? ["start", "end"]
            : ["start", "end", "align-start", "align-end"]) {
            const otherEnd = other.start + api.duration(other),
              originalEnd = o.start + api.duration(o.c);
            const previous = Number.isFinite(options.previousDelta)
              ? options.previousDelta
              : 0;
            if (
              sameTrack &&
              trackDelta === 0 &&
              (edge === "start"
                ? o.start < otherEnd - 1e-8 &&
                  o.start + previous < otherEnd - 1e-8
                : originalEnd > other.start + 1e-8 &&
                  originalEnd + previous > other.start + 1e-8)
            )
              continue;
            const source = ["start", "align-start"].includes(edge)
              ? o.start
              : o.start + api.duration(o.c);
            const target = ["start", "align-end"].includes(edge)
              ? other.start + api.duration(other)
              : other.start;
            const desired = target - source,
              distance = Math.abs(delta - desired) * scale;
            const key = o.c.id + ":" + other.id + ":" + edge + ":" + trackDelta;
            const held = options.latch?.key === key && distance <= 28;
            const crossed =
              Number.isFinite(options.previousDelta) &&
              (options.previousDelta - desired) * (delta - desired) <= 0;
            if (!held && distance > 16 && !(crossed && distance <= 24))
              continue;
            const proposal = origins.map((x) => ({
              ...x.c,
              start: x.start + desired,
              track: x.track + trackDelta,
            }));
            if (!api.canPlace(clips, proposal)) continue;
            candidates.push({
              delta: desired,
              distance,
              held,
              latch: {
                key,
                at: target,
                edge,
                originId: o.c.id,
                otherId: other.id,
                trackDelta,
              },
            });
          }
        }
      candidates.sort(
        (a, b) => Number(b.held) - Number(a.held) || a.distance - b.distance,
      );
      const best = candidates[0];
      return best
        ? { delta: best.delta, latch: best.latch }
        : { delta, latch: null };
    },
    rulerLabels(scale, scrollLeft, width, measure) {
      const steps = [
        0.001, 0.002, 0.005, 0.01, 0.02, 0.025, 0.03, 0.05, 0.1, 0.2, 0.25, 0.3,
        0.5, 0.75, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 15, 20, 30, 40, 45, 60,
        90, 120, 180, 240, 300, 420, 600, 900, 1200, 1800, 2400, 3600, 7200,
        14400, 28800, 86400, 172800, 604800,
      ];
      const format = (time, step) => {
        const decimals = Math.min(3, (String(step).split(".")[1] || "").length);
        const rounded = Number(time.toFixed(decimals)),
          minutes = Math.floor(rounded / 60);
        const seconds = (rounded - minutes * 60)
          .toFixed(decimals)
          .padStart(decimals ? 3 + decimals : 2, "0");
        return (
          String(minutes).padStart(2, "0") + ":" + seconds.replace(".", ",")
        );
      };
      const start = scrollLeft / scale,
        end = (scrollLeft + width) / scale;
      const raw = width / scale / 7;
      let step = steps.reduce(
          (best, s) => (Math.abs(s - raw) < Math.abs(best - raw) ? s : best),
          steps[0],
        ),
        labels = [];
      for (let attempt = 0; attempt < steps.length; attempt++) {
        labels = [];
        let right = -Infinity,
          overlap = false;
        for (
          let i = Math.ceil((start - 1e-9) / step);
          i * step <= end + 1e-9;
          i++
        ) {
          const time = Number((i * step).toFixed(6)),
            text = format(time, step),
            left = time * scale - scrollLeft + 4,
            w = measure(text);
          if (left + w > width - 2) continue;
          if (left < right + 16) overlap = true;
          labels.push({ time, text });
          right = left + w;
        }
        if (!overlap && labels.length <= 8) break;
        const next = steps.find((s) => s > step);
        if (!next) break;
        step = next;
      }
      return { step, labels };
    },
    groups(clips) {
      const out = [],
        seen = new Set();
      const stingerLinks = new Set(
        clips.filter((c) => c.stingerId && c.linkId).map((c) => c.linkId),
      );
      for (const c of clips) {
        if (seen.has(c.id)) continue;
        const compact = !!c.linkId && !stingerLinks.has(c.linkId);
        const members = compact
          ? clips.filter((x) => x.linkId === c.linkId)
          : [c];
        members.forEach((x) => seen.add(x.id));
        out.push({
          key: compact ? c.linkId : c.id,
          groupId: c.groupId,
          compact,
          track: compact ? 0 : c.track,
          start: Math.min(...members.map((x) => x.start)),
          end: Math.max(...members.map((x) => x.start + api.duration(x))),
          members,
        });
      }
      return out;
    },
    validate(input) {
      const p = api.migrate(input);
      if (
        !p ||
        p.version !== 2 ||
        !Array.isArray(p.media) ||
        !Array.isArray(p.clips) ||
        p.media.length > 1000 ||
        p.clips.length > 1000
      )
        throw Error("Progetto non valido");
      if (p.news !== undefined) {
        if (
          !Array.isArray(p.news) ||
          p.news.length > 1000 ||
          new Set(p.news.map((r) => r?.id)).size !== p.news.length ||
          p.news.some(
            (r) =>
              !r ||
              typeof r.id !== "string" ||
              !r.id ||
              typeof r.title !== "string" ||
              !r.title.trim() ||
              r.title.length > 200 ||
              !Array.isArray(r.saved) ||
              !r.saved.length ||
              r.saved.length > 5000 ||
              r.saved.some(
                (c) =>
                  !c ||
                  c.story !== r.id ||
                  !n(c.start, 0, 604800) ||
                  !Number.isInteger(c.track) ||
                  !n(c.track, 0, api.MAX_TRACKS - 1) ||
                  !n(api.duration(c), 0.00001, 604800),
              ),
          )
        )
          throw Error("Raccolta notizie non valida");
      }
      if (p.show !== undefined) {
        if (!p.show || typeof p.show !== "object" || Array.isArray(p.show))
          throw Error("Configurazione regia non valida");
        for (const key of ["intro", "long", "normal", "extra", "outro"]) {
          const preset = p.show[key];
          if (
            preset &&
            (!Array.isArray(preset.clips) ||
              !preset.clips.length ||
              preset.clips.length > 5000 ||
              !n(preset.duration, 0.001, 604800) ||
              preset.clips.some(
                (c) =>
                  !c ||
                  !Number.isInteger(c.track) ||
                  !n(c.track, 0, api.MAX_TRACKS - 1),
              ))
          )
            throw Error("Stacchetto della scaletta non valido");
        }
      }
      if (p.markers !== undefined) {
        const ids = new Set();
        if (!Array.isArray(p.markers) || p.markers.length > 1000)
          throw Error("Segnalibri non validi");
        for (const m of p.markers) {
          if (
            !m ||
            typeof m.id !== "string" ||
            ids.has(m.id) ||
            !n(m.time, 0, 604800) ||
            typeof m.name !== "string" ||
            !m.name.trim() ||
            m.name.length > 200
          )
            throw Error("Segnalibro non valido");
          if (m.clipAnchor !== undefined) {
            const a = m.clipAnchor;
            if (
              !a ||
              typeof a.clipId !== "string" ||
              typeof a.mediaId !== "string" ||
              typeof a.sourceInstanceId !== "string" ||
              !n(a.sourceTime, -604800, 604800)
            )
              throw Error("Collegamento segnalibro non valido");
          }
          ids.add(m.id);
        }
      }
      // Legacy projects had implicit tracks and allowed overlaps. Keep every cut and
      // source time, allocating separate lanes only when those old tracks overlap.
      if (p.trackCount === undefined) {
        let count = api.trackCount(p);
        if (api.overlaps(p.clips)) {
          const oldHeights = p.trackHeights,
            oldMuted = p.trackMuted,
            heights = [],
            muted = [];
          let next = 0;
          const originalRows = Array.from({ length: count }, (_, track) =>
            p.clips.filter((c) => c.track === track),
          );
          for (let track = 0; track < count; track++) {
            const row = originalRows[track];
            const split = api.overlaps(row);
            const slots = split ? Math.max(1, row.length) : 1;
            row.forEach((c, i) => {
              c.track = next + (split ? i : 0);
            });
            for (let i = 0; i < slots; i++) {
              heights.push(oldHeights?.[track] || 100);
              muted.push(oldMuted?.[track] || false);
            }
            next += slots;
          }
          count = next;
          p.trackHeights = heights;
          p.trackMuted = muted;
        }
        p.trackCount = count;
      }
      if (
        !Number.isInteger(p.trackCount) ||
        p.trackCount < 1 ||
        p.trackCount > api.MAX_TRACKS
      )
        throw Error("Numero tracce non valido (1–128)");
      p.trackHeights ||= Array(p.trackCount).fill(100);
      p.trackMuted ||= Array(p.trackCount).fill(false);
      p.canvasSize ||= api.projectSize(p);
      if (
        ![p.canvasSize.width, p.canvasSize.height].every(
          (v) => Number.isInteger(v) && v >= 2 && v <= 8192,
        )
      )
        throw Error("Dimensioni progetto non valide");
      const media = new Map(),
        ids = new Set();
      for (const m of p.media) {
        if (
          !m ||
          typeof m.id !== "string" ||
          media.has(m.id) ||
          typeof m.name !== "string" ||
          !["video", "audio", "image", "annotation", "effect"].includes(
            m.kind,
          ) ||
          !n(m.duration, 0.001, 86400 * 7) ||
          (!["annotation", "effect"].includes(m.kind) &&
            typeof m.path !== "string")
        )
          throw Error("Media non valido");
        media.set(m.id, m);
      }
      for (const c of p.clips) {
        const m = media.get(c?.mediaId);
        if (
          !c ||
          typeof c.id !== "string" ||
          ids.has(c.id) ||
          !m ||
          !n(c.start, 0, 86400 * 7) ||
          !Number.isInteger(c.track) ||
          c.track < 0 ||
          c.track >= p.trackCount ||
          !n(c.in, api.sourceMinimum(m.kind), 86400 * 7) ||
          !n(
            c.out,
            c.in + 0.001,
            ["image", "annotation", "effect"].includes(m.kind)
              ? 86400
              : m.duration + 0.01,
          ) ||
          !n(c.volume, 0, api.MAX_VOLUME) ||
          !n(c.speed ?? 1, 0.1, 16) ||
          (c.groupId !== undefined && typeof c.groupId !== "string") ||
          (c.linkId !== undefined && typeof c.linkId !== "string") ||
          (c.colorSourceId !== undefined && typeof c.colorSourceId !== "string")
        )
          throw Error("Clip non valida");
        if (c.volumePoints !== undefined) {
          if (
            !Array.isArray(c.volumePoints) ||
            c.volumePoints.length > 1000 ||
            c.volumePoints.some(
              (point, i, list) =>
                !point ||
                !n(point.time, -604800, 604800) ||
                !n(point.value, 0, api.MAX_VOLUME) ||
                (i > 0 && point.time <= list[i - 1].time),
            )
          )
            throw Error("Punti volume non validi");
        }
        if (c.stingerId !== undefined && typeof c.stingerId !== "string")
          throw Error("Stacchetto non valido");
        if (
          c.sourceInstanceId !== undefined &&
          typeof c.sourceInstanceId !== "string"
        )
          throw Error("Sorgente clip non valida");
        if (c.speedReference !== undefined && !n(c.speedReference, 0.1, 16))
          throw Error("Velocità di riferimento non valida");
        if (
          c.workSpeedActive !== undefined &&
          typeof c.workSpeedActive !== "boolean"
        )
          throw Error("Riferimento velocità non valido");
        if (
          c.speedHomeTrack !== undefined &&
          (!Number.isInteger(c.speedHomeTrack) ||
            c.speedHomeTrack < 0 ||
            c.speedHomeTrack >= p.trackCount)
        )
          throw Error("Traccia di riferimento non valida");
        if (
          c.aspectUnlocked !== undefined &&
          typeof c.aspectUnlocked !== "boolean"
        )
          throw Error("Proporzioni non valide");
        if (
          c.audioDetached !== undefined &&
          typeof c.audioDetached !== "boolean"
        )
          throw Error("Stato audio separato non valido");
        if (c.detachedFrom !== undefined && typeof c.detachedFrom !== "string")
          throw Error("Origine audio separato non valida");
        if (c.muted !== undefined && typeof c.muted !== "boolean")
          throw Error("Audio non valido");
        if (c.mono !== undefined && typeof c.mono !== "boolean")
          throw Error("Mono non valido");
        if (
          c.backgroundBlur !== undefined &&
          (typeof c.backgroundBlur !== "boolean" ||
            (c.backgroundBlur && m.kind !== "video"))
        )
          throw Error("Sfondo sfocato non valido");
        if (
          c.photoScroll !== undefined &&
          (!c.photoScroll ||
            m.kind !== "image" ||
            !n(c.photoScroll.from, 0, 1) ||
            !n(c.photoScroll.to, c.photoScroll.from, 1))
        )
          throw Error("Scorrimento foto non valido");
        if (c.voice && (!n(c.voice.noise, 0, 1) || !n(c.voice.level, 0, 1)))
          throw Error("Voce non valida");
        if (c.layout)
          for (const [k, lo, hi] of [
            ["x", -100, 100],
            ["y", -100, 100],
            ["width", 1, 200],
            ["height", 1, 200],
          ])
            if (!n(c.layout[k], lo, hi)) throw Error("Posizione non valida");
        if (c.layout?.content) {
          const b = c.layout.content;
          if (
            !n(b.x, 0, 100) ||
            !n(b.y, 0, 100) ||
            !n(b.width, 1e-6, 100 - b.x + 0.001) ||
            !n(b.height, 1e-6, 100 - b.y + 0.001)
          )
            throw Error("Geometria visiva non valida");
        }
        if (c.attachments) {
          if (!Array.isArray(c.attachments) || c.attachments.length > 64)
            throw Error("Troppi effetti nella clip");
          for (const a of c.attachments) {
            if (
              a.attachments ||
              !n(a.sourceIn, -604800, 604800) ||
              !n(a.sourceOut, a.sourceIn + 0.001, 604800)
            )
              throw Error("Intervallo effetto non valido");
            const effective = api.attachmentClip(c, a);
            if (effective.out > effective.in + 0.001)
              api.validate({ ...p, clips: [effective] });
          }
        }
        if (c.zoom) {
          for (const k of ["from", "to"])
            if (!n(c.zoom[k], 1, 20)) throw Error("Zoom non valido");
          for (const k of ["x", "y"])
            if (!n(c.zoom[k], 0, 1)) throw Error("Centro zoom non valido");
        }
        if (c.zoom)
          for (const field of ["entryDuration", "exitDuration"])
            if (c.zoom[field] !== undefined && !n(c.zoom[field], 0.01, 604800))
              throw Error("Durata dello zoom non valida");
        if (c.zoom?.keys) {
          if (
            !Array.isArray(c.zoom.keys) ||
            c.zoom.keys.length < 2 ||
            c.zoom.keys.length > 16
          )
            throw Error("Movimento zoom non valido");
          let prior = -Infinity,
            previous = null;
          for (const k of c.zoom.keys) {
            if (
              !n(k.time, -604800, 604800) ||
              k.time < prior ||
              (k.time === prior &&
                ["scale", "x", "y"].some(
                  (field) => k[field] !== previous?.[field],
                )) ||
              !n(k.scale, 1, 20) ||
              !n(k.x, 0, 1) ||
              !n(k.y, 0, 1)
            )
              throw Error("Inquadratura zoom non valida");
            prior = k.time;
            previous = k;
          }
        }
        if (c.effect) {
          const e = c.effect;
          if (
            !["none", "blur", "pixel", "lens"].includes(e.type) ||
            (e.type === "lens" && (
              m.kind !== "effect" ||
              !n(e.lens?.x, 0, 100) ||
              !n(e.lens?.y, 0, 100) ||
              !n(e.lens?.zoom, 1, 6)
            )) ||
            (e.shape !== undefined && !["rect", "circle"].includes(e.shape)) ||
            !n(e.strength, 1, 100) ||
            !n(e.x, 0, 99) ||
            !n(e.y, 0, 99) ||
            !n(e.width, 1, 100 - e.x + 0.001) ||
            !n(e.height, 1, 100 - e.y + 0.001)
          )
            throw Error("Area effetto non valida");
        }
        if (m.kind === "annotation") {
          const a = c.annotation;
          if (
            !a ||
            !["text", "arrow", "circle"].includes(a.type) ||
            typeof a.text !== "string" ||
            a.text.length > 5000 ||
            typeof a.font !== "string" ||
            a.font.length > 200 ||
            !/^#[0-9a-f]{6}$/i.test(a.color) ||
            !/^#[0-9a-f]{6}$/i.test(a.background) ||
            typeof a.backgroundEnabled !== "boolean" ||
            !n(a.x, 0, 100) ||
            !n(a.y, 0, 100) ||
            !n(a.size, 8, 400) ||
            !n(a.length, 1, 100) ||
            !n(a.angle, -360, 360) ||
            !n(a.lineWidth, 1, 50) ||
            !n(a.animate, 0, 2)
          )
            throw Error("Annotazione non valida");
        }
        if (
          c.annotation?.strokeWidth !== undefined &&
          !n(c.annotation.strokeWidth, 0, 30)
        )
          throw Error("Contorno testo non valido");
        if (
          c.annotation?.strokeColor !== undefined &&
          !/^#[0-9a-f]{6}$/i.test(c.annotation.strokeColor)
        )
          throw Error("Colore contorno non valido");
        if (c.annotation?.width !== undefined && !n(c.annotation.width, 1, 100))
          throw Error("Riquadro testo non valido");
        ids.add(c.id);
      }
      if (
        p.defaultTrackHeight !== undefined &&
        !n(p.defaultTrackHeight, api.MIN_TRACK_HEIGHT, 600)
      )
        throw Error("Altezza tracce non valida");
      if (
        p.trackHeights &&
        (!Array.isArray(p.trackHeights) ||
          p.trackHeights.length !== p.trackCount ||
          p.trackHeights.some((h) => !n(h, api.MIN_TRACK_HEIGHT, 600)))
      )
        throw Error("Altezza tracce non valida");
      if (
        p.trackMuted &&
        (!Array.isArray(p.trackMuted) ||
          p.trackMuted.length !== p.trackCount ||
          p.trackMuted.some((v) => typeof v !== "boolean"))
      )
        throw Error("Tracce non valide");
      // Earlier projects also used groupId for explicit cross-track links.
      // Keep those links, without treating their separate clips as joined cuts.
      const legacyGroups = new Set(
        p.clips.map((c) => c.groupId).filter(Boolean),
      );
      for (const id of legacyGroups) {
        const members = p.clips.filter((c) => c.groupId === id);
        if (new Set(members.map((c) => c.track)).size < 2) continue;
        for (const c of members) {
          c.linkId ||= `legacy-${id}`;
          delete c.groupId;
          delete c.joinedSegments;
        }
      }
      if (api.overlaps(p.clips))
        throw Error(
          "Intervallo occupato: usa uno spazio libero o un’altra traccia.",
        );
      // Migrate the repeated local zoom produced by 0.4.0 on joined selections.
      // Existing source-time keys that already span cuts are left alone.
      for (const id of new Set(p.clips.map((c) => c.groupId).filter(Boolean))) {
        for (const run of api.contiguousRuns(
          p.clips.filter((c) => c.groupId === id),
        )) {
          if (
            run.length < 2 ||
            run.some((c) => !c.zoom || c.zoom.applicationId)
          )
            continue;
          const profile = (c) =>
            JSON.stringify({
              from: c.zoom.from,
              to: c.zoom.to,
              x: c.zoom.x,
              y: c.zoom.y,
              keys: c.zoom.keys?.map((k) => ({
                ...k,
                time: Number(((k.time - c.in) / (c.out - c.in)).toFixed(6)),
              })),
            });
          if (!run.every((c) => profile(c) === profile(run[0]))) continue;
          const c = run[0],
            d = api.total(run) - c.start,
            z = c.zoom;
          const frames = z.keys?.length
            ? z.keys.map((k) => ({
                ...k,
                time: ((k.time - c.in) / (c.out - c.in)) * d,
              }))
            : [
                { time: 0, scale: z.from, x: z.x, y: z.y },
                { time: d * 0.25, scale: z.to, x: z.x, y: z.y },
                { time: d * 0.75, scale: z.to, x: z.x, y: z.y },
                { time: d, scale: z.from, x: z.x, y: z.y },
              ];
          api.sequenceZoom(p.clips, c, frames, "joined-zoom-" + id);
        }
      }
      return p;
    },
  };
  if (typeof module !== "undefined") module.exports = api;
  else root.Timeline = api;
})(globalThis);
