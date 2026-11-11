const { _electron } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("node:fs/promises"),
  path = require("node:path"),
  os = require("node:os");
const run = require("node:util").promisify(
    require("node:child_process").execFile,
  ),
  ffmpeg = require("ffmpeg-static");
(async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "akhbar-419-"));
  let app;
  try {
    const picture = path.join(dir, "photo.png"),
      audio = path.join(dir, "audio.wav");
    await run(ffmpeg, [
      "-v",
      "error",
      "-f",
      "lavfi",
      "-i",
      "color=blue:s=160x90",
      "-frames:v",
      "1",
      picture,
    ]);
    await run(ffmpeg, [
      "-v",
      "error",
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=440:duration=3",
      audio,
    ]);
    app = await _electron.launch({
      args: [
        path.resolve(__dirname, ".."),
        "--no-sandbox",
        "--disable-gpu",
        "--disable-dev-shm-usage",
      ],
      env: {
        ...process.env,
        DISPLAY: ":99",
        XDG_CONFIG_HOME: path.join(dir, "config"),
        XDG_CACHE_HOME: path.join(dir, "cache"),
      },
    });
    const page = await app.firstWindow();
    page.setDefaultTimeout(12000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.waitForFunction(
      () =>
        typeof imported === "function" &&
        typeof applyPanels === "function" &&
        typeof renderTimeline === "function",
    );
    await page.evaluate(
      async (files) => {
        await imported(await studio.importPaths(files));
        window.testMedia = clone(project.media);
      },
      [picture, audio],
    );
    await page.locator("#previewPreparation").waitFor({ state: "hidden" });
    async function setup(count, kind = "image") {
      await page.evaluate(
        ({ count, kind }) => {
          const p = Timeline.empty();
          p.media = clone(testMedia);
          p.trackCount = count;
          p.trackHeights = Array(count).fill(80);
          p.trackMuted = Array(count).fill(false);
          const photo = p.media.find((m) => m.kind === "image"),
            sound = p.media.find((m) => m.kind === "audio");
          const c = (id, track, start, mediaId) => ({
            id,
            track,
            start,
            in: 0,
            out: 2,
            speed: 1,
            volume: 1,
            mediaId,
            sourceInstanceId: id,
          });
          p.clips = [{ ...c("base", 0, 10, photo.id), out: 5 }];
          if (count > 1) {
            const moving = c(
              "moving",
              1,
              12,
              kind === "audio" ? sound.id : photo.id,
            );
            if (kind === "annotation") {
              p.media.push({
                id: "text",
                kind: "annotation",
                name: "Text",
                path: "",
                duration: 30,
                hasAudio: false,
              });
              moving.mediaId = "text";
              moving.annotation = {
                type: "text",
                text: "Title",
                font: "Arial",
                size: 32,
                color: "#ffffff",
                background: "#000000",
                backgroundEnabled: false,
                x: 50,
                y: 50,
                length: 30,
                angle: 0,
                lineWidth: 4,
                animate: 0,
              };
            }
            p.clips.push(moving);
          }
          applyOpened(p);
          selection.clear();
          time = 0;
          scale = 40;
          fitTimeline = false;
          renderTimeline();
        },
        { count, kind },
      );
      await page.locator("#previewPreparation").waitFor({ state: "hidden" });
      await page.evaluate(() => {
        panelLayout.timeline = 450;
        applyPanels();
        renderTimeline();
      });
      await page.waitForFunction(
        () =>
          document
            .querySelector("#timeline .timeline-base-spacer")
            ?.getBoundingClientRect().height > 25,
      );
    }
    for (const count of [1, 2]) {
      await setup(count);
      const spacer = await page
          .locator("#timeline .timeline-base-spacer")
          .boundingBox(),
        row = await page.locator("#track0").boundingBox();
      await page.mouse.move(row.x + 9 * 40, spacer.y + spacer.height / 2);
      await page.mouse.down();
      await page.mouse.move(row.x + 16 * 40, row.y + row.height - 5, {
        steps: 8,
      });
      assert.equal(await page.locator("#marquee").isVisible(), true);
      await page.mouse.up();
      assert.deepEqual(
        (await page.evaluate(() => [...selection])).sort(),
        count === 1 ? ["base"] : ["base", "moving"],
      );
      assert.equal(await page.locator("#marquee").isVisible(), false);
    }
    for (const kind of ["image", "audio", "annotation"]) {
      await setup(2, kind);
      const box = await page.locator('.clip[data-id="moving"]').boundingBox();
      assert.ok(box);
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(
        box.x + box.width / 2 - 2 * 40 + 5,
        box.y + box.height / 2,
        { steps: 10 },
      );
      await page.mouse.up();
      const state = await page.evaluate(() => clone(project.clips));
      assert.equal(state.find((c) => c.id === "moving").start, 10, kind);
      assert.equal(state.find((c) => c.id === "moving").track, 1);
      assert.equal(state.find((c) => c.id === "base").start, 10);
      await page.evaluate(() => undo(history, future));
      assert.equal(
        await page.evaluate(
          () => project.clips.find((c) => c.id === "moving").start,
        ),
        12,
      );
      await page.evaluate(() => undo(future, history));
      assert.equal(
        await page.evaluate(
          () => project.clips.find((c) => c.id === "moving").start,
        ),
        10,
      );
    }
    assert.deepEqual(errors, []);
    console.log(
      "PASS: marquee from upper blank space with one/two tracks; photo, audio and text align across tracks, undo/redo",
    );
  } finally {
    if (app) {
      await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
      await app.close().catch(() => {});
    }
    await fs.rm(dir, { recursive: true, force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
