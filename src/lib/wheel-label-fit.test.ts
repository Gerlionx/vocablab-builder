import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  LABEL_MIN_FONT,
  estimateLabelEm,
  fitWheelLabel,
  labelRadialRoom,
} from "./wheel-label-fit.ts";
import { wheelSliceFontSize } from "./wheel-math.ts";

const NAMES = [
  "Al",
  "Mia",
  "Oliver",
  "Alexandra",
  "Maximilian",
  "Christopher",
  "Anastasia-Louise",
  "Bartholomew Smith",
  "Mohammed Abdullah",
  "Alexandra Constantinescu",
  "Wolfgang Amadeus Mozart-Williams",
];

describe("fitWheelLabel", () => {
  it("always keeps the whole name — never cuts or adds dots", () => {
    for (let n = 1; n <= 40; n++) {
      for (const name of NAMES) {
        const layout = fitWheelLabel(name, n, wheelSliceFontSize(n), estimateLabelEm, 5.5);
        assert.equal(layout.lines.join(" "), name, `n=${n} ${name}`);
        assert.ok(!layout.lines.some((l) => l.includes("…")), `n=${n} ${name}`);
      }
    }
  });

  it("fits every line inside its slice between the hub and the rim", () => {
    for (let n = 1; n <= 40; n++) {
      const maxFont = wheelSliceFontSize(n);
      for (const name of NAMES) {
        const layout = fitWheelLabel(name, n, maxFont, estimateLabelEm, 5.5);
        assert.ok(layout.fontSize <= maxFont, `n=${n} ${name}`);
        assert.ok(layout.fontSize >= LABEL_MIN_FONT, `n=${n} ${name}`);
        const room =
          layout.squeezeTo ?? labelRadialRoom(layout.fontSize, layout.lines.length, n, 2.75);
        for (const line of layout.lines) {
          const width = layout.squeezeTo ?? estimateLabelEm(line) * layout.fontSize;
          assert.ok(width <= room + 0.01, `n=${n} ${name}: ${width} > ${room}`);
        }
      }
    }
  });

  it("keeps short names at the full wheel font size", () => {
    const layout = fitWheelLabel("Mia", 8, wheelSliceFontSize(8), estimateLabelEm, 5.5);
    assert.deepEqual(layout.lines, ["Mia"]);
    assert.equal(layout.fontSize, wheelSliceFontSize(8));
  });

  it("splits a first and last name onto two lines when that reads bigger", () => {
    const name = "Alexandra Constantinescu";
    const layout = fitWheelLabel(name, 4, wheelSliceFontSize(4), estimateLabelEm, 5.5);
    assert.deepEqual(layout.lines, ["Alexandra", "Constantinescu"]);
    const single = fitWheelLabel(name.replace(" ", "-"), 4, 99, estimateLabelEm, 5.5);
    assert.ok(layout.fontSize > single.fontSize);
  });

  it("shows typical class names on a full class wheel without squeezing", () => {
    for (const name of ["Christopher", "Anastasia-Louise", "Mohammed Abdullah"]) {
      const layout = fitWheelLabel(name, 30, wheelSliceFontSize(30), estimateLabelEm, 4);
      assert.equal(layout.squeezeTo, undefined, name);
    }
  });
});
