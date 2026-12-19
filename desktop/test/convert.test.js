const test = require("node:test");
const assert = require("node:assert/strict");
const T = require("../src/model");
const N = require("../src/news");

function recording(kind = "video", count = 1) {
  const p = T.empty();
  p.media.push({
    id: "m",
    name: "Screen",
    kind,
    path: "screen.mp4",
    duration: 90,
    hasAudio: true,
  });
  for (let i = count - 1; i >= 0; i--)
    p.clips.push({
      start: 5 + i * 3,
      in: i * 4,
      out: i * 4 + 3,
      volume: 0.75,
      speed: 1,
      track: 0,
      id: "s" + i,
      mediaId: "m",
      sourceInstanceId: "screen",
    });
  return p;
}
for (const kind of ["audio", "video"])
  test("Notizia da " + kind + " senza file aggiuntivi", () => {
    const p = recording(kind);
    const r = N.fromTimeline(p, ["s0"], " Notizia ");
    assert.equal(r.title, "Notizia");
    assert.equal(p.clips.length, 1);
    assert.equal(p.newsStart, 5);
    assert.equal(p.markers[0].time, 5);
    assert.equal(r.saved[0].start, 0);
    assert.equal(p.media.length, 1);
    assert.equal(p.clips[0].voiceNews, true);
    assert.throws(() => N.fromTimeline(p, ["s0"], "Doppione"));
    if (kind === "video")
      assert.deepEqual(
        N.check(p).filter(([at]) => at >= 5),
        [],
      );
    const q = N.cut(p, 6, 7);
    assert.deepEqual(
      q.clips.map((c) => [c.start, c.in, c.out, c.mediaId]),
      [
        [5, 0, 1, "m"],
        [6, 2, 3, "m"],
      ],
    );
  });
test("11 spezzoni con tagli e volumi, collegamenti, riapertura e ripristino", () => {
  const p = recording("video", 12);
  const chosen = p.clips.slice(1);
  chosen[1].groupId = chosen[0].groupId = "pair";
  chosen[3].volumePoints = [{ time: 29, value: 0.6 }];
  const original = structuredClone(p);
  const r = N.fromTimeline(
    p,
    chosen.slice(1).map((c) => c.id),
    "أخبار إيطاليا",
  );
  const q = T.validate(JSON.parse(JSON.stringify(p)));
  assert.equal(r.saved.length, 11);
  assert.equal(T.markerTime(q, q.markers[0]), 5);
  assert.equal(q.clips[0].story, undefined);
  for (const c of chosen) assert.equal(c.story, r.id);
  assert.deepEqual(
    p.clips.map(({ story, voiceNews, freeNews, ...c }) => c),
    original.clips,
  );
  const cut = N.cut(q, 7, 9);
  assert.equal(N.span(N.clips(cut, r)).d, 31);
  assert.equal(cut.clips[0].start, 38);
  q.clips = [];
  N.restore(q, q.news[0]);
  assert.equal(q.clips.length, 11);
  assert.equal(T.total(q.clips), 33);
});
test("Nessuna modifica se la selezione non è valida", () => {
  const p = recording("image");
  const original = structuredClone(p);
  assert.throws(() => N.fromTimeline(p, ["s0"], "Foto"));
  assert.throws(() => N.fromTimeline(p, [], "Vuoto"));
  assert.deepEqual(p, original);
});
