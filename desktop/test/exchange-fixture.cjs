const fs = require("node:fs/promises");
const path = require("node:path");
const { createWriteStream } = require("node:fs");
const { pipeline } = require("node:stream/promises");
const run = require("node:util").promisify(
  require("node:child_process").execFile,
);
const ffmpeg = require("ffmpeg-static");
const { ZipFile } = require("yazl");

async function writeZip(file, manifest, assets) {
  const zip = new ZipFile();
  if (manifest)
    zip.addBuffer(Buffer.from(JSON.stringify(manifest)), "timeline.json");
  for (const [name, value] of assets) zip.addBuffer(value, name);
  const done = pipeline(zip.outputStream, createWriteStream(file));
  zip.end();
  await done;
}

async function fixture(dir, interval = 50000) {
  const assets = new Map();
  const manifest = { schema: "akhbar-exchange-v1", tracks: [] };
  let offset = 0;
  for (const [index, title] of ["السيارات", "Seconda notizia"].entries()) {
    const folder = "0" + (index + 1) + "/";
    const duration = index ? 1200 : interval + 640;
    const track = {
      title,
      audio: folder + "audio.mp3",
      duration_ms: duration,
      offset_ms: offset,
      source: { name: "Fonte prova", url: null },
      frames: [],
    };
    offset += duration;
    manifest.tracks.push(track);
    const temp = path.join(dir, index + ".mp3");
    await run(ffmpeg, [
      "-v",
      "error",
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=" + (index ? 880 : 440) + ":sample_rate=48000",
      "-t",
      String(duration / 1000),
      temp,
    ]);
    assets.set(track.audio, await fs.readFile(temp));
    for (const [j, color] of (index ? ["blue"] : ["red", "lime"]).entries()) {
      const file = folder + "immagini/" + j + ".png";
      const { stdout } = await run(
        ffmpeg,
        [
          "-v",
          "error",
          "-f",
          "lavfi",
          "-i",
          "color=c=" + color + ":s=1920x1080",
          "-frames:v",
          "1",
          "-f",
          "image2pipe",
          "-vcodec",
          "png",
          "-",
        ],
        { encoding: "buffer" },
      );
      assets.set(file, stdout);
      track.frames.push({
        file,
        start_ms: j ? interval : 0,
        end_ms: !index && !j ? interval : duration,
        kind: j ? "illustration" : "screenshot",
      });
    }
  }
  const file = path.join(dir, "Notizie.zip");
  await writeZip(file, manifest, assets);
  return { manifest, assets, file };
}
module.exports = { fixture, writeZip };
