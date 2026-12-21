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
    const executablePath = process.env.AKHBAR_TEST_APP;
    app = await electron.launch({
      executablePath,
      args: [
        ...(executablePath ? [] : [path.resolve(__dirname, "..")]),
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
    page.setDefaultTimeout(30000);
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
    const snapshot = () => page.evaluate(() => JSON.stringify(project));
    const before = await snapshot();
    await choose(file);
    await menu("fileAppendExchange");
    await page.waitForSelector("#appDialog[open]");
    assert.match(await page.innerText("#appDialogMessage"), /timeline a/);
    await page.keyboard.press("Escape");
    await ready();
    assert.equal(await snapshot(), before);
    await choose(file);
    await menu("fileAppendExchange");
    await page.click('#appDialog[open] [data-choice="0"]');
    await page.click('#appDialog[open] [data-choice="1"]');
    await ready();
    assert.equal(await page.evaluate(() => News.rows(project).length), 3);
    assert.equal(
      await page.evaluate(
        () => News.span(News.clips(project, project.news.at(-1))).start,
      ),
      51.84,
    );
    await page.click("#undoBtn");
    assert.equal(await snapshot(), before);
    const article = path.join(dir, "Screenshot.png");
    const png = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 1280;
      canvas.height = 720;
      const g = canvas.getContext("2d");
      g.fillStyle = "white";
      g.fillRect(0, 0, 1280, 720);
      g.fillStyle = "black";
      g.font = "bold 40px Arial";
      g.fillText("Prezzi in Italia nel 2026", 100, 140);
      g.font = "30px Arial";
      g.fillText("Nel mese di marzo il costo dei prodotti", 100, 235);
      g.fillText("è aumentato del 25% in tutta la regione.", 100, 285);
      g.fillText("Sono coinvolte più di 350 famiglie.", 100, 335);
      return canvas.toDataURL().split(",")[1];
    });
    await fs.writeFile(article, Buffer.from(png, "base64"));
    await choose(article);
    await page.locator("#track1 .clip").first().click({ button: "right" });
    await page.click('[data-photo="replace"]');
    await page.waitForFunction(() =>
      project.media.some((m) => m.name === "Screenshot.png"),
    );
    assert.equal(await page.evaluate(() => project.clips.length), 5);
    await page.click("#mouseSettings");
    await page.selectOption("#pointerMode", "screens");
    await page.check("#pointerSmart");
    await page.check("#pointerHighlight");
    await page.click("#pointerApply");
    await ready();
    const p = await page.evaluate(() => structuredClone(project));
    const m = p.media.find((m) => m.name === "Screenshot.png");
    const features = p.pointer.analysis[m.id];

    assert.ok(
      features.lines.length >= 3 && features.lines.some((l) => l.number),
    );
    const shot = p.clips.find((c) => c.mediaId === m.id);
    const current = page.locator('[data-id="' + shot.id + '"]').first();
    await current.click({ button: "right" });
    await page.click('[data-photo="after"]');
    await page.waitForFunction(() => project.clips.length === 6);
    assert.ok(
      await page.evaluate(() =>
        project.pointer.analysis[first().mediaId]?.lines?.some((l) => l.number),
      ),
    );
    assert.equal(
      await page.evaluate(() => Timeline.total(project.clips)),
      51.84,
    );
    await current.click({ button: "right" });
    await page.click('[data-photo="fill"]');
    await page.waitForFunction(() => project.clips.length === 5);
    assert.equal(
      await page.evaluate(() => Timeline.total(project.clips)),
      51.84,
    );
    const state = () =>
      page.evaluate(() => ({
        clips: project.clips,
        pointer: project.pointer,
        positions: [0, 1, 2, 3, 4, 5].map((t) =>
          NaturalPointer.at(NaturalPointer.plan(project), t, 1280, 720),
        ),
      }));
    const edited = await state();
    await page.click("#undoBtn");
    assert.equal(await page.evaluate(() => project.clips.length), 6);
    await page.click("#redoBtn");
    assert.deepEqual(await state(), edited);
    await menu("fileSave");
    await page.waitForFunction(() => !saveBusy && !isProjectDirty());
    const pathToProject = await page.evaluate(
      async () => (await studio.projectInfo()).path,
    );
    await menu("fileClose");
    await ready();
    await fs.unlink(article);
    await choose(pathToProject);
    await menu("fileOpen");
    await ready();
    assert.deepEqual(await state(), edited);
    assert.deepEqual(errors, []);
    console.log("Foto, doppioni e OCR verificati");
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
