"use strict";
const fs = require("node:fs/promises");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { pathToFileURL } = require("node:url");
const { atomic, collectProject } = require("./storage");
const T = require("./model");
const N = require("./news");

function snapshot(project, story, range) {
  const row = project.news?.find((r) => r.id === story);
  if (!row) throw Error("Notizia non trovata");
  const live = N.clips(project, row);
  const clips = live.length ? live : row.saved;
  const { start, d } = N.span(clips);
  const from = range ? range[0] : start,
    to = range ? range[1] : start + d;
  if (!(from >= start - 0.001 && to <= start + d + 0.001 && to > from))
    throw Error("Seleziona un intervallo dentro la notizia con Inizio e Fine.");
  const p = T.empty();
  p.canvasSize = project.canvasSize;
  p.clips = structuredClone(clips).filter((c) => {
    const left = Math.max(from, c.start),
      right = Math.min(to, c.start + T.duration(c));
    if (right - left < 0.00001) return false;
    if (range && c.joinedSegments)
      throw Error("Separa le clip unite prima di salvare un estratto.");
    if (project.trackMuted?.[c.track]) c.muted = true;
    if (range) {
      c.out = Math.min(c.out, c.in + (right - c.start) * (c.speed || 1));
      c.in += (left - c.start) * (c.speed || 1);
    }
    c.start = left - from;
    for (const s of c.joinedSegments || []) s.start -= from;
    while (T.trackCount(p) <= c.track) T.addTrack(p);
    return true;
  });
  if (!p.clips.length) throw Error("Intervallo vuoto");
  const used = new Set(
    p.clips.flatMap((c) => [
      c.mediaId,
      ...(c.attachments || []).map((a) => a.mediaId),
      ...(c.joinedSegments || []).map((s) => s.mediaId),
    ]),
  );
  p.media = project.media.filter((m) => used.has(m.id));
  return T.validate(p);
}

async function preview(p, target, ffmpeg) {
  const { audioFilters, volumeFilter } = require("./audio");
  const { tempo } = require("./render");
  const args = ["-nostdin", "-v", "error", "-y"],
    graph = [],
    labels = [];
  for (const c of p.clips) {
    const m = p.media.find((m) => m.id === c.mediaId);
    if (!m.hasAudio || c.muted || c.audioDetached) continue;
    const i = labels.length;
    args.push(
      "-ss",
      c.in.toFixed(6),
      "-t",
      (c.out - c.in).toFixed(6),
      "-i",
      m.path,
    );
    const filters = [
      tempo(c.speed || 1),
      await audioFilters(c, m, ffmpeg),
      volumeFilter(c),
      "adelay=" + Math.round(c.start * 1000) + ":all=1",
    ];
    graph.push(
      "[" + i + ":a]" + filters.filter(Boolean).join(",") + "[a" + i + "]",
    );
    labels.push("[a" + i + "]");
  }
  if (!labels.length) throw Error("Nessun audio attivo");
  graph.push(
    labels.join("") +
      "amix=inputs=" +
      labels.length +
      ":normalize=0,alimiter=level=0:latency=1,apad[out]",
  );
  args.push(
    "-filter_complex",
    graph.join(";"),
    "-map",
    "[out]",
    "-t",
    String(T.total(p.clips)),
    target,
  );
  await require("node:util").promisify(require("node:child_process").execFile)(
    ffmpeg,
    args,
    { windowsHide: true },
  );
}

class BestOf {
  constructor(root, ffmpeg) {
    this.root = root;
    this.index = path.join(root, "index.json");
    this.ffmpeg = ffmpeg;
    this.queue = Promise.resolve();
  }
  run(...args) {
    const result = this.queue.then(() => this.execute(...args));
    this.queue = result.catch(() => {});
    return result;
  }
  async execute(action, data = {}) {
    let rows;
    try {
      rows = JSON.parse(await fs.readFile(this.index, "utf8"));
    } catch (e) {
      if (e.code !== "ENOENT") throw e;
      rows = [];
    }
    if (action === "list") return rows;
    const find = (id) => {
      const row = rows.find((r) => r.id === id);
      if (!row || !/^[a-f0-9-]{36}$/.test(id)) throw Error("Voce non trovata");
      return row;
    };
    const folder = (id) => path.join(this.root, find(id).id);
    const load = async (id) => {
      const dir = folder(id);
      const p = JSON.parse(
        await fs.readFile(path.join(dir, "story.creastudio"), "utf8"),
      );
      for (const m of p.media) {
        if (!m.path || ["annotation", "effect"].includes(m.kind)) continue;
        m.path = path.resolve(dir, m.path);
        if (path.dirname(m.path) !== path.join(dir, "Media"))
          throw Error("Percorso non valido");
        await fs.access(m.path);
        m.url = pathToFileURL(m.path).href;
      }
      return T.validate(p);
    };
    if (action === "preview") {
      const file = path.join(folder(data.id), "preview.mp3");
      try {
        await fs.access(file);
      } catch {
        const tmp = file + ".tmp.mp3";
        await preview(await load(data.id), tmp, this.ffmpeg);
        await fs.rename(tmp, file);
      }
      return pathToFileURL(file).href;
    }
    if (action === "compose") {
      let p = data.project || T.empty();
      p.markers ??= [];
      p.news ??= [];
      if (!N.rows(p).length) p.newsStart = T.total(p.clips);
      for (const id of data.ids) {
        const source = await load(id),
          info = find(id);
        if (!p.clips.length && source.canvasSize)
          p.canvasSize = source.canvasSize;
        const row = {
          id: randomUUID(),
          title: info.title,
          created: info.created,
          notes: info.notes,
          recordingDate: info.date,
          fit: "manual",
          archiveId: id,
        };
        for (const c of source.clips) c.story = row.id;
        const track = Math.min(...source.clips.map((c) => c.track));
        while (T.trackCount(p) <= track) T.addTrack(p);
        p = T.pasteSelection(
          p,
          source,
          T.total(p.clips),
          track,
          randomUUID,
        ).project;
        N.capture(p, row);
        p.news.push(row);
        N.mark(p, row);
      }
      return T.validate(p);
    }
    if (action === "used") {
      for (const id of data.ids)
        find(id).uses.push({ name: data.name, at: Date.now() });
    } else if (action === "edit") {
      const row = find(data.id);
      row.notes = data.notes;
      row.collections = data.collections;
      row.date = data.date || row.date;
    } else if (action === "save") {
      const { project, story, range, flag, episode } = data;
      if (!["star", "heart"].includes(flag))
        throw Error("Categoria non valida");
      const source = project.news.find((r) => r.id === story);
      const key = JSON.stringify([story, range || null]);
      let row = rows.find((r) => r.key === key);
      if (!row) {
        const p = snapshot(project, story, range);
        const created = source.created || Date.now();
        row = {
          id: randomUUID(),
          key,
          episode,
          title: source.title,
          created,
          date: source.recordingDate || new Date(created).toLocaleDateString("sv-SE"),
          duration: T.total(p.clips),
          range,
          notes: source.notes || "",
          collections: [],
          uses: [],
        };
        rows.unshift(row);
        await collectProject(p, path.join(folder(row.id), "story.creastudio"), {
          includeRecordings: true,
        });
      }
      row[flag] = range ? true : !row[flag];
    } else throw Error("Operazione sconosciuta");
    await atomic(this.index, rows);
    return rows;
  }
}
module.exports = { BestOf, snapshot };
