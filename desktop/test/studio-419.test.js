const test = require("node:test"),
  assert = require("node:assert/strict"),
  T = require("../src/model");
const clip = (id, start, duration, track) => ({
  id,
  start,
  in: 0,
  out: duration,
  track,
  speed: 1,
});
test("cross-track snap aligns all four edge combinations and releases outside the latch", () => {
  for (const scale of [6, 40, 200]) {
    const base = clip("base", 10, 20, 0),
      moving = clip("moving", 50, 4, 1);
    const origins = [{ c: moving, start: 50, track: 1 }];
    for (const start of [10, 30, 6, 26]) {
      const delta = start - 50 + 5 / scale;
      const result = T.snapMove([base, moving], origins, delta, 0, {
        enabled: true,
        scale,
      });
      assert.equal(result.delta, start - 50);
      assert.ok(result.latch);
      assert.equal(
        T.snapMove([base, moving], origins, delta, 0, { enabled: false, scale })
          .delta,
        delta,
      );
      assert.equal(
        T.snap([base, moving], origins, delta, 0, 16 / scale),
        start - 50,
      );
    }
    assert.equal(
      T.snapMove([base, moving], origins, 0, 0, { enabled: true, scale }).latch,
      null,
    );
  }
});
test("cross-track snap excludes moved members and never creates same-track overlap", () => {
  const base = clip("base", 10, 20, 0),
    moving = clip("moving", 50, 4, 1),
    blocker = clip("blocker", 10, 8, 1);
  const origins = [{ c: moving, start: 50, track: 1 }];
  const r = T.snapMove([base, moving, blocker], origins, -40.1, 0, {
    enabled: true,
    scale: 40,
  });
  assert.equal(r.latch, null);
  assert.equal(
    T.snapMove([moving], origins, 0.1, 0, { enabled: true, scale: 40 }).latch,
    null,
  );
});
