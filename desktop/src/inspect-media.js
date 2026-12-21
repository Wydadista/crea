const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const { randomUUID } = require("node:crypto");
const { pathToFileURL } = require("node:url");
const path = require("node:path");

async function inspectMedia(ffprobe, file, format) {
  const { stdout } = await promisify(execFile)(
    ffprobe,
    [
      "-v",
      "error",
      ...(format ? ["-protocol_whitelist", "file", "-f", format] : []),
      "-show_streams",
      "-show_format",
      "-of",
      "json",
      file,
    ],
    {
      windowsHide: true,
      maxBuffer: 8 * 1024 * 1024,
      timeout: format ? 30000 : 0,
    },
  );
  const data = JSON.parse(stdout),
    video = data.streams.find(
      (s) =>
        s.codec_type === "video" && !(format && s.disposition?.attached_pic),
    );
  const image = /\.(png|jpe?g|webp|bmp)$/i.test(file);
  const kind = image ? "image" : video ? "video" : "audio";
  const duration = image ? 5 : Number(data.format.duration || video?.duration);
  if (!Number.isFinite(duration) || duration <= 0)
    throw Error("Durata non riconosciuta: " + path.basename(file));
  if (!video && !data.streams.some((s) => s.codec_type === "audio"))
    throw Error("File multimediale non supportato");
  // ZIP extraction and portable saves change file names. Compare audio content.
  let digest;
  if (kind === "audio") {
    const hash = require("node:crypto").createHash("sha256");
    for await (const chunk of require("node:fs").createReadStream(file)) hash.update(chunk);
    digest = hash.digest("hex");
  }
  return {
    ...(digest ? {digest} : {}),
    id: randomUUID(),
    path: file,
    url: pathToFileURL(file).href,
    name: path.basename(file),
    kind,
    duration,
    hasAudio: data.streams.some((s) => s.codec_type === "audio"),
    codec: video?.codec_name,
    codecProfile: video?.profile,
    pixelFormat: video?.pix_fmt,
    fileBitrate: Number(data.format.bit_rate || 0),
    fps: video?.avg_frame_rate,
    audioChannels: data.streams.find((s) => s.codec_type === "audio")?.channels,
    width: video?.width,
    height: video?.height,
  };
}
module.exports = { inspectMedia };
