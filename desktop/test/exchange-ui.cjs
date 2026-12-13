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
    assert.equal(await page.locator("#mediaList .media-card").count(), 5);
    assert.equal(await page.locator(".clip").count(), 5);
    assert.equal(await page.evaluate(() => isProjectDirty()), false);
    const saved = await page.evaluate(
      async () => (await studio.projectInfo()).path,
    );
    assert.equal(saved, path.join(projects, "Notizie", "Notizie.creastudio"));
    const copy = path.join(dir, "Secondo.zip");
    await fs.copyFile(file, copy);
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
    const edited = await snapshot();
    await choose(null);
    await menu("fileAppendExchange");
    await ready();
    assert.equal(await snapshot(), edited);
    await choose([copy, bad]);
    await menu("fileAppendExchange");
    await page.waitForSelector("#appDialog[open]");
    assert.match(await page.innerText("#appDialogMessage"), /Incompleto.zip/);
    await page.click("#appDialogActions button");
    await ready();
    assert.equal(await snapshot(), edited);

    await choose(copy);
    await menu("fileAppendExchange");
    await ready();
    assert.equal(await page.evaluate(() => time), 51.84);
    const firstAppend = await snapshot();
    const first = JSON.parse(firstAppend);
    assert.deepEqual(first.clips.slice(0, 5), JSON.parse(edited).clips);
    assert.equal(first.clips.length, 10);
    assert.equal(first.markers[2].time, 51.84);
    assert.equal(await page.evaluate(() => isProjectDirty()), true);
    assert.equal(
      await page.evaluate(async () => (await studio.projectInfo()).path),
      saved,
    );
    assert.equal(JSON.parse(await fs.readFile(saved)).clips.length, 5);
    await page.keyboard.press("Control+z");
    assert.equal(await snapshot(), edited);
    await page.keyboard.press("Control+Shift+z");
    assert.equal(await snapshot(), firstAppend);
    await fs.copyFile(copy, file);
    await choose([copy, file]);
    await menu("fileAppendExchange");
    await ready();
    const batch = JSON.parse(await snapshot());
    assert.equal(batch.clips.length, 20);
    assert.deepEqual(batch.clips.slice(0, 10), first.clips);
    await page.keyboard.press("Control+z");
    assert.equal(await snapshot(), firstAppend);
    await page.keyboard.press("Control+Shift+z");
    await menu("fileSave");
    await page.waitForFunction(() => !saveBusy && !isProjectDirty());
    await fs.unlink(copy);
    await fs.unlink(file);
    await menu("fileClose");
    await ready();
    await choose(saved);
    await menu("fileOpen");
    await ready();
    const reopened = JSON.parse(await snapshot());
    assert.deepEqual(reopened.clips, batch.clips);
    assert.deepEqual(reopened.markers, batch.markers);
    assert.equal(reopened.media.length, 20);
    assert.deepEqual(await page.evaluate(() => studio.recentProjects()), [
      saved,
    ]);
    // The same command also starts a montage in an untitled workspace.
    await menu("fileNew");
    await ready();
    const demo = path.resolve(__dirname, "../esempi/Prova-50s.zip");
    await choose(demo);
    for (const count of [5, 10]) {
      await menu("fileAppendExchange");
      await ready();
      assert.equal(await page.locator(".clip").count(), count);
      assert.equal(
        await page.evaluate(async () => (await studio.projectInfo()).path),
        null,
      );
    }
    assert.equal(await page.evaluate(() => time), 51.84);
    await page.keyboard.press("Control+s");
    await page.fill("#projectNameInput", "Puntata");
    await page.click('#projectNameDialog button[value="save"]');
    await page.waitForFunction(() => !saveBusy && !isProjectDirty());
    const fresh = path.join(projects, "Puntata", "Puntata.creastudio");
    const portable = JSON.parse(await fs.readFile(fresh, "utf8"));
    assert.equal(portable.clips.length, 10);
    for (const m of portable.media) {
      assert.ok(m.path.startsWith("Media/"));
      await fs.access(path.join(path.dirname(fresh), m.path));
    }
    await menu("fileClose");
    await ready();
    await fs.rm(path.join(projects, "Importazioni"), { recursive: true });
    await choose(fresh);
    await menu("fileOpen");
    await ready();
    assert.equal(await page.locator(".clip").count(), 10);
    assert.deepEqual(errors, []);
    console.log(
      "Electron: open, append, batch, undo/redo, cancel, invalid ZIP, retain edits and reopen without ZIP OK",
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
