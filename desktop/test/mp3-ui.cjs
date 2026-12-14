const { _electron } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("node:fs/promises"),
  path = require("node:path"),
  os = require("node:os");
(async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "akhbar-toolbar-"));
  let app;
  try {
    app = await _electron.launch({
      args: [
        path.resolve(__dirname, ".."),
        "--no-sandbox",
        "--disable-gpu",
        "--disable-dev-shm-usage",
      ],
      env: {
        ...process.env,
        DISPLAY: process.env.DISPLAY || ":99",
        XDG_CONFIG_HOME: path.join(dir, "config"),
        XDG_CACHE_HOME: path.join(dir, "cache"),
      },
    });
    const page = await app.firstWindow();
    page.setDefaultTimeout(12000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.waitForFunction(() => typeof recorderReady === "function");
    await page.evaluate(
      async (dir) => studio.setPreferences({ recordings: dir + "/recordings" }),
      dir,
    );
    await page.evaluate(async () => {
      window.fixtureAudio = new AudioContext();
      const osc = fixtureAudio.createOscillator(),
        dest = fixtureAudio.createMediaStreamDestination();
      osc.connect(dest);
      osc.start();
      await fixtureAudio.resume();
      const canvas = document.createElement("canvas");
      canvas.width = 320;
      canvas.height = 180;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "green";
      ctx.fillRect(0, 0, 320, 180);
      window.fixtureVideo = canvas.captureStream(10);
      window.fixtureInterval = setInterval(
        () => ctx.fillRect(0, 0, 320, 180),
        100,
      );
      Object.defineProperty(navigator.mediaDevices, "getDisplayMedia", {
        value: async () => {
          window.displayCalls++;
          return fixtureVideo.clone();
        },
      });
      Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
        value: async () => dest.stream.clone(),
      });
      Object.defineProperty(navigator.mediaDevices, "enumerateDevices", {
        value: async () => [
          {
            kind: "audioinput",
            deviceId: "default",
            groupId: "test",
            label: "Test microphone",
          },
        ],
      });
      await showRecording();
      $("recordFormat").value = "webm";
      $("recordFps").value = "10";
      $("recordHeight").value = "720";
      window.displayCalls = 0;
      $("microphone").checked = false;
      $("systemAudio").checked = true;
    });
    const toolbar = app.windows().find((w) => w.url().includes("toolbar.html"));
    assert.ok(toolbar);
    toolbar.setDefaultTimeout(12000);
    const idle = () =>
      toolbar.waitForFunction(
        () => !document.body.classList.contains("compact"),
      );
    async function toggle(active) {
      await toolbar.click("#mp3");
      await toolbar.waitForFunction(
        (active) =>
          document.querySelector("#mp3").getAttribute("aria-pressed") ===
          String(active),
        active,
      );
      assert.ok(
        await toolbar.evaluate(() => document.body.scrollWidth <= innerWidth),
      );
    }
    async function start() {
      await toolbar.click("#start");
      await page.waitForFunction(() => recorder?.state === "recording");
      await page.waitForTimeout(800);
    }
    async function stop(count) {
      await toolbar.click("#stop");
      await page.waitForFunction(
        (count) => !recorder && !finishing && project.media.length === count,
        count,
      );
      await idle();
      return page.evaluate(() => project.media.at(-1));
    }
    assert.equal(await toolbar.getAttribute("#mp3", "aria-pressed"), "false");
    await toggle(true);
    await start();
    assert.equal(
      await page.evaluate(() => recorder.stream.getVideoTracks().length),
      0,
    );
    assert.ok(await toolbar.isVisible("#audio-status"));
    await toolbar.click("#pause");
    await page.waitForFunction(() => recorder.state === "paused");
    await toolbar.click("#pause");
    await page.waitForFunction(() => recorder.state === "recording");
    await page.waitForTimeout(500);
    const audio = await stop(1);
    assert.equal(audio.kind, "audio");
    assert.equal(audio.recorded, true);
    assert.match(audio.name, /\.mp3$/);
    assert.equal(path.dirname(audio.path), path.join(dir, "recordings"));
    assert.equal(await page.locator("#mediaList .media-card").count(), 1);
    assert.equal(await page.evaluate(() => project.clips.length), 0);
    const run = require("node:util").promisify(
      require("node:child_process").execFile,
    );
    const { stdout } = await run(require("ffprobe-static").path, [
      "-v",
      "error",
      "-show_streams",
      "-of",
      "json",
      audio.path,
    ]);
    const streams = JSON.parse(stdout).streams;
    assert.deepEqual(
      streams.map((s) => s.codec_name),
      ["mp3"],
    );
    const { stdout: pcm } = await run(
      require("ffmpeg-static"),
      ["-v", "error", "-i", audio.path, "-ac", "1", "-f", "s16le", "-"],
      { encoding: "buffer" },
    );
    assert.ok(pcm.length > 48000 && pcm.some((x) => x !== 0));
    console.log("MP3", audio.name, audio.duration, streams[0].bit_rate);
    await start();
    await toolbar.click("#discard");
    await page.click('#appDialogActions button[data-choice="0"]');
    await page.waitForFunction(() => !recorder && !finishing);
    await idle();
    assert.deepEqual(await fs.readdir(path.dirname(audio.path)), [audio.name]);
    assert.equal(await page.evaluate(() => window.displayCalls), 0);
    await toggle(false);
    await start();
    assert.equal((await stop(2)).kind, "video");
    assert.equal(await page.evaluate(() => window.displayCalls), 1);
    await toggle(true);
    await toolbar.click("#close");
    await page.waitForFunction(() => !recorderOpen && !mp3Only);
    assert.deepEqual(errors, []);
    console.log(
      "PASS: MP3, microphone, pause/resume, discard, video and reset",
    );
  } finally {
    if (app) await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
    await fs.rm(dir, {
      recursive: true,
      force: true,
      maxRetries: 5,
      retryDelay: 100,
    });
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
