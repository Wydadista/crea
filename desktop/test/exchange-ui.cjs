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
    // These fixtures deliberately append the same two stories several times.
    const confirmDuplicates = async (count) => {
      const button = page.locator("#appDialog[open]")
        .filter({ hasText: "Possibile doppione" })
        .locator('[data-choice="1"]');
      for (let i = 0; i < count; i++) await button.click();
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
    await confirmDuplicates(2);
    await page.waitForSelector("#appDialog[open]");
    assert.match(await page.innerText("#appDialogMessage"), /Incompleto.zip/);
    await page.click("#appDialogActions button");
    await ready();
    assert.equal(await page.evaluate(() => project.clips.length), 10);
    await page.keyboard.press("Control+z");
    assert.equal(await snapshot(), edited);

    await choose(copy);
    await menu("fileAppendExchange");
    await confirmDuplicates(2);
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
    await confirmDuplicates(4);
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
      if (count === 10) await confirmDuplicates(2);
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
    await choose(demo);
    await page.click("#railZip");
    await page.click("#zipPanel .import");
    await ready();
    assert.equal(await page.locator(".zipCard").count(), 6);
    await page.click("#zipExpand");
    assert.ok(
      await page.locator("#zipPanel").evaluate((n) => n.clientWidth > 350),
    );
    await page.click("#zipExpand");
    const options = async (idx = 0) =>
      page.locator(".zipCard > .newsMore").nth(idx).click();
    await options();
    await page
      .locator(".zipCard")
      .first()
      .getByText("▶ Anteprima", { exact: true })
      .click();
    await page.waitForFunction(
      () => document.querySelector(".newsDialog audio")?.readyState >= 1,
    );
    await page.locator(".newsDialog button").click();
    assert.equal(await page.evaluate(() => project.clips.length), 10);
    await page.getByText("Aggiungi tutte", { exact: true }).click();
    await confirmDuplicates(2);
    await page.waitForFunction(() => project.clips.length === 15);
    await page.getByText("Scaletta", { exact: true }).click();
    await page.getByText("Compatta", { exact: true }).first().click();
    await page.waitForFunction(
      () => document.querySelectorAll(".clip").length === 6,
    );
    await page.locator(".clip").first().dblclick();
    await page.waitForFunction(
      () => document.querySelectorAll(".clip").length > 6,
    );
    await page.getByText("Compatta", { exact: true }).first().click();
    await options();
    const initial = await page.evaluate(() => News.rows(project)[0].id);
    await page
      .locator(".zipCard")
      .first()
      .getByText("↓ Sposta giù", { exact: true })
      .click();
    await page.waitForFunction(
      (id) => News.rows(project)[1].id === id,
      initial,
    );
    await options();
    await page.locator(".zipCard").first().getByText("Escludi").click();
    await page.waitForFunction(() => News.rows(project).length === 5);
    await options(-1);
    await page.locator(".zipCard").getByText("Ripristina").click();
    await confirmDuplicates(1);
    await page.waitForFunction(() => News.rows(project).length === 6);
    await page.getByText("Espandi", { exact: true }).first().click();
    await page.click("#fitTracks");
    await page.waitForFunction(() =>
      project.trackHeights.every((h) => h < 100),
    );
    await page.evaluate(() => {
      const r = News.rows(project)[0];
      selectIds([News.clips(project, r).find((c) => c.voiceNews).id]);
      changeSpeed(0.5);
    });
    assert.equal(await page.evaluate(() => first().speed), 0.5);
    await page.click("#undoBtn");
    const presets = await page.evaluate(async () => {
      const stories = News.rows(project).slice(0, 2);
      return Promise.all(
        stories.map((r, i) =>
          studio.saveStinger(
            project,
            News.clips(project, r).map((c) => c.id),
            i ? "Normale" : "Lungo",
          ),
        ),
      );
    });
    await page.getByRole("button", { name: "Strumenti della puntata" }).click();
    await page.getByText("⚙ Regia automatica", { exact: true }).click();
    for (const [i, id] of presets.entries())
      await page
        .locator(".newsDialog select")
        .nth(i)
        .selectOption(id);
    await page.getByText("Applica alla scaletta").click();
    await page.waitForFunction(
      () => new Set(project.clips.filter(c => c.stingerId).map(c => c.stingerId)).size === 6,
    );
    assert.deepEqual(
      await page.evaluate(() => [
        ...new Map(
          project.clips
            .filter((c) => c.broadcast)
            .map((c) => [c.stingerId, c.broadcast]),
        ).values(),
      ]),
      ["long", "normal", "long", "normal", "long", "normal"],
    );
    await page.getByText("Inserisci stacchetti automatici", { exact: true }).click();
    const countBreaks = () => page.evaluate(() =>
      new Set(project.clips.filter(c => c.stingerId).map(c => c.stingerId)).size);
    assert.equal(await countBreaks(), 6);
    await page.evaluate(() => {
      document.activeElement.blur();
      selectIds([project.clips.find(c => c.stingerId).id]);
    });
    await page.keyboard.press("Delete");
    assert.equal(await countBreaks(), 5);
    await page.click("#undoBtn");
    assert.equal(await countBreaks(), 6);
    await page.getByRole("button", { name: "Strumenti della puntata" }).click();
    await page.getByText("Uniforma voce", { exact: true }).click();
    await page.waitForFunction(() => project.clips.some((c) => c.originalMix));
    await page.getByRole("button", { name: "Strumenti della puntata" }).click();
    await page.getByText("Ascolta originale", { exact: true }).click();
    await page.waitForFunction(() => !project.clips.some((c) => c.originalMix));
    await page.getByRole("button", { name: "Strumenti della puntata" }).click();
    await page.getByText("Controlla progetto", { exact: true }).first().click();
    await page.waitForFunction(() =>
      document.querySelector(".newsDialog p")?.textContent.includes("avvisi"),
    );
    await page.locator(".newsDialog button").first().click();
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
