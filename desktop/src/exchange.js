const fs = require("node:fs/promises");
const { createWriteStream } = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { crc32 } = require("node:zlib");
const { pipeline } = require("node:stream/promises");
const { openPromise } = require("yauzl");
const Timeline = require("./model");
const { inspectMedia } = require("./inspect-media");
const { safeName, collectProject } = require("./storage");

const MiB = 1024 * 1024;
const formats = new Map([
  [".mp3", "mp3"],
  [".wav", "wav"],
  [".png", "png_pipe"],
  [".jpg", "jpeg_pipe"],
  [".jpeg", "jpeg_pipe"],
]);

// Archive paths are lookup keys only. Never use one as a destination on disk.
async function indexArchive(zip) {
  if (zip.entryCount > 4096) throw Error("Troppi elementi nello ZIP.");
  const entries = new Map();
  for await (const entry of zip.eachEntry()) {
    const name = entry.fileName;
    if (
      name.length > 1024 ||
      /[\x00-\x1f:]/.test(name) ||
      name.split("/").includes(".") ||
      entry.externalFileAttributes >>> 28 === 10
    )
      throw Error("Percorso o collegamento non valido nello ZIP.");
    if (name.endsWith("/")) continue;
    if (entries.has(name)) throw Error("File duplicato nello ZIP: " + name);
    entries.set(name, entry);
  }
  if (!entries.has("timeline.json")) {
    const manifests = [...entries.keys()].filter(
      (name) =>
        name.endsWith("/timeline.json") && !name.startsWith("__MACOSX/"),
    );
    if (manifests.length === 1) {
      const prefix = manifests[0].slice(0, -"timeline.json".length);
      return new Map(
        [...entries]
          .filter(([name]) => name.startsWith(prefix))
          .map(([name, entry]) => [name.slice(prefix.length), entry]),
      );
    }
  }
  return entries;
}

async function* checkedBytes(zip, entry) {
  let checksum = 0;
  const stream = await zip.openReadStreamPromise(entry);
  for await (const chunk of stream) {
    checksum = crc32(chunk, checksum);
    yield chunk;
  }
  if (checksum !== entry.crc32)
    throw Error("File danneggiato: " + entry.fileName);
}

async function readManifest(zip, entries) {
  const entry = entries.get("timeline.json");
  if (!entry)
    throw Error("Manca timeline.json alla radice dello ZIP di /akhbar.");
  if (entry.uncompressedSize > 2 * MiB)
    throw Error("timeline.json troppo grande.");
  const chunks = [];
  for await (const chunk of checkedBytes(zip, entry)) chunks.push(chunk);
  try {
    return JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks)),
    );
  } catch {
    throw Error("timeline.json non è un documento JSON valido.");
  }
}

// Work entirely in integer milliseconds until the final conversion to editor seconds.
function planImport(manifest, entries, limits) {
  if (
    manifest?.schema !== "akhbar-exchange-v1" ||
    !Array.isArray(manifest.tracks) ||
    !manifest.tracks.length
  )
    throw Error(
      "Progetto non valido. Serve il formato akhbar-exchange-v1 di /akhbar.",
    );
  const assets = new Map();
  let offset = 0;
  function asset(name, audio) {
    const entry = entries.get(name);
    if (!entry)
      throw Error("File mancante nello ZIP: " + String(name).slice(0, 200));
    const ext = path.posix.extname(name).toLowerCase();
    const format = formats.get(ext);
    if (!format || audio !== [".mp3", ".wav"].includes(ext))
      throw Error("Tipo di file non previsto: " + name);
    if (assets.has(name)) return;
    limits.bytes -= entry.uncompressedSize;
    if (
      entry.isEncrypted() ||
      !entry.uncompressedSize ||
      entry.uncompressedSize > (audio ? 1024 : 64) * MiB ||
      limits.bytes < 0
    )
      throw Error(
        "File cifrato, vuoto o oltre i limiti di importazione: " + name,
      );
    assets.set(name, { entry, ext, format, audio });
  }
  for (const [i, track] of manifest.tracks.entries()) {
    const label = "Notizia " + (i + 1);
    if (
      !track ||
      typeof track.title !== "string" ||
      !track.title.trim() ||
      !Number.isSafeInteger(track.duration_ms) ||
      track.duration_ms < 1 ||
      offset + track.duration_ms > 604800000 ||
      track.offset_ms !== offset ||
      !Array.isArray(track.frames) ||
      !track.frames.length
    )
      throw Error(label + ": controlla titolo, durata, inizio e immagini.");
    if (track.overlays !== undefined && !Array.isArray(track.overlays))
      throw Error(label + " · grafica non valida");
    limits.clips -= 1 + track.frames.length + (track.overlays?.length || 0);
    if (limits.clips < 0)
      throw Error("Superato il limite di 1000 clip per progetto.");
    asset(track.audio, true);
    let start = 0;
    for (const frame of track.frames) {
      if (
        !frame ||
        frame.start_ms !== start ||
        !Number.isSafeInteger(frame.end_ms) ||
        frame.end_ms <= start ||
        frame.end_ms > track.duration_ms ||
        frame.end_ms - start > 86400000
      )
        throw Error(
          label + ": intervalli delle immagini non validi a " + start + " ms.",
        );
      asset(frame.file, false);
      start = frame.end_ms;
    }
    if (start !== track.duration_ms)
      throw Error(label + ": le immagini non coprono tutta la traccia audio.");
    for (const layer of track.overlays || []) {
      if (
        !layer ||
        !Number.isSafeInteger(layer.start_ms) ||
        !Number.isSafeInteger(layer.end_ms) ||
        layer.start_ms < 0 ||
        layer.start_ms >= layer.end_ms ||
        layer.end_ms > track.duration_ms ||
        layer.end_ms - layer.start_ms > 86400000
      )
        throw Error(label + " · intervallo grafica non valido");
      asset(layer.file, false);
    }
    offset += track.duration_ms;
  }
  return assets;
}

function assemble(tracks, media) {
  const project = Timeline.empty();
  Timeline.addTrack(project);
  project.canvasSize = { width: 1920, height: 1080 };
  project.media = [...media.values()];
  project.news = [];
  for (const m of project.media) m.zipAsset = true;
  project.markers = [];
  function insert(name, track, start, duration) {
    const clip = {
      id: randomUUID(),
      mediaId: media.get(name).id,
      track,
      start: start / 1000,
      in: 0,
      out: duration / 1000,
      speed: 1,
      volume: 1,
    };
    project.clips.push(clip);
    return clip;
  }
  for (const track of tracks) {
    const first = project.clips.length;
    const audio = media.get(track.audio);
    // MP3 container duration includes encoder padding. Keep the decoded timeline.
    if (Math.abs(audio.duration * 1000 - track.duration_ms) > 150)
      throw Error("Durata audio diversa da timeline.json: " + track.audio);
    audio.duration = Math.max(audio.duration, track.duration_ms / 1000);
    const clip = insert(track.audio, 0, track.offset_ms, track.duration_ms);
    const title = track.title.trim().slice(0, 200);
    if (
      typeof track.source?.name === "string" ||
      typeof track.source?.url === "string"
    ) {
      clip.newsSource = {
        name:
          typeof track.source.name === "string"
            ? track.source.name.slice(0, 200)
            : null,
        url:
          typeof track.source.url === "string"
            ? track.source.url.slice(0, 2048)
            : null,
      };
    }
    project.markers.push(
      Timeline.anchorMarker(
        { id: randomUUID(), name: title },
        clip,
        clip.start,
      ),
    );
    for (const frame of track.frames)
      insert(
        frame.file,
        1,
        track.offset_ms + frame.start_ms,
        frame.end_ms - frame.start_ms,
      ).frameKind = frame.kind;
    const titles = [];
    for (const layer of track.overlays || []) {
      const last = titles.at(-1);
      if (last && last.file === layer.file && last.end_ms === layer.start_ms)
        last.end_ms = layer.end_ms;
      else titles.push({...layer});
    }
    for (const layer of titles) {
      const graphic = insert(
        layer.file,
        2,
        track.offset_ms + layer.start_ms,
        layer.end_ms - layer.start_ms,
      );
      graphic.newsOverlay = true;
      while (
        project.clips.some(
          (c) =>
            c !== graphic &&
            c.track === graphic.track &&
            c.start < graphic.start + graphic.out - 1e-8 &&
            graphic.start < c.start + c.out - 1e-8,
        )
      )
        graphic.track++;
      while (project.trackCount <= graphic.track) Timeline.addTrack(project);
    }
    const r = { id: randomUUID(), title, created: Date.now() };
    project.news.push(r);
    project.markers.at(-1).story = r.id;
    clip.voiceNews = true;
    for (const c of project.clips.slice(first)) c.story = r.id;
    require("./news").capture(project, r);
  }
  return Timeline.validate(project);
}

async function reserveFolder(root, zipFile) {
  await fs.mkdir(root, { recursive: true });
  const base = safeName(
    path.parse(zipFile).name.slice(0, 60),
    "Akhbar Podcast",
  );
  for (let i = 1; ; i++) {
    const name = i === 1 ? base : base + " (" + i + ")";
    const folder = path.join(root, name);
    try {
      await fs.mkdir(folder);
      return path.join(folder, name + ".creastudio");
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
    }
  }
}

async function extractExchange(
  zipFile,
  folder,
  ffprobe,
  progress,
  limits,
  recovery,
) {
  let zip;
  try {
    zip = await openPromise(zipFile, {
      autoClose: false,
      strictFileNames: true,
    });
  } catch {
    throw Error(
      "Impossibile aprire lo ZIP. Verifica che sia accessibile e integro.",
    );
  }
  try {
    const entries = await indexArchive(zip);
    const manifest = await readManifest(zip, entries);
    if (recovery && Array.isArray(manifest?.tracks)) {
      for (const track of manifest.tracks) {
        if (!Array.isArray(track?.overlays)) continue;
        track.overlays = track.overlays.filter((layer) => {
          if (typeof layer?.file !== "string" || entries.has(layer.file))
            return true;
          recovery.push(
            path.basename(zipFile) +
              " · grafica mancante: " +
              layer.file.slice(0, 160) +
              ". Audio e foto restano disponibili se validi.",
          );
          return false;
        });
      }
    }
    async function extract(manifest, folder, budget, report = progress) {
      const assets = planImport(manifest, entries, budget);
      await fs.mkdir(folder);
      const media = new Map();
      for (const [name, { entry, ext, format, audio }] of assets) {
        const number = String(media.size + 1).padStart(4, "0");
        const target = path.join(folder, number + ext);
        await pipeline(
          checkedBytes(zip, entry),
          createWriteStream(target, { flags: "wx" }),
        );
        let item;
        try {
          item = await inspectMedia(ffprobe, target, format);
        } catch {
          throw Error("File non leggibile nello ZIP: " + name);
        }
        if (
          audio
            ? item.kind !== "audio" || !item.hasAudio
            : !item.width ||
              !item.height ||
              item.width > 8192 ||
              item.height > 8192
        )
          throw Error("Contenuto multimediale non valido: " + name);
        item.name = name;
        media.set(name, item);
        report(media.size, assets.size);
      }
      return assemble(manifest.tracks, media);
    }
    if (
      !recovery ||
      manifest?.schema !== "akhbar-exchange-v1" ||
      !Array.isArray(manifest.tracks) ||
      manifest.tracks.length < 2 ||
      manifest.tracks.length > 500
    )
      return await extract(manifest, folder, limits);
    // Isolate the assets and timestamps of each story. A failed story cannot
    // leave half a montage or shift valid stories by its missing duration.
    await fs.mkdir(folder);
    const result = Timeline.empty();
    result.news = [];
    result.markers = [];
    let expected = 0,
      offset = 0;
    for (const [i, track] of manifest.tracks.entries()) {
      const nested = path.join(folder, String(i + 1));
      const validOffset = track?.offset_ms === expected;
      if (Number.isSafeInteger(track?.duration_ms))
        expected += track.duration_ms;
      const budget = { ...limits };
      try {
        if (!validOffset) throw Error("Inizio non valido");
        const incoming = await extract(
          { ...manifest, tracks: [{ ...track, offset_ms: 0 }] },
          nested,
          budget,
          (done, total) =>
            progress(i * total + done, manifest.tracks.length * total),
        );
        while (result.trackCount < incoming.trackCount)
          Timeline.addTrack(result);
        for (const c of incoming.clips) c.start += offset / 1000;
        for (const m of incoming.markers) m.time += offset / 1000;
        for (const key of ["news", "media", "markers", "clips"])
          result[key].push(...incoming[key]);
        offset += track.duration_ms;
        limits.clips = budget.clips;
      } catch (e) {
        await fs.rm(nested, { recursive: true, force: true, maxRetries: 3 });
        recovery.push(
          path.basename(zipFile) +
            " · " +
            (i + 1) +
            " " +
            String(track?.title || "").slice(0, 100) +
            " — " +
            e.message,
        );
      } finally {
        limits.bytes = Math.max(0, budget.bytes);
      }
    }
    if (!result.news.length) throw Error("Nessuna notizia completa");
    return Timeline.validate(result);
  } finally {
    zip.close();
  }
}

async function importExchange(
  zipFile,
  projects,
  ffprobe,
  progress = () => {},
  issues,
) {
  const file = await reserveFolder(projects, zipFile);
  const root = path.dirname(file);
  try {
    const project = await extractExchange(
      zipFile,
      path.join(root, "Media"),
      ffprobe,
      progress,
      { bytes: 4096 * MiB, clips: 1000 },
      issues,
    );
    project.assetsCollected = true;
    await collectProject(project, file);
    return { file, project };
  } catch (error) {
    await fs.rm(root, { recursive: true, force: true, maxRetries: 3 });
    throw error;
  }
}

// Each extraction assigns fresh IDs, including when the same archive is added twice.
// Keep the source-time anchors local and shift only timeline positions.
async function appendExchanges(
  zipFiles,
  input,
  mediaRoot,
  ffprobe,
  progress = () => {},
  { recover = false } = {},
) {
  if (!zipFiles.length) throw Error("Seleziona almeno uno ZIP.");
  const project = Timeline.validate(structuredClone(input));
  const start = Timeline.total(project.clips);
  const limits = { bytes: 4096 * MiB, clips: 1000 - project.clips.length };
  const files = [...zipFiles].sort((a, b) =>
    path.basename(a).localeCompare(path.basename(b), "it", { numeric: true }),
  );
  if (!recover && files.length * 2 > limits.clips)
    throw Error("Superato il limite di 1000 clip per progetto.");
  if (project.trackCount < 2) Timeline.addTrack(project);
  let voice = project.trackMuted.findIndex((muted, i) => !muted && i !== 1);
  if (voice === -1) voice = Timeline.addTrack(project);
  project.markers ??= [];

  await fs.mkdir(mediaRoot, { recursive: true });
  const root = await fs.mkdtemp(path.join(mediaRoot, "Podcast-"));
  try {
    const issues = [];
    let imported = 0,
      offsetMs = 0;
    for (const [i, file] of files.entries()) {
      const folder = path.join(root, String(i + 1));
      const budget = { ...limits };
      let incoming;
      try {
        incoming = await extractExchange(
          file,
          folder,
          ffprobe,
          (done, total) => progress(done, total, i + 1, files.length),
          budget,
          recover ? issues : null,
        );
        if (
          project.media.length + incoming.media.length > 1000 ||
          project.markers.length + incoming.markers.length > 1000 ||
          (project.news?.length || 0) + incoming.news.length > 1000 ||
          start + offsetMs / 1000 + Timeline.total(incoming.clips) > 604800
        )
          throw Error("Limiti del progetto raggiunti");
        limits.clips = budget.clips;
        imported++;
      } catch (error) {
        const message = path.basename(file) + " — " + error.message;
        if (!recover) throw Error(message);
        await fs.rm(folder, { recursive: true, force: true, maxRetries: 3 });
        issues.push(message);
        continue;
      } finally {
        limits.bytes = Math.max(0, budget.bytes);
      }
      while (project.trackCount < incoming.trackCount)
        Timeline.addTrack(project);
      if (voice >= 2 && incoming.trackCount > 2) {
        voice = project.trackMuted.findIndex(
          (muted, i) => !muted && (i === 0 || i >= incoming.trackCount),
        );
        if (voice < 0) voice = Timeline.addTrack(project);
      }
      const durationMs = Math.round(Timeline.total(incoming.clips) * 1000);
      const shift = (local) =>
        start + (offsetMs + Math.round(local * 1000)) / 1000;
      for (const clip of incoming.clips) {
        clip.start = shift(clip.start);
        if (clip.track === 0) clip.track = voice;
      }
      for (const r of incoming.news) require("./news").capture(incoming, r);
      for (const marker of incoming.markers) marker.time = shift(marker.time);
      if (!project.news?.length) project.newsStart = start;
      (project.news ??= []).push(...incoming.news);
      project.media.push(...incoming.media);
      project.clips.push(...incoming.clips);
      project.markers.push(...incoming.markers);
      offsetMs += durationMs;
      if (
        project.media.length > 1000 ||
        project.markers.length > 1000 ||
        start + offsetMs / 1000 > 604800
      )
        throw Error("Il montaggio supererebbe i limiti del progetto.");
    }
    if (!imported) throw Error(issues.join("\n"));
    return {
      project: Timeline.validate(project),
      start,
      issues,
      imported,
      totalFiles: files.length,
    };
  } catch (error) {
    await fs.rm(root, { recursive: true, force: true, maxRetries: 3 });
    throw error;
  }
}

module.exports = { importExchange, appendExchanges };
