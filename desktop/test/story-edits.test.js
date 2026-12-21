const test = require("node:test"),
  assert = require("node:assert/strict");
const T = require("../src/model"),
  N = require("../src/news"),
  E = require("../src/story-edits");
const P = require("../src/pointer"),
  A = require("../src/article");
const img = (id) => ({
  id,
  name: id + ".png",
  path: id + ".png",
  kind: "image",
  duration: 5,
  width: 1280,
  height: 720,
});
function story() {
  const p = T.empty();
  T.addTrack(p);
  T.addTrack(p);
  p.markers = [];
  p.news = [{ id: "news", title: "Akhbar" }];
  p.media = [
    { id: "a", name: "Voce", path: "a.wav", duration: 20, kind: "audio" },
    ...["1", "2", "3", "4", "5"].map(img),
  ];
  p.clips = p.media.map(({ id }, i) => ({
    id,
    mediaId: id,
    story: "news",
    track: i === 0 ? 0 : i <= 3 ? 1 : 2,
    start: [0, 0, 6, 12, 0, 12][i],
    in: 0,
    out: [20, 6, 6, 8, 12, 8][i],
    speed: 1,
    volume: 1,
    voiceNews: i === 0,
    newsOverlay: i > 3,
  }));
  N.mark(p, p.news[0]);
  N.capture(p, p.news[0]);
  return T.validate(p);
}
test("Sostituzione, inserimento multiplo e riempimento rispettano voce, titolo e confini del tema", () => {
  const p = story();
  const q = E.editPhoto(p, "1", "replace", [img("new")]).project;
  assert.equal(q.clips[1].mediaId, "new");
  assert.equal(q.clips[1].id, p.clips[1].id);
  const r = E.editPhoto(q, "2", "after", [img("more"), img("more2")]).project;
  const photos = (p) =>
    p.clips.filter((c) => c.track === 1).map((c) => [c.start, T.duration(c)]);
  assert.deepEqual(photos(r), [
    [0, 6],
    [6, 2],
    [8, 2],
    [10, 2],
    [12, 8],
  ]);
  assert.deepEqual(
    r.clips.filter((c) => c.track !== 1),
    p.clips.filter((c) => c.track !== 1),
  );
  assert.deepEqual(r.news[0].saved, r.clips);
  const s = E.editPhoto(r, "2", "fill").project;
  assert.deepEqual(photos(s), [
    [0, 8],
    [8, 2],
    [10, 2],
    [12, 8],
  ]);
  assert.throws(() => E.editPhoto(r, "3", "fill"), /tema/);
  assert.throws(() => E.editPhoto(r, "4", "replace", [img("extra")]));
  assert.deepEqual(
    photos(E.editPhoto(p, "1", "before", [img("before")]).project),
    [
      [0, 3],
      [3, 3],
      [6, 6],
      [12, 8],
    ],
  );
  assert.deepEqual(photos(E.editPhoto(p, "1", "fill").project), [
    [0, 12],
    [12, 8],
  ]);
  assert.equal(p.clips[1].mediaId, "1");
});
test("Il controllo distingue registrazioni rinominate, titoli simili e tratti diversi", () => {
  const a = {
    id: "a",
    title: "Novità oggi!",
    sources: [{ digest: "file", from: 0, to: 20 }],
  };
  const b = {
    id: "b",
    title: "altro",
    sources: [{ digest: "file", from: 4, to: 19 }],
  };
  assert.match(E.match(a, b), /registrazione/);
  b.sources[0].from = 20;
  b.sources[0].to = 30;
  assert.equal(E.match(a, b), null);
  b.title = " NOVITÀ  OGGI ";
  assert.match(E.match(a, b), /Titolo/);
});
test("Il mouse segue il testo, si ferma sulla cifra, evita la grafica e rispetta i tagli", () => {
  const p = story();
  const lines = [
    { x: 0.18, y: 0.23, r: 0.6, b: 0.28, words: 6, number: 0.35 },
    { x: 0.18, y: 0.32, r: 0.6, b: 0.37, words: 7 },
  ];
  const f = { lines };
  p.pointer = {
    mode: "screens",
    version: 2,
    seed: 10,
    speed: 1,
    highlight: true,
    pause: 0,
    analysis: {
      1: f,
      2: f,
      3: f,
      4: { box: { x: 0.65, y: 0.1, r: 0.99, b: 0.9 } },
      5: { box: { x: 0.65, y: 0.1, r: 0.99, b: 0.9 } },
    },
  };
  const route = P.plan(p),
    point = (t) => P.at(route, t, 1280, 720);
  assert.deepEqual(route, P.plan(JSON.parse(JSON.stringify(p))));
  const hold = route.find(
    (s) => s.line && Math.abs(s.x - 0.35) < 0.001 && s.end - s.t > 0.45,
  );
  assert.ok(hold);
  assert.ok(P.highlight(route, hold.t, 1280, 720));
  for (let t = 0; t < 20; t += 0.05) assert.ok(point(t)[0] < 0.65 * 1280);
  assert.deepEqual(point(5.99999999), point(6));
  const trimmed = P.plan(N.cut(p, 5, 7));
  assert.deepEqual(
    P.at(trimmed, 4.99999999, 1280, 720),
    P.at(trimmed, 5, 1280, 720),
  );
  assert.equal(P.at(trimmed, 18, 1280, 720), null);
  p.media.find((m) => m.id === "2").width = 280;
  const portrait = P.plan(p);
  assert.deepEqual(
    P.at(portrait, 5.99999999, 1280, 720),
    P.at(portrait, 6, 1280, 720),
  );
  p.pointer.analysis[1] = { arrow: true };
  assert.equal(P.at(P.plan(p), 2, 1280, 720), null);
});
test("Riconosce il contorno di una freccia bianca già nella schermata", () => {
  const frame = {
    width: 100,
    height: 100,
    data: new Uint8ClampedArray(40000).fill(255),
  };
  assert.equal(A.hasArrow(frame), false);
  const { pixels, size } = P.arrow({ size: 36 }, 1080);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const k = 4 * (j * size + i);
      if (pixels[k + 3])
        frame.data.set(pixels.slice(k, k + 4), 4 * ((10 + j) * 100 + 10 + i));
    }
  assert.ok(A.hasArrow(frame));
});

test("L'evidenziazione e il cursore nel file MP4 seguono la riga dell'anteprima", async (t) => {
  const fs = require("node:fs/promises"),
    path = require("node:path");
  const dir = await fs.mkdtemp(
    path.join(require("node:os").tmpdir(), "akhbar-mouse-"),
  );
  t.after(() => fs.rm(dir, { recursive: true, force: true, maxRetries: 3 }));
  const ffmpeg = require("ffmpeg-static"),
    ffprobe = require("ffprobe-static").path;
  const run = require("node:util").promisify(
    require("node:child_process").execFile,
  );
  const p = T.empty(),
    m = img("screen"),
    out = path.join(dir, "test.mp4");
  p.canvasSize = { width: 640, height: 360 };
  m.path = path.join(dir, "screen.png");
  await run(ffmpeg, [
    "-v",
    "error",
    "-f",
    "lavfi",
    "-i",
    "color=white:s=1280x720",
    "-frames:v",
    "1",
    "-threads",
    "1",
    m.path,
  ]);
  p.media = [m];
  p.clips = [
    {
      id: "c",
      mediaId: "screen",
      track: 0,
      start: 0,
      in: 0,
      out: 7,
      volume: 1,
      speed: 1,
    },
  ];
  const lines = [
    { x: 0.15, y: 0.25, r: 0.66, b: 0.33, words: 5, number: 0.35 },
    { x: 0.15, y: 0.5, r: 0.65, b: 0.58, words: 5 },
  ];
  p.pointer = {
    mode: "all",
    version: 2,
    highlight: true,
    size: 60,
    seed: 1,
    speed: 1,
    pause: 0,
    analysis: { screen: { lines } },
  };
  await require("../src/render").renderProject(
    p,
    out,
    { height: "original", fps: 12, quality: 65, keyframeSeconds: 4 },
    { ffmpeg, ffprobe },
  );
  const plan = P.plan(p, 12);
  const { stdout } = await run(
    ffmpeg,
    ["-v", "error", "-i", out, "-pix_fmt", "rgb24", "-f", "rawvideo", "-"],
    { encoding: "buffer", maxBuffer: 65e6 },
  );
  const states = new Set();
  for (let i = 0; i < 84; i++) {
    const t = i / 12,
      [x, y] = P.at(plan, t, 640, 360),
      box = P.highlight(plan, t, 640, 360);
    const blue = (x, y) => stdout[3 * ((i * 360 + y) * 640 + x) + 2];
    let ink = 0;
    for (let j = y; j < y + 18; j++)
      for (let k = x; k < x + 11; k++) if (blue(k, j) < 105) ink++;
    assert.ok(ink >= 2, "freccia al fotogramma " + i);
    states.add(box?.[1]);
    for (const row of [100, 190]) {
      const lit = !!box && row >= box[1] && row < box[1] + box[3];
      assert.equal(
        blue(118, row) < 228,
        lit,
        "riga " + row + " al fotogramma " + i,
      );
    }
  }
  assert.equal(states.size, 3);
});
