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
    const { file, assets } = await fixture(dir);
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
    page.setDefaultTimeout(5000);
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
    const folder = path.join(dir, "prova");
    await fs.mkdir(folder);
    const pic = assets.get("01/immagini/0.png");
    for (const name of [
      "foto10.png",
      "foto2.png",
      "titolo.png",
      "foto3.png",
      "voce.mp3",
    ])
      await fs.writeFile(
        path.join(folder, name),
        name.endsWith("mp3")
          ? assets.get("01/audio.mp3")
          : name === "foto3.png"
            ? "corrotta"
            : pic,
      );
    await choose(folder);
    await page.click("#railZip");
    await page.click('[aria-label="Importazione intelligente"]');
    await page.getByText("Importa cartella…", { exact: true }).click();
    const w = page.locator("dialog.smartNews[open]");
    await w.waitFor();
    console.log(await w.innerText());
    assert.equal(
      await w.locator(".smartGrid span").first().innerText(),
      "foto2.png",
    );
    assert.match(await w.innerText(), /foto3.png/);
    await w.locator('[title="Posticipa"]').first().click();
    await w.locator(".primary").click();
    await page.waitForTimeout(300);
    console.log(
      await page.evaluate(() => [
        project.clips.length,
        document.querySelector("dialog[open]")?.innerText,
        document.querySelector("#toast").innerText,
      ]),
    );
    assert.deepEqual(
      await page.evaluate(() => project.clips.map((c) => mediaOf(c).name)),
      ["voce.mp3", "foto10.png", "foto2.png", "titolo.png"],
    );
    await choose(path.join(folder, "foto2.png"));
    await page.evaluate(() => {
      selectIds([project.clips[0].id]);
      showContext(250, 150);
    });
    await page.click("#smartSpread");
    await w.locator(".primary").click();
    assert.equal(await page.evaluate(() => project.clips.length), 5);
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
