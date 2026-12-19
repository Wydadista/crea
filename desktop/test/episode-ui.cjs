const { _electron: electron } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const { fixture, writeZip } = require("./exchange-fixture.cjs");

(async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "akhbar-ui-zip-"));
  let app;
  try {
    const { file } = await fixture(dir);
    const projects = path.join(dir, "Progetti");
    const bad = path.join(dir, "Incompleto.zip");
    await writeZip(bad, null, []);
    app = await electron.launch({
      args: [
        path.resolve(__dirname, ".."),
        "--no-sandbox",
        "--disable-gpu",
        "--disable-dev-shm-usage",
      ],
      env: { ...process.env, XDG_CONFIG_HOME: dir, XDG_CACHE_HOME: dir },
    });
    const page = await app.firstWindow();
    const errors = [];
    page.on("pageerror", (e) => console.error(e.message));
    page.on("pageerror", (e) => errors.push(e.message));
    page.setDefaultTimeout(15000);
    await page.evaluate(
      (projects) => studio.setPreferences({ projects }),
      projects,
    );
    const choose = (file) =>
      app.evaluate(({ dialog }, file) => {
        dialog.showOpenDialog = async () => ({
          canceled: !file,
          filePaths: file ? [file].flat() : [],
        });
      }, file);
    const menu = async (id) => {
      await page.click("#fileMenu summary");
      await page.click("#" + id);
    };
    const ready = () =>
      page.waitForFunction(
        () => !transitionBusy && !document.querySelector("dialog[open]"),
      );
    await choose(file);
    await menu("fileImportExchange");
    await page.waitForFunction(() => project.clips.length === 5);
    await ready();
    await page.click("#mouseSettings");
    await page.selectOption("#pointerMode", "all");
    await page.check("#pointerSmart");
    await page.click("#pointerApply");
    await ready();
    await page.selectOption("#listenRate", "2.5");
    await page.evaluate(() => {
      seek(15);
      setZoom(48);
      play();
    });
    await page.waitForFunction(() => playing);
    const zoom = await page.evaluate(() => scale);
    await page.keyboard.press("F8");
    await page.waitForFunction(
      () => playing && previewRate === 1 && reviewSession,
    );
    assert.ok(
      await page.evaluate(
        () =>
          Math.abs(time - reviewSession.at + 5) < 1 &&
          scale > reviewSession.zoom,
      ),
    );
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => playing && previewRate === 2.5);
    await page.keyboard.press("F8");
    await page.waitForFunction(() => playing && previewRate === 1);
    await page.waitForFunction(() => $("timelineScroll").clientHeight > 30);
    const rect = await page.locator("#ruler").boundingBox();
    const x = await page.evaluate(
      () => Math.max(0, $("timelineScroll").scrollLeft / scale) + 1,
    );
    const from = rect.x + x * (await page.evaluate(() => scale));
    await page.mouse.move(from, rect.y + 10);
    await page.mouse.down();
    await page.mouse.move(from + 160, rect.y + 10);
    await page.mouse.up();
    const duration = await page.evaluate(
      () => Number($("rangeEnd").value) - Number($("rangeStart").value),
    );
    assert.ok(duration > 0);
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => playing && previewRate === 2.5);
    assert.equal(await page.evaluate(() => scale), zoom);
    const total = () => page.evaluate(() => Timeline.total(project.clips));
    assert.ok(Math.abs((await total()) - 51.84 + duration) < 0.001);
    await page.click("#undoBtn");
    assert.ok(Math.abs((await total()) - 51.84) < 0.001);
    await page.click("#redoBtn");
    assert.ok(Math.abs((await total()) - 51.84 + duration) < 0.001);
    assert.deepEqual(errors, []);
    console.log("Revisione, annullamento, ripetizione e cursore OK");
  } finally {
    if (app) {
      await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
    }
    await fs.rm(dir, { recursive: true, force: true, maxRetries: 5 });
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
