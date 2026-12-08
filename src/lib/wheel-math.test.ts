import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  KISS_DEG,
  formatClock,
  pegOffsetLocal,
  pointerLocal,
  spinDelta,
  spinPlan,
  spinPlanForDuration,
  spinRestAngle,
  spinSample,
  winnerIndex,
  wheelSlicePath,
} from "./wheel-math.ts";

function angleForLocal(local: number) {
  return (90 - local + 360) % 360;
}

describe("wheelSlicePath", () => {
  it("draws a full disc for a single 360° slice", () => {
    const d = wheelSlicePath(0, 360);
    assert.match(d, /a198 198 0 1 1/);
    assert.equal(d.match(/a198 198/g)?.length, 2);
  });

  it("draws a wedge for partial slices", () => {
    const d = wheelSlicePath(0, 90);
    assert.match(d, /^M200 200 L/);
    assert.match(d, /A198 198 0 0 1/);
  });
});

describe("pegOffsetLocal", () => {
  it("returns negative values just before a peg", () => {
    const n = 8;
    const step = 360 / n;
    const peg = 3 * step;
    assert.ok(pegOffsetLocal(angleForLocal(peg - KISS_DEG), n) < 0);
  });
});

describe("winnerIndex pin boundaries", () => {
  it("keeps the current slice mid-segment", () => {
    const n = 8;
    const step = 360 / n;
    assert.equal(winnerIndex(angleForLocal(step * 2 + step * 0.4), n), 2);
  });

  it("selects the next slice when kissing a peg from below", () => {
    const n = 8;
    const step = 360 / n;
    const peg = 3 * step;
    const angle = angleForLocal(peg - KISS_DEG);
    assert.equal(winnerIndex(angle, n), 3);
    assert.ok(Math.abs(pegOffsetLocal(angle, n) + KISS_DEG) < 1e-6);
  });

  it("wraps to the first slice when kissing the zero-degree peg", () => {
    const n = 4;
    assert.equal(winnerIndex(angleForLocal(360 - 1), n), 0);
  });

  it("selects the slice that starts on an exact peg", () => {
    const n = 5;
    const step = 360 / n;
    assert.equal(winnerIndex(angleForLocal(step * 2), n), 2);
  });

  it("matches the displayed hot slice when resting just past a peg", () => {
    const n = 6;
    const step = 360 / n;
    const peg = 4 * step;
    assert.equal(winnerIndex(angleForLocal(peg + 0.35), n), 4);
  });

  it("picks the next name when the clicker covers the upcoming peg", () => {
    const n = 12;
    const step = 360 / n;
    const peg = 4 * step;
    assert.equal(winnerIndex(angleForLocal(peg - 3), n), 4);
  });
});

describe("winnerIndex pointer mapping", () => {
  it("maps pointerLocal back to the same index", () => {
    const n = 7;
    const step = 360 / n;
    for (let i = 0; i < n; i++) {
      const local = i * step + step * 0.35;
      const angle = angleForLocal(local);
      assert.ok(Math.abs(pointerLocal(angle) - local) < 1e-6);
      assert.equal(winnerIndex(angle, n), i);
    }
  });
});

describe("formatClock", () => {
  it("formats mm:ss with ceil and a floor of zero", () => {
    assert.equal(formatClock(0), "0:00");
    assert.equal(formatClock(-3), "0:00");
    assert.equal(formatClock(65), "1:05");
    assert.equal(formatClock(9.1), "0:10");
    assert.equal(formatClock(59.01), "1:00");
  });
});

describe("spinPlan basics", () => {
  it("returns several full turns plus a positive duration", () => {
    for (let i = 0; i < 20; i++) {
      const plan = spinPlan(10, i % 8, 8);
      assert.ok(plan.extra >= 3 * 360);
      assert.ok(plan.duration >= 2000);
      assert.ok(plan.duration <= 12000);
      assert.equal(typeof plan.crawl, "boolean");
      assert.ok(plan.overshoot >= 0);
      assert.ok(spinDelta(10, i % 8, 8) >= 3 * 360);
    }
  });

  it("spinPlanForDuration honours seconds and lands on the target slice", () => {
    for (let trial = 0; trial < 30; trial++) {
      const count = 3 + (trial % 6);
      const target = trial % count;
      const plan = spinPlanForDuration(12, target, count, 4);
      assert.equal(plan.duration, 4000);
      assert.ok(plan.extra >= 3 * 360);
      const rest = spinRestAngle(12, plan);
      assert.equal(winnerIndex(rest, count), target);
    }
  });

  it("samples from start toward start+extra", () => {
    const start = 40;
    const extra = 720;
    assert.equal(spinSample(0, start, extra, 0, false), start);
    assert.ok(spinSample(1, start, extra, 0, false) >= start + extra - 1e-6);
    assert.ok(spinSample(0.5, start, extra, 0, false) > start);
  });
});
