const { _electron: electron } = require("playwright"),
  assert = require("node:assert/strict");
const fs = require("node:fs/promises"),
  path = require("node:path"),
  os = require("node:os");
const run = require("node:util").promisify(
  require("node:child_process").execFile,
);
const ffmpeg = require("ffmpeg-static"),
  ffprobe = require("ffprobe-static").path;
(async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "akhbar-ui-"));
  let app;
  const env = {
    ...process.env,
    XDG_CONFIG_HOME: path.join(dir, "config"),
    XDG_CACHE_HOME: path.join(dir, "cache"),
  };
  const launch = () =>
    electron.launch({
      args: [
        path.resolve(__dirname, ".."),
        "--no-sandbox",
        "--disable-gpu",
        "--disable-dev-shm-usage",
      ],
      env,
    });
  try {
    const video = path.join(dir, "source.mp4"),
      save = path.join(dir, "Prova.creastudio"),
      output = path.join(dir, "export.mp4");
    await run(ffmpeg, [
      "-v",
      "error",
      "-f",
      "lavfi",
      "-i",
      "testsrc2=s=320x180:r=12",
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=440:sample_rate=48000",
      "-t",
      "12",
      "-c:v",
      "libx264",
      "-threads",
      "2",
      "-c:a",
      "aac",
      video,
    ]);
    app = await launch();
    let page = await app.firstWindow();
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await app.evaluate(
      ({ dialog }, { video, save, output }) => {
        dialog.showOpenDialog = async () => ({
          canceled: false,
          filePaths: [video],
        });
        dialog.showSaveDialog = async (_w, o) => ({
          canceled: false,
          filePath: o.defaultPath.endsWith(".mp4") ? output : save,
        });
      },
      { video, save, output },
    );
    await page.evaluate(
      async (dir) => studio.setPreferences({ projects: dir, exports: dir }),
      path.join(dir, "projects"),
    );
    assert.equal(await page.title(), "AKhbar studio");
    assert.ok(await page.locator("#addText").isHidden());
    await page.locator("#railElements").click();
    assert.ok(await page.locator("#importBtn").isHidden());
    assert.ok(await page.locator("#addText").isVisible());
    await page.locator("#railMedia").click();
    await page.locator("#importBtn").click();
    await page.waitForFunction(() => project.media.length === 1);
    await page.click(".add-media");
    await page.waitForFunction(() => project.clips.length === 1);
    const before = await page.evaluate(() => {
      const c = project.clips[0];
      project.clips = Array.from({ length: 11 }, (_, i) => ({
        ...structuredClone(c),
        id: uid(),
        sourceInstanceId: c.id,
        start: i,
        in: i * 1.08,
        out: i * 1.08 + 1,
        volume: 0.7 + i * 0.01,
      }));
      render();
      selectIds(project.clips.map((c) => c.id));
      return structuredClone(project.clips);
    });
    await page.locator("#track0 .clip").first().click({ button: "right" });
    await page.click("#convertStory");
    await page.keyboard.press("Escape");
    assert.deepEqual(await page.evaluate(() => project.clips), before);
    await page.click("#makeStory");
    await page.keyboard.press("Escape");
    await page.locator("#track0 .clip").first().click({ button: "right" });
    await page.click("#convertStory");
    await page.fill("#storyName", "Servizio video");
    await page.keyboard.press("Enter");
    await page.locator(".zipCard.inUse").first().waitFor();
    const verify = async () => {
      const state = await page.evaluate(() => ({
        clips: project.clips.map(({ story, voiceNews, freeNews, ...c }) => c),
        joined: project.clips.every(
          (c) => c.story === project.news[0].id && c.voiceNews && !c.freeNews,
        ),
        title: project.news[0].title,
        count: project.news.length,
        media: project.media.map((m) => [m.kind, m.hasAudio]),
      }));
      assert.deepEqual(state.clips, before);
      assert.deepEqual(state.media, [["video", true]]);
      assert.equal(state.count, 1);
      assert.equal(state.title, "Servizio video");
      assert.ok(state.joined);
    };
    await verify();
    await page.click("#undoBtn");
    assert.deepEqual(await page.evaluate(() => project.clips), before);
    await page.click("#redoBtn");
    await verify();
    await page.evaluate(() => $("saveProject").click());
    await page.fill("#projectNameInput", "Servizio");
    await page.click("#projectNameDialog .primary");
    await page.waitForFunction(() => !saveBusy);
    const savedPath = await page.evaluate(
      async () => (await studio.projectInfo()).path,
    );
    assert.ok(savedPath);
    await app.evaluate(({ dialog }, file) => {
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [file],
      });
    }, savedPath);
    await page.evaluate(async () => applyOpened(await studio.openProject()));
    await verify();
    const reopened = await page.evaluate(() => structuredClone(project));
    await require("../src/render").renderProject(
      reopened,
      output,
      { height: "original", fps: 12, quality: 65, keyframeSeconds: 4 },
      { ffmpeg, ffprobe },
    );
    const { stdout } = await run(ffprobe, [
      "-v",
      "error",
      "-show_streams",
      "-of",
      "json",
      output,
    ]);
    const streams = JSON.parse(stdout).streams;
    for (const kind of ["video", "audio"]) {
      const stream = streams.find((s) => s.codec_type === kind);
      assert.ok(stream && Math.abs(Number(stream.duration) - 11) < 0.1);
    }
    const { stderr } = await run(ffmpeg, [
      "-i",
      output,
      "-vn",
      "-af",
      "volumedetect",
      "-f",
      "null",
      "-",
    ]);
    assert.ok(Number(stderr.match(/mean_volume: ([-.0-9]+) dB/)[1]) > -45);
    assert.deepEqual(errors, []);
    console.log(
      "11 clip video con audio · conversione, annulla, ripeti, salva, riapri ed esporta OK",
    );
  } finally {
    if (app) {
      const exited = app
        .waitForEvent("close", { timeout: 5000 })
        .catch(() => {});
      await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
      await exited;
    }
    await fs.rm(dir, { recursive: true, force: true, maxRetries: 3 });
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
