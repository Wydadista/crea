const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const run = require("node:util").promisify(require("node:child_process").execFile);
const ffmpeg = require("ffmpeg-static");
const ffprobe = require("ffprobe-static").path;
const { voiceMatchGain, matchVoiceSelection } = require("../src/audio");
const { renderProject } = require("../src/render");
const T = require("../src/model");

test("voice matching lowers the louder replacement without changing neighboring audio in export", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "akhbar-match-"));
  try {
    const p = T.empty();
    p.canvasSize = { width: 160, height: 90 };
    for (const [index, volume] of [0.15, 0.6, 0.15].entries()) {
      const file = path.join(dir, index + ".wav");
      await run(ffmpeg, [
        "-v", "error", "-f", "lavfi", "-i", "sine=f=660:r=48000:d=2",
        "-af", `volume=${volume}`, file,
      ]);
      p.media.push({
        id: "m" + index, name: "Voice " + index, kind: "audio",
        path: file, duration: 2, audioChannels: 1, hasAudio: true,
      });
      p.clips.push({
        id: "c" + index, mediaId: "m" + index, start: index * 2,
        track: 0, in: 0, out: 2, speed: 1, volume: 1, mono: true,
      });
    }
    const ranges = p.clips.map((clip, i) => ({
      clip, media: p.media[i], from: 0, to: 2,
    }));
    const db = await voiceMatchGain(ranges[1], [ranges[0], ranges[2]], ffmpeg);
    assert.ok(Math.abs(db + 12.04) < 0.2, `measured ${db} dB`);
    assert.equal(await voiceMatchGain(ranges[0], [ranges[1]], ffmpeg), 0);
    assert.equal(await voiceMatchGain(ranges[0], [ranges[2]], ffmpeg), 0);
    const rangesWithEffects = ranges.map((item) => ({
      ...item, clip: { ...item.clip, voice: { noise: 1, level: 0 } },
    }));
    const [normal, loud, other] = rangesWithEffects;
    const jobs = [
      { target: normal, references: [loud, other] },
      { target: loud, references: [normal, other] },
      { target: other, references: [normal, loud] },
    ];
    assert.deepEqual(await matchVoiceSelection(jobs, ffmpeg), [{ id: "c1", db }]);
    assert.deepEqual(await matchVoiceSelection([
      { target: loud, references: [normal, loud] },
      { target: normal, references: [loud, loud] },
      { target: other, references: [normal] },
    ], ffmpeg), []);
    const settings = { height: "original", fps: 10, quality: 80 };
    const before = path.join(dir, "before.mp4"), after = path.join(dir, "after.mp4");
    await renderProject(p, before, settings, { ffmpeg, ffprobe });
    p.clips[1].volume *= 10 ** (db / 20);
    await renderProject(p, after, settings, { ffmpeg, ffprobe });
    async function levels(file) {
      const { stdout } = await run(ffmpeg, [
        "-v", "error", "-i", file, "-vn", "-ac", "1", "-ar", "48000",
        "-f", "f32le", "pipe:1",
      ], { encoding: "buffer", maxBuffer: 2 * 1024 * 1024 });
      return [0.5, 2.5, 4.5].map((at) => {
        let squares = 0;
        for (let sample = 0; sample < 24000; sample++) {
          const value = stdout.readFloatLE((at * 48000 + sample) * 4);
          squares += value * value;
        }
        return 20 * Math.log10(Math.sqrt(squares / 24000));
      });
    }
    const original = await levels(before);
    const matched = await levels(after);
    assert.ok(original[1] - original[0] > 11);
    assert.ok(Math.abs(matched[1] - matched[0]) < 0.5);
    assert.ok(Math.abs(matched[0] - original[0]) < 0.1);
    assert.ok(Math.abs(matched[2] - original[2]) < 0.1);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
