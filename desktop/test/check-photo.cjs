const { _electron: electron } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const { fixture } = require("./exchange-fixture.cjs");

(async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "akhbar-ui-zip-"));
  let app;
  try {
    const { file } = await fixture(dir);
    const projects = path.join(dir, "Progetti");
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
    assert.equal(await page.locator("#projectTitle").textContent(), "Notizie");
    assert.equal(await page.locator("#mediaList .media-card").count(), 0);
    await page.waitForTimeout(2500);
    const ids = await page.evaluate(() => {
      project.clips = project.clips.slice(0, 3);
      for (const c of project.clips) delete c.story;
      project.news = [];
      project.markers = [];
      project.clips[1].out = 4;
      project.clips[2].start = 4;
      project.clips[2].out = 3;
      project.clips[0].out = 10;
      fitTimeline = false;
      scale = 40;
      time = 0;
      render();
      return project.clips.map((c) => c.id);
    });
    const clip = (i) => page.locator('.clip[data-id="' + ids[i] + '"]');
    async function drag(i, dx) {
      await clip(i)
        .locator(".handle.right")
        .evaluate((e) => e.scrollIntoView({ block: "center" }));
      const b = await clip(i).locator(".handle.right").boundingBox();
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
      await page.mouse.down();
      await page.mouse.move(b.x + b.width / 2 + dx, b.y + b.height / 2, {
        steps: 5,
      });
      await page.mouse.up();
    }
    await drag(1, 40);
    assert.equal(await page.evaluate(() => project.clips[2].start), 5);
    await drag(2, 114);
    const end = () =>
      page.evaluate(
        () => project.clips[2].start + Timeline.duration(project.clips[2]),
      );
    assert.equal(await end(), 10);
    await page.keyboard.press("Control+z");
    assert.equal(await end(), 7);
    await clip(2).click({ button: "right" });
    await page.click('[data-action="photo-end"]');
    assert.equal(await end(), 10);
    assert.deepEqual(errors, []);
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
