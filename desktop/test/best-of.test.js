const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { BestOf } = require("../src/best-of");
const T = require("../src/model");
const N = require("../src/news");

test("Best Of keeps edited audio and graphics after original removal", async (t) => {
  const root = await fs.mkdtemp(
    path.join(require("node:os").tmpdir(), "best-"),
  );
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const store = new BestOf(path.join(root, "archive"), "ffmpeg");
  const project = T.empty(),
    row = { id: "story", title: "أخبار" };
  project.news = [row];
  T.addTrack(project);
  const wav = path.join(root, "voice.wav");
  const real =
    !require("node:child_process").spawnSync("ffmpeg", ["-version"]).status &&
    require("node:child_process").spawnSync("ffmpeg", [
      "-v",
      "error",
      "-f",
      "lavfi",
      "-i",
      "sine=d=6",
      wav,
    ]).status === 0;
  if (!real) await fs.writeFile(wav, "source");
  for (const [track, kind] of ["audio", "image"].entries()) {
    const file = track ? path.join(root, "photo.png") : wav;
    if (track) await fs.writeFile(file, "photo");
    project.media.push({
      id: kind,
      name: kind,
      path: file,
      kind,
      duration: 6,
      hasAudio: !track,
    });
    project.clips.push({
      id: kind,
      mediaId: kind,
      story: row.id,
      start: 10,
      track,
      in: 0,
      out: 6,
      speed: 2,
      volume: 1,
      voiceNews: !track,
    });
  }
  N.capture(project, row);
  const data = { story: row.id, project, episode: "Puntata", flag: "star" };
  await store.run("save", data);
  const all = await store.run("save", { ...data, flag: "heart" });
  assert.equal(all.length, 1);
  assert.ok(all[0].star && all[0].heart);
  const [part] = await store.run("save", {
    ...data,
    flag: "heart",
    range: [11, 12],
  });
  for (const m of project.media) await fs.unlink(m.path);
  const ids = [part.id, all[0].id, part.id];
  const p = await store.run("compose", { ids });
  assert.equal(T.total(p.clips), 5);
  assert.equal(p.clips[0].in, 2);
  assert.equal(p.clips[0].out, 4);
  assert.equal(N.rows(p).length, 3);
  assert.equal(p.news[0].title, row.title);
  if (real)
    assert.match(await store.run("preview", { id: part.id }), /preview.mp3$/);
  await store.run("used", { ids: [part.id], name: "Best Of 2026" });
  assert.equal((await store.run("list"))[0].uses.length, 1);
});
