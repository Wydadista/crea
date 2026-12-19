const test = require("node:test"),
  assert = require("node:assert/strict");
const fs = require("node:fs/promises"),
  path = require("node:path"),
  os = require("node:os");
const run = require("node:util").promisify(
  require("node:child_process").execFile,
);
const T = require("../src/model"),
  N = require("../src/news");
const { appendExchanges } = require("../src/exchange");
const { fixture, writeZip } = require("./exchange-fixture.cjs");
const ffmpeg = require("ffmpeg-static"),
  ffprobe = require("ffprobe-static").path;
const { renderProject } = require("../src/render");
const { collectProject } = require("../src/storage");
global.Timeline = T;
require("../src/playback");

test("Quattro ZIP a 2,5×, tagli, cambio tema e video riaperto", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "episode-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const { manifest, assets, file } = await fixture(dir, 59360);
  const [track] = manifest.tracks;
  manifest.tracks = [track];
  track.frames[0].end_ms = track.frames[1].start_ms = 30000;
  for (const color of ["white", "black"]) {
    const { stdout } = await run(
      ffmpeg,
      [
        "-v",
        "error",
        "-f",
        "lavfi",
        "-i",
        "color=" +
          color +
          ":s=320x180,format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='if(gt(Y,140),255,0)'",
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
    assets.set("01/" + color + ".png", stdout);
  }
  track.overlays = track.frames.map(({ start_ms, end_ms }) => ({
    start_ms,
    end_ms,
    file: "01/white.png",
  }));
  await writeZip(file, manifest, assets);
  let { project: p } = await appendExchanges(
    Array(4).fill(file),
    T.empty(),
    dir,
    ffprobe,
  );
  const transport = new AudioTransport();
  for (const [a, b] of [
    [10, 13],
    [70, 72],
    [130, 135],
  ]) {
    assert.ok(transport.segments(p, a, 2.5).length);
    p = N.cut(p, a, b);
  }
  const fourth = N.clips(p, p.news[3]);
  assert.deepEqual(
    fourth.map((c) => [c.start, T.duration(c)]),
    [
      [170, 60],
      [170, 30],
      [200, 30],
      [170, 60],
    ],
  );
  assert.equal(T.markerTime(p, p.markers[3]), 170);
  track.overlays[1].file = "01/black.png";
  await writeZip(file, manifest, assets);
  const original = (await appendExchanges([file], T.empty(), dir, ffprobe))
    .project;
  const cut = N.cut(original, 28, 33);
  const timings = (q) =>
    q.clips.filter((c) => !c.voiceNews).map((c) => [c.start, T.duration(c)]);
  assert.deepEqual(timings(original), [
    [0, 30],
    [30, 30],
    [0, 30],
    [30, 30],
  ]);
  assert.deepEqual(timings(cut), [
    [0, 28],
    [28, 27],
    [0, 28],
    [28, 27],
  ]);
  const saved = path.join(dir, "episode.akhbar");
  cut.canvasSize = { width: 320, height: 180 };
  cut.pointer = { mode: "all", seed: 42, speed: 1, size: 60, pause: 0.5 };
  await collectProject(cut, saved);
  const restored = T.validate(JSON.parse(await fs.readFile(saved, "utf8")));
  assert.deepEqual(timings(restored), timings(cut));
  for (const m of restored.media) m.path = path.resolve(dir, m.path);
  const out = path.join(dir, "episode.mp4");
  await renderProject(
    restored,
    out,
    { height: "original", fps: 12, quality: 65, keyframeSeconds: 4 },
    { ffmpeg, ffprobe },
  );
  const pointer = require("../src/pointer");
  const plan = pointer.plan(restored);
  assert.deepEqual(plan, pointer.plan(cut));
  assert.deepEqual(
    pointer.at(plan, 28 - 1e-8, 320, 180),
    pointer.at(plan, 28, 320, 180),
  );
  for (const at of [1, 9, 29, 41]) {
    const [x, y] = pointer.at(plan, at, 320, 180);
    const { stdout } = await run(
      ffmpeg,
      [
        "-v",
        "error",
        "-ss",
        String(at),
        "-i",
        out,
        "-frames:v",
        "1",
        "-f",
        "rawvideo",
        "-pix_fmt",
        "rgb24",
        "-",
      ],
      { encoding: "buffer" },
    );
    let bright = 0;
    for (let j = y; j < y + 10; j++)
      for (let i = x; i < x + 8; i++)
        if (stdout[(320 * j + i) * 3 + 2] > 110) bright++;
    assert.ok(bright > 0, "Posizione mouse a " + at);
  }
  for (const [at, channel, white] of [
    [27.9, 0, true],
    [28, 1, false],
  ]) {
    const { stdout: rgb } = await run(
      ffmpeg,
      [
        "-v",
        "error",
        "-ss",
        String(at),
        "-i",
        out,
        "-frames:v",
        "1",
        "-f",
        "rawvideo",
        "-pix_fmt",
        "rgb24",
        "-",
      ],
      { encoding: "buffer" },
    );
    assert.ok(rgb[channel] > 180);
    assert.equal(rgb.at(-1) > 160, white);
  }
});

test("Un intervallo tra notizie elimina la parte coperta e conserva le sorgenti", () => {
  const p = T.empty();
  if (T.trackCount(p) < 2) T.addTrack(p);
  p.media = [
    {
      id: "a",
      name: "A",
      path: "a",
      kind: "audio",
      duration: 90,
      hasAudio: true,
    },
    {
      id: "f",
      name: "F",
      path: "f",
      kind: "image",
      duration: 10,
      width: 320,
      height: 180,
    },
  ];
  p.markers = [];
  p.news = [];
  for (let i = 0; i < 4; i++) {
    const r = { id: "story" + i, title: "Test " + i };
    p.news.push(r);
    const base = {
      story: r.id,
      start: i * 10,
      in: 0,
      out: 10,
      speed: 1,
      volume: 1,
    };
    p.clips.push(
      {
        ...base,
        id: "a" + i,
        track: 0,
        mediaId: "a",
        voiceNews: true,
        in: 3,
        out: 23,
        speed: 2,
      },
      { ...base, id: "f" + i, track: 1, mediaId: "f", newsOverlay: true },
    );
    N.capture(p, r);
    N.mark(p, r);
  }
  const q = N.cut(p, 7, 24);
  assert.deepEqual(
    q.clips.map((c) => [c.id, c.start, c.in, c.out]),
    [
      ["a0", 0, 3, 17],
      ["f0", 0, 0, 7],
      ["a2", 7, 11, 23],
      ["f2", 7, 0, 6],
      ["a3", 13, 3, 23],
      ["f3", 13, 0, 10],
    ],
  );
  assert.equal(q.news[1].excluded, true);
  assert.deepEqual(
    q.markers.map((m) => T.markerTime(q, m)),
    [0, 7, 13],
  );
  assert.equal(p.clips.length, 8);
  assert.throws(() => N.cut(p, 2, 1));
});
