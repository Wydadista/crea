// Italian OCR runs in a local worker. Input is a bounded canvas snapshot, not
// a filename or URL supplied to Tesseract. Never persist the recognized text.
const path = require("node:path");
let worker,
  queue = Promise.resolve(),
  idle;
const unpack = (file) =>
  file.replace(/app\.asar([/\\])/, "app.asar.unpacked$1");

function lines(tsv, w, h) {
  const groups = new Map();
  for (const row of tsv.split("\n")) {
    const parts = row.split("\t");
    if (parts[0] !== "5") continue;
    const [x, y, width, height, confidence] = parts.slice(6, 11).map(Number);
    const word = parts[11] || "";
    if (confidence < 35 || height < 5 || width < 2 || !/\p{L}|\d/u.test(word))
      continue;
    const key = parts.slice(1, 5).join(".");
    if (!groups.has(key)) groups.set(key, []);
    const weight = /\d/.test(word)
      ? /[€%$]|\d[.,]\d/.test(word)
        ? 3
        : /\d{2}/.test(word)
          ? 2
          : 1
      : 0;
    groups
      .get(key)
      .push({
        x: x / w,
        y: y / h,
        r: (x + width) / w,
        b: (y + height) / h,
        weight,
      });
  }
  const out = [];
  for (const words of groups.values()) {
    const x = Math.min(...words.map((v) => v.x)),
      r = Math.max(...words.map((v) => v.r));
    const y = Math.min(...words.map((v) => v.y)),
      b = Math.max(...words.map((v) => v.b));
    const number = words.reduce((a, v) => (a.weight >= v.weight ? a : v));
    if (
      r - x < 0.045 ||
      b - y > 0.2 ||
      (words.length < 2 && !number.weight && r - x < 0.18)
    )
      continue;
    const line = { x, y, r, b, words: words.length };
    if (number.weight) line.number = (number.x + number.r) / 2;
    out.push(line);
  }
  return out.slice(0, 180);
}
async function read(bytes) {
  clearTimeout(idle);
  try {
    worker ||= await require("tesseract.js").createWorker("ita", 1, {
      workerPath: unpack(
        require.resolve("tesseract.js/src/worker-script/node/index.js"),
      ),
      langPath: unpack(
        path.join(
          require("@tesseract.js-data/ita").langPath,
          "..",
          "4.0.0_best_int",
        ),
      ),
      cacheMethod: "none",
      errorHandler: () => {},
    });
    const { data } = await worker.recognize(
      bytes,
      {},
      { tsv: true, text: false },
    );
    return lines(data.tsv, bytes.readUInt32BE(16), bytes.readUInt32BE(20));
  } finally {
    idle = setTimeout(() => {
      worker?.terminate();
      worker = null;
    }, 15000);
    idle.unref();
  }
}
module.exports = async (bytes) => {
  if (
    !(bytes instanceof Uint8Array) ||
    bytes.length < 32 ||
    bytes.length > 20 * 1024 * 1024
  )
    throw Error("Dimensioni immagine non valide");
  const png = Buffer.from(bytes);
  if (
    png.readUInt32BE(0) !== 0x89504e47 ||
    png.readUInt32BE(16) > 2000 ||
    png.readUInt32BE(20) > 2400
  )
    throw Error("Anteprima non valida");
  const job = queue.then(() => read(png));
  queue = job.catch(() => {});
  return job;
};
module.exports.stop = () => {
  clearTimeout(idle);
  worker?.terminate();
  worker = null;
};
