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
          filePaths: file ? [file] : [],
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
    assert.equal(await page.locator("#mediaList .media-card").count(), 5);
    assert.equal(await page.locator(".clip").count(), 5);
    assert.equal(await page.evaluate(() => isProjectDirty()), false);
    const saved = await page.evaluate(
      async () => (await studio.projectInfo()).path,
    );
    assert.equal(saved, path.join(projects, "Notizie", "Notizie.creastudio"));
    await fs.unlink(file);
    await menu("fileClose");
    await ready();
    await choose(saved);
    await menu("fileOpen");
    await ready();
    const snapshot = () => page.evaluate(() => JSON.stringify(project));
    const original = await snapshot();
    assert.equal(JSON.parse(original).clips.length, 5);
    await choose(null);
    await menu("fileImportExchange");
    await ready();
    assert.equal(await snapshot(), original);
    await choose(bad);
    await menu("fileImportExchange");
    await page.waitForSelector("#appDialog[open]");
    assert.match(await page.innerText("#appDialogMessage"), /timeline.json/);
    await page.click("#appDialogActions button");
    await ready();
    assert.equal(await snapshot(), original);
    await page.evaluate(() => {
      project.clips[0].volume = 0.5;
      changed(true);
    });
    await menu("fileImportExchange");
    await page.click('#appDialogActions button[data-choice="2"]');
    await ready();
    assert.equal(await page.evaluate(() => project.clips[0].volume), 0.5);
    assert.deepEqual(errors, []);
    console.log(
      "Electron: ZIP import, reopen without ZIP, cancel, invalid ZIP and unsaved work OK",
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
