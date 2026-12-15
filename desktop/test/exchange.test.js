const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const run = require("node:util").promisify(
  require("node:child_process").execFile,
);
const T = require("../src/model");
const { importExchange, appendExchanges } = require("../src/exchange");
const { renderProject } = require("../src/render");
const { fixture, writeZip } = require("./exchange-fixture.cjs");
const binaries = {
  ffmpeg: require("ffmpeg-static"),
  ffprobe: require("ffprobe-static").path,
};

async function setup(t, interval) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "akhbar-exchange-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const data = await fixture(dir, interval);
  const projects = path.join(dir, "Progetti");
  await fs.mkdir(projects);
  return {
    ...data,
    projects,
    load: (progress) =>
      importExchange(data.file, projects, binaries.ffprobe, progress),
  };
}

test("ZIP /akhbar: local 50s timing, short tail, titles, portable save and no overwrite", async (t) => {
  const { file, load } = await setup(t);
  const progress = [];
  const { project: p, file: saved } = await load((...args) =>
    progress.push(args),
  );
  assert.deepEqual(progress.at(-1), [5, 5]);
  assert.deepEqual(p.canvasSize, { width: 1920, height: 1080 });
  assert.deepEqual(
    p.clips.map((c) => [c.track, c.start, c.out]),
    [
      [0, 0, 50.64],
      [1, 0, 50],
      [1, 50, 0.64],
      [0, 50.64, 1.2],
      [1, 50.64, 1.2],
    ],
  );
  assert.equal(p.clips[0].newsSource.name, "Fonte prova");
  assert.deepEqual(
    p.markers.map((m) => [m.name, T.markerTime(p, m)]),
    [
      ["السيارات", 0],
      ["Seconda notizia", 50.64],
    ],
  );
  const again = await load();
  assert.notEqual(again.file, saved);
  await fs.unlink(file);
  const reopened = T.validate(JSON.parse(await fs.readFile(saved, "utf8")));
  for (const m of reopened.media) {
    assert.match(m.path, /^Media\/[0-9]{4}\.(png|mp3)$/);
    assert.equal(m.url, undefined);
    await fs.access(path.resolve(path.dirname(saved), m.path));
  }
});

test("ZIP /akhbar: invalid packages never leave a partial project", async (t) => {
  const { file, manifest, assets, load, projects } = await setup(t, 1000);
  for (const [change, expected] of [
    [(m) => (m.schema = "v2"), /formato/],
    [(m) => m.tracks[1].offset_ms++, /inizio/],
    [(m) => m.tracks[0].frames[1].start_ms++, /intervalli/],
    [(m) => m.tracks[0].frames[1].start_ms--, /intervalli/],
    [(m) => m.tracks[0].frames.pop(), /coprono/],
    [(m) => (m.tracks[0].audio = "../audio.mp3"), /mancante/],
    [(m) => (m.tracks[1].frames[0].file = "missing.png"), /mancante/],
    [(m) => (m.tracks[0].audio = "02/audio.mp3"), /Durata audio/],
    [
      (m, a) => a.set("01/immagini/0.png", Buffer.from("invalid")),
      /non leggibile|non valido/,
    ],
  ]) {
    const m = structuredClone(manifest);
    const a = new Map(assets);
    change(m, a);
    await writeZip(file, m, a);
    await assert.rejects(load(), expected);
    assert.deepEqual(await fs.readdir(projects), []);
  }
  await writeZip(file, null, assets);
  await assert.rejects(load(), /Manca timeline/);
  await writeZip(file, manifest, [...assets, [...assets][0]]);
  await assert.rejects(load(), /duplicato/);
});

test("ZIP /akhbar: MP4 export switches pictures and sound at the scheduled times", async (t) => {
  const { projects, load, file } = await setup(t, 1000);
  const original = await load();
  const { project } = await appendExchanges(
    [file],
    original.project,
    path.join(projects, "Media"),
    binaries.ffprobe,
  );
  const out = path.join(projects, "film.mp4");
  await renderProject(
    project,
    out,
    { height: 1080, fps: 25, quality: "small" },
    binaries,
  );
  const { stdout } = await run(binaries.ffprobe, [
    "-v",
    "error",
    "-show_streams",
    "-of",
    "json",
    out,
  ]);
  const streams = JSON.parse(stdout).streams;
  assert.equal(streams.find((s) => s.codec_type === "video").width, 1920);
  for (const stream of streams)
    assert.ok(Math.abs(Number(stream.duration) - 5.68) < 0.05);
  for (const [time, channel, hz] of [
    ["0.5", 0, 440],
    ["1.2", 1, 440],
    ["1.8", 2, 880],
    ["2.6", 2, 880],
    ["2.9", 0, 440],
    ["4.0", 1, 440],
    ["4.6", 2, 880],
  ]) {
    const sample = async (...args) =>
      (
        await run(
          binaries.ffmpeg,
          ["-v", "error", "-ss", time, "-i", out, ...args, "-"],
          { encoding: "buffer" },
        )
      ).stdout;
    const rgb = await sample(
      "-frames:v",
      "1",
      "-vf",
      "scale=1:1",
      "-pix_fmt",
      "rgb24",
      "-f",
      "rawvideo",
    );
    assert.ok(rgb[channel] > 220, time + ": " + rgb.toString("hex"));
    const pcm = await sample(
      "-t",
      "0.2",
      "-ac",
      "1",
      "-ar",
      "48000",
      "-f",
      "s16le",
    );
    let cycles = 0;
    for (let i = 2; i < pcm.length; i += 2)
      if (pcm.readInt16LE(i - 2) < 0 && pcm.readInt16LE(i) >= 0) cycles++;
    assert.ok(Math.abs(cycles * 5 - hz) < 12, time + ": " + cycles * 5 + " Hz");
  }
});

test("ZIP /akhbar: ten stories restart local timestamps and keep cumulative offsets", async (t) => {
  const { file, manifest, assets, load } = await setup(t);
  const sample = manifest.tracks[0];
  const files = new Map();
  manifest.tracks = Array.from({ length: 10 }, (_, i) => {
    const folder = String(i + 1).padStart(2, "0");
    function copy(name) {
      const key = folder + name.slice(2);
      files.set(key, assets.get(name));
      return key;
    }
    return {
      ...sample,
      title: "Notizia " + folder,
      offset_ms: i * 50640,
      audio: copy(sample.audio),
      frames: sample.frames.map((frame) => ({
        ...frame,
        file: copy(frame.file),
      })),
    };
  });
  await writeZip(file, manifest, files);
  const { project: p } = await load();
  assert.equal(p.markers.length, 10);
  assert.equal(p.media.length, 30);
  assert.equal(p.clips.length, 30);
  assert.ok(Math.abs(T.total(p.clips) - 506.4) < 1e-9);
  for (let i = 0; i < 10; i++) {
    const at = (i * 50640) / 1000;
    assert.equal(T.markerTime(p, p.markers[i]), at);
    assert.equal(p.clips[3 * i + 2].start, (i * 50640 + 50000) / 1000);
  }
});

test("append respects edits, last occupied track, mute, exact times, numeric order and marker anchors", async (t) => {
  const { file, projects, manifest, assets, load } = await setup(t, 1000);
  const { project: p } = await load();
  T.addTrack(p);
  p.trackMuted[0] = true;
  p.canvasSize = { width: 1280, height: 720 };
  p.clips.at(-1).track = 2;
  p.clips.at(-1).start = 3.321456;
  p.clips[0].volume = 0.3;
  const before = structuredClone(p);
  const end = T.total(p.clips);
  const root = path.join(projects, "Media");
  const files = [];
  for (const number of [10, 2]) {
    const zip = path.join(projects, number + ".zip");
    manifest.tracks[0].title = "Titolo " + number;
    await writeZip(zip, manifest, assets);
    files.push(zip);
  }
  const { project, start } = await appendExchanges(
    files,
    p,
    root,
    binaries.ffprobe,
  );
  assert.deepEqual(p, before);
  assert.equal(start, end);
  assert.deepEqual(project.clips.slice(0, 5), before.clips);
  assert.deepEqual(project.media.slice(0, 5), before.media);
  assert.deepEqual(project.canvasSize, p.canvasSize);
  assert.deepEqual(project.trackMuted, p.trackMuted);
  assert.equal(project.clips[5].track, 2);
  assert.equal(project.clips[5].start, end);
  assert.equal(project.clips[6].start, end);
  assert.equal(project.clips[10].start, end + 2.84);
  assert.equal(project.markers[2].name, "Titolo 2");
  assert.equal(project.markers[4].name, "Titolo 10");
  for (const marker of project.markers)
    assert.equal(T.markerTime(project, marker), marker.time);
  assert.equal(new Set(project.media.map((m) => m.path)).size, 15);
  assert.equal(
    (await fs.readdir(root, { recursive: true })).some((f) =>
      f.endsWith(".creastudio"),
    ),
    false,
  );
  const again = await appendExchanges([file], project, root, binaries.ffprobe);
  assert.equal(again.start, T.total(project.clips));
  assert.equal(again.project.clips.length, 20);
});

test("append to an empty timeline works and invalid batches roll back all media", async (t) => {
  const { file, projects } = await setup(t, 1000);
  const root = path.join(projects, "Importazioni");
  const { project: p, start } = await appendExchanges(
    [file],
    T.empty(),
    root,
    binaries.ffprobe,
  );
  assert.equal(start, 0);
  assert.equal(p.trackCount, 2);
  assert.equal(p.clips.length, 5);
  const files = await fs.readdir(root, { recursive: true });
  const before = structuredClone(p);
  const bad = path.join(projects, "Z.zip");
  await writeZip(bad, null, []);
  await assert.rejects(
    appendExchanges([file, bad], p, root, binaries.ffprobe),
    /Z.zip.*timeline.json/,
  );
  assert.deepEqual(await fs.readdir(root, { recursive: true }), files);
  assert.deepEqual(p, before);
});

test("Scaletta: esporta MP4 dopo riordino, due stacchetti, logo e sottofondo", async (t) => {
  const N = require("../src/news");
  const { projects, load } = await setup(t, 1000);
  const { project: p } = await load();
  for (const [i, role] of ["long", "normal"].entries()) {
    const cs = N.clips(p, p.news[i]);
    N.assign(
      p,
      role,
      T.makeStinger(
        p,
        cs.map((c) => c.id),
        role,
      ),
    );
  }
  p.show.logo = p.clips[1].mediaId;
  p.show.music = p.clips[0].mediaId;
  N.schedule(p, N.rows(p).reverse());
  T.validate(p);
  const file = path.join(projects, "scaletta.mp4");
  await renderProject(
    p,
    file,
    { height: 720, fps: 25, quality: "small" },
    binaries,
  );
  const { stdout } = await run(binaries.ffprobe, [
    "-v",
    "error",
    "-show_streams",
    "-of",
    "json",
    file,
  ]);
  const streams = JSON.parse(stdout).streams;
  assert.equal(streams.length, 2);
  for (const stream of streams)
    assert.ok(Math.abs(Number(stream.duration) - 5.68) < 0.08);
});

test("raccolta ZIP: notizie valide e grafica separata anche con un archivio rotto e una foto mancante", async (t) => {
  const N = require("../src/news");
  const { manifest, assets, projects, file } = await setup(t, 1000);
  const overlay = "01/grafica/titolo.png";
  const { stdout } = await run(
    binaries.ffmpeg,
    [
      "-v",
      "error",
      "-f",
      "lavfi",
      "-i",
      "color=white@0:s=320x180,format=rgba,drawbox=x=0:y=0:w=80:h=180:color=white@1:t=fill:replace=1",
      "-frames:v",
      "1",
      "-vcodec",
      "png",
      "-f",
      "image2pipe",
      "-",
    ],
    { encoding: "buffer" },
  );
  assets.set(overlay, stdout);
  manifest.tracks[0].overlays = [{ file: overlay, start_ms: 0, end_ms: 1640 }];
  manifest.tracks[1].frames[0].file = "assente.jpg";
  const nested = path.join(projects, "B.zip"),
    bad = path.join(projects, "A.zip");
  await writeZip(bad, null, []);
  await writeZip(nested, null, [
    ["pacchetto/timeline.json", Buffer.from(JSON.stringify(manifest))],
    ...[...assets].map(([name, b]) => ["pacchetto/" + name, b]),
  ]);
  const {
    project: p,
    issues,
    imported,
  } = await appendExchanges(
    [bad, nested, file],
    T.empty(),
    path.join(projects, "Media"),
    binaries.ffprobe,
    undefined,
    { recover: true },
  );
  assert.equal(imported, 2);
  assert.equal(issues.length, 2);
  assert.match(issues.join(" "), /assente.jpg/);
  assert.equal(p.news.length, 3);
  const graphic = p.clips.find((c) => c.newsOverlay);
  assert.equal(graphic.track, 2);
  assert.equal(graphic.out, 1.64);
  N.title(p, p.news[0]);
  assert.equal(p.clips.filter((c) => c.newsTitle).length, 0);
  N.fit(p, p.news[0], "even");
  assert.equal(graphic.out, 1.64);
  const slow = N.retime(p, [p.clips[0].id], 0.5);
  assert.equal(slow.clips.find((c) => c.newsOverlay).out, 3.28);
  const out = path.join(projects, "overlay.mp4");
  await renderProject(
    p,
    out,
    { height: 720, fps: 25, quality: "small" },
    binaries,
  );
  for (const x of [100, 700]) {
    const { stdout: pixel } = await run(
      binaries.ffmpeg,
      [
        "-v",
        "error",
        "-ss",
        "0.2",
        "-i",
        out,
        "-frames:v",
        "1",
        "-vf",
        "crop=10:10:" + x + ":280,scale=1:1",
        "-pix_fmt",
        "rgb24",
        "-f",
        "rawvideo",
        "-",
      ],
      { encoding: "buffer" },
    );
    assert.ok(pixel[0] > 200);
    if (x === 100) assert.ok(pixel[1] > 200);
    else assert.ok(pixel[1] < 40);
  }
});
