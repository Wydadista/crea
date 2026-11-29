const test = require("node:test"),
  assert = require("node:assert/strict");
const T = require("../src/model");
global.Timeline = T;
require("../src/playback");
test("floating point residue at an audio cut never reaches AudioBufferSourceNode.start", async () => {
  const calls = [],
    noop = () => {};
  const context = {
    currentTime: 0,
    destination: {},
    resume: async () => {},
    createAnalyser: () => ({ connect: noop }),
    createGain: () => ({ gain: { value: 1 }, connect: noop, disconnect: noop }),
    createBufferSource: () => ({
      connect: noop,
      disconnect: noop,
      stop: noop,
      start: (when, offset, duration) => {
        assert.ok(offset >= 0);
        calls.push({ offset, duration });
      },
    }),
  };
  const transport = new AudioTransport(noop, context),
    c = { id: "c", start: 0, in: 0, out: 1, volume: 1 };
  transport.segments = () => [
    { c, m: {}, page: 0, start: 0, stop: 1, offset: -3.55271e-15 },
  ];
  transport.buffer = async () => ({ duration: 1 });
  try {
    await transport.start({ clips: [c] }, 0);
    assert.equal(calls[0].offset, 0);
    assert.equal(calls[0].duration, 1);
  } finally {
    transport.stop();
  }
});
test("inserting above a target preserves all clip times, mute states, heights and speed home tracks", () => {
  const p = T.empty();
  T.addTrack(p);
  p.trackHeights = [100, 180];
  p.trackMuted = [false, true];
  p.clips = [
    { id: "a", track: 0, start: 7 },
    { id: "b", track: 1, start: 13, speedHomeTrack: 1 },
  ];
  T.insertTrack(p, 1);
  assert.deepEqual(
    p.clips.map((c) => [c.start, c.track]),
    [
      [7, 0],
      [13, 2],
    ],
  );
  assert.equal(p.clips[1].speedHomeTrack, 2);
  assert.deepEqual(p.trackMuted, [false, false, true]);
  assert.deepEqual(p.trackHeights, [100, 100, 180]);
});
test("deleting a track preserves other clip times, mute states and speed references", () => {
  const p = T.empty();
  T.addTrack(p);
  T.addTrack(p);
  p.trackHeights = [100, 120, 160];
  p.trackMuted = [true, false, true];
  p.clips = [
    { id: "a", track: 0, start: 7 },
    { id: "b", track: 1, start: 9 },
    { id: "c", track: 2, start: 13, speedHomeTrack: 2 },
    { id: "d", track: 0, start: 20, speedHomeTrack: 1 },
  ];
  T.removeTrack(p, 1);
  assert.equal(p.trackCount, 2);
  assert.deepEqual(
    p.clips.map((c) => [c.id, c.track, c.start]),
    [
      ["a", 0, 7],
      ["c", 1, 13],
      ["d", 0, 20],
    ],
  );
  assert.deepEqual(p.trackHeights, [100, 160]);
  assert.deepEqual(p.trackMuted, [true, true]);
  assert.equal(p.clips[1].speedHomeTrack, 1);
  assert.equal(p.clips[2].speedHomeTrack, undefined);
  assert.throws(() => T.removeTrack(p, 9));
  T.removeTrack(p, 1);
  T.removeTrack(p, 0);
  assert.equal(p.trackCount, 1);
  assert.deepEqual(p.clips, []);
  assert.deepEqual(p.trackHeights, [100]);
});

test("preview follows audible output after a cut even with a second queued", () => {
  const context = {
    currentTime: 102,
    getOutputTimestamp: () => ({ contextTime: 101 }),
  };
  const transport = new AudioTransport(null, context);
  Object.assign(transport, { running: true, position: 25, anchor: 101.5, end: 120 });
  assert.equal(transport.time(), 25);
  context.currentTime = 103;
  context.getOutputTimestamp = () => ({ contextTime: 102 });
  assert.equal(transport.time(), 25.5);
  transport.stop();
  assert.equal(transport.time(), 25.5);
});

test("held review playback maps audio pages, gain and the audible clock at 1×", async () => {
  const noop = () => {};
  const scheduled = [], ramps = [], reads = [];
  const context = {
    currentTime: 10,
    destination: {},
    resume: async () => {},
    createAnalyser: () => ({ connect: noop }),
    createGain: () => ({
      gain: { value: 1, setValueAtTime: noop, linearRampToValueAtTime: (value, at) => ramps.push({ value, at }) },
      connect: noop, disconnect: noop,
    }),
    createBufferSource: () => ({
      connect: noop, disconnect: noop, stop: noop,
      start: (when, offset, duration) => scheduled.push({ when, offset, duration }),
    }),
    getOutputTimestamp: () => ({ contextTime: context.currentTime }),
  };
  const transport = new AudioTransport(noop, context);
  transport.buffer = async (clip, _media, page) => {
    reads.push([clip.speed, page]);
    return { duration: 30 };
  };
  const p = {
    media: [{ id: "m", hasAudio: true }],
    clips: [{
      id: "c", mediaId: "m", track: 0, start: 0, in: 27.5, out: 40,
      speed: 2.5, volume: 1, volumePoints: [{ time: 28.75, value: 0.5 }],
    }],
  };
  try {
    await transport.start(p, 0.2, undefined, 0.4);
    assert.deepEqual(reads, [[1, 0], [1, 1]]);
    assert.equal(scheduled[0].offset, 28);
    assert.equal(scheduled[0].duration, 2);
    assert.equal(scheduled[1].offset, 0);
    assert.equal(scheduled[1].when, scheduled[0].when + 2);
    assert.equal(ramps[0].at, scheduled[0].when + 0.75);
    context.currentTime = transport.anchor + 1;
    assert.ok(Math.abs(transport.time() - 0.6) < 1e-9);
    transport.stop();
    await transport.start(p, 0.6);
    assert.equal(reads.at(-1)[0], 2.5);
    context.currentTime = transport.anchor + 1;
    assert.equal(transport.time(), 1.6);
    assert.equal(p.clips[0].speed, 2.5);
  } finally {
    transport.stop();
  }
});
