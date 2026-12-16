const test = require("node:test"),
  assert = require("node:assert/strict"),
  T = require("../src/model"),
  N = require("../src/news");
function make(count = 3) {
  const p = T.empty();
  T.addTrack(p);
  p.news = [];
  p.markers = [];
  for (let i = 0; i < count; i++) {
    const r = { id: "n" + i, title: i ? "Notizia " + i : "أخبار" };
    p.news.push(r);
    for (const [kind, start, d] of [
      ["audio", 0, 10],
      ["image", 0, 3],
      ["image", 3, 7],
    ]) {
      const id = r.id + kind + start;
      p.media.push({ id, kind, name: id, path: id, duration: 10 });
      p.clips.push({
        id,
        mediaId: id,
        story: r.id,
        voiceNews: kind === "audio",
        track: kind === "audio" ? 0 : 1,
        start: i * 10 + start,
        in: 0,
        out: d,
        volume: 1,
        speed: 1,
      });
    }
    N.capture(p, r);
  }
  return p;
}
function stinger(p, k, d) {
  const base = make(1);
  for (const c of base.clips) {
    delete c.story;
    delete c.voiceNews;
    c.start *= d / 10;
    c.out *= d / 10;
    if (!c.track) c.out += 0.25;
  }
  N.assign(
    p,
    k,
    T.makeStinger(
      base,
      base.clips.map((c) => c.id),
      k,
    ),
  );
}
for (const count of [1, 2, 3, 4, 10])
  test("alternanza e chiusura normale · " + count, () => {
    const p = make(count);
    stinger(p, "long", 2);
    stinger(p, "normal", 1);
    N.schedule(p);
    assert.deepEqual(
      p.clips
        .filter((c) => c.broadcast && c.in === 0 && c.out % 1 === 0.25)
        .map((c) => c.broadcast),
      Array.from({ length: count }, (_, i) =>
        i === count - 1 || i % 2 ? "normal" : "long",
      ),
    );
    assert.ok(T.canPlace([], p.clips));
    T.validate(p);
    const t = T.total(p.clips);
    N.schedule(p);
    assert.equal(T.total(p.clips), t);
  });
test("riordino, capitoli, reinserimento, titolo e adattamento", () => {
  const p = make(10),
    a = N.rows(p);
  a.splice(1, 0, a.splice(7, 1)[0]);
  N.schedule(p, a);
  assert.equal(N.rows(p)[1].id, "n7");
  assert.match(N.chapters(p), /^00:00 أخبار\n00:10 Notizia 7/);
  const r = a[1];
  N.title(p, r);
  N.fit(p, r, "even");
  assert.deepEqual(
    N.clips(p, r).map((c) => c.out),
    [10, 5, 5, 10],
  );
  N.capture(p, r);
  p.clips = p.clips.filter((c) => c.story !== r.id);
  N.schedule(p);
  assert.equal(T.total(p.clips), 90);
  N.restore(p, r);
  N.schedule(p);
  T.validate(p);
  assert.equal(N.clips(p, r).length, 4);
  assert.deepEqual(N.check(p), []);
  p.clips = p.clips.filter((c) => c.id !== "n7image0");
  assert.ok(N.check(p).some(([, x]) => x.includes("senza immagini")));
});
test("terzo manuale, sigle, logo e musica con attenuazione", () => {
  const p = make();
  for (const k of ["intro", "extra", "normal", "outro"]) stinger(p, k, 1);
  p.news[0].after = "extra";
  p.show.music = "n0audio0";
  p.show.logo = "n0image0";
  N.schedule(p);
  T.validate(p);
  assert.ok(T.canPlace([], p.clips));
  assert.ok(p.clips.some((c) => c.broadcast === "extra"));
  assert.ok(
    p.clips.some(
      (c) =>
        c.broadcast === "music" && c.volumePoints.some((v) => v.value === 0.07),
    ),
  );
  assert.equal(
    p.clips.find((c) => c.broadcast === "logo").out,
    T.total(p.clips),
  );
});
test("taglio della voce ridistribuisce le foto solo se richiesto", () => {
  const p = make(2);
  p.news[0].fit = "ratio";
  const old = structuredClone(p);
  p.clips[0].out = 5;
  N.adapt(p, old);
  assert.equal(p.clips[1].out, 1.5);
  assert.equal(p.clips[2].out, 3.5);
  assert.equal(p.clips[3].start, 5);
});

test("cambio velocità e ripristino su scaletta piena con titolo e separatori", () => {
  const p = make(3);
  N.title(p, p.news[0]);
  stinger(p, "long", 2);
  stinger(p, "normal", 1);
  N.schedule(p);
  const ids = ["n0audio0"];
  const slow = N.retime(p, ids, 0.5);
  assert.equal(N.span(N.clips(slow, slow.news[1])).start, 22);
  assert.deepEqual(
    N.clips(slow, slow.news[0]).map((c) => T.duration(c)),
    [20, 6, 14, 20],
  );
  const restored = N.retime(slow, ids, null);
  assert.equal(T.total(restored.clips), T.total(p.clips));
  assert.ok(T.canPlace([], restored.clips));
});
test("riallineamento trova spazio e mantiene fisse le clip esterne", () => {
  const p = make(2);
  const fixed = { ...p.clips[1], id: "fixed", start: 20, story: undefined };
  p.clips.push(fixed);
  N.schedule(p, N.rows(p), 5);
  assert.equal(fixed.start, 20);
  assert.equal(fixed.track, 1);
  assert.equal(p.clips[4].track, p.clips[5].track);
  assert.notEqual(p.clips[4].track, 1);
  assert.ok(T.canPlace([], p.clips));
  T.validate(p);
});

test("photo seam preserves outer bounds and audio", () => {
  const p = make(1);
  const [audio, a, b] = p.clips;
  for (const [clip, side] of [
    [a, "right"],
    [b, "left"],
  ]) {
    const [l, r] = T.photoEdge(p, clip, side, 1, 50).changes;
    assert.equal(T.duration(l), 4);
    assert.equal(r.start, 4);
    assert.equal(r.start + T.duration(r), 10);
    T.validate({ ...p, clips: [audio, l, r] });
  }
});
test("manual photo snaps in pixels, Alt bypasses, finish respects occupancy", () => {
  const p = make(1);
  for (const c of p.clips) delete c.story;
  const [, a, b] = p.clips;
  assert.equal(T.photoEdge(p, b, "right", -0.5, 10).target, 10);
  assert.equal(T.photoEdge(p, b, "right", -0.5, 50).target, null);
  assert.equal(T.photoEdge(p, b, "right", -0.5, 10, true).target, null);
  b.out = 2;
  assert.equal(
    T.photoEdge(p, b, "right", 0, 50, false, true).changes[0].out,
    7,
  );
  assert.throws(() => T.photoEdge(p, a, "right", 0, 50, false, true));
});

test("smart import, title and natural duration survive removal and restore", () => {
  const p = T.empty();
  const m = (id, kind = "image") => ({
    id,
    kind,
    name: id,
    path: id,
    duration: 10,
  });
  const v = N.compose(p, {
    audio: m("a", "audio"),
    photos: [m("p"), m("q")],
    overlay: m("t"),
    title: "Notizia",
  });
  T.validate(p);
  assert.deepEqual(
    p.clips.map((c) => [c.start, c.out, c.track]),
    [
      [0, 10, 0],
      [0, 5, 1],
      [5, 5, 1],
      [0, 10, 2],
    ],
  );
  p.clips = [];
  N.restore(p, p.news[0]);
  T.validate(p);
  assert.equal(p.clips[0].id, v.id);
});
test("spread on trimmed voice avoids occupied tracks", () => {
  const p = make(1);
  const v = p.clips[0];
  v.in = 2;
  v.speed = 2;
  N.compose(p, {
    source: v.id,
    photos: [
      { id: "new", kind: "image", name: "new", path: "new", duration: 5 },
    ],
    title: "Test",
    linked: false,
  });
  assert.equal(p.clips.at(-1).out, 4);
  assert.equal(p.clips.at(-1).track, 2);
  assert.equal(p.news.length, 1);
  T.validate(p);
});

test("Titoli e quattro video, chiusura normale ripetuta e niente code sulla voce", () => {
  const p = make(5);
  stinger(p, "long", 2);
  stinger(p, "normal", 1);
  p.show.simple = true;
  for (let pass = 0; pass < 2; pass++) {
    N.schedule(p);
    const audio = p.clips.filter(c => c.stingerId && !c.track);
    assert.deepEqual(audio.map(c => c.broadcast), ["long","normal","long","normal","normal"]);
    assert.deepEqual(audio.map(c => c.start), [10,22,33,45,56]);
    assert.equal(T.total(p.clips), 57);
    for (const c of audio) assert.equal(T.duration(c), p.show[c.broadcast].duration);
  }
  const first = p.clips.find(c => c.stingerId && c.track);
  const shorter = N.editBreak(p, first.id, -1);
  const later = shorter.clips.filter(c => c.breakOwner === "n2");
  assert.equal(Math.min(...later.map(c => c.start)), 32);
  assert.equal(later.find(c => !c.track).start, 32);
  assert.equal(T.total(shorter.clips), 56);
  const q = N.editBreak(shorter, later.find(c => !c.track).id);
  assert.equal(T.total(q.clips), 54);
  N.schedule(q);
  assert.equal(T.total(q.clips), 54);
  assert.ok(!q.clips.some(c => c.breakOwner === "n2"));
  assert.equal(q.clips.find(c => c.breakOwner === "n3" && !c.track).start, 42);
  const last = q.clips.find(c => c.breakOwner === "n4");
  const final = N.editBreak(q, last.id);
  N.schedule(final);
  assert.equal(T.total(final.clips), 53);
  assert.equal(T.total(p.clips), 57);
});
