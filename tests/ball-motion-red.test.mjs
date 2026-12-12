import test from "node:test";
import assert from "node:assert/strict";
import { motionCandidates } from "../public/ball-motion.mjs";

test("reddish ball remains a candidate beside connected bright background clutter", () => {
  const w = 400,
    h = 400,
    bg = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) bg.set([60, 60, 60, 255], i * 4);
  const im = bg.slice();
  for (let y = 160; y < 180; y++)
    for (let x = 160; x < 180; x++)
      im.set([190, 100, 100, 255], (y * w + x) * 4);
  // The combined white/warm mask would join this long bright structure to
  // the ball and discard the combined object on maximum diameter.
  for (let y = 160; y < 180; y++)
    for (let x = 180; x < 340; x++)
      im.set([220, 220, 220, 255], (y * w + x) * 4);
  const found = motionCandidates(im, bg, w, h, [0, 0, 1, 1], w, h);
  const ball = found.find((b) => Math.hypot(b.x - 170, b.y - 170) < 1);
  assert.ok(
    ball,
    "whole reddish component survives, rather than a small fragment",
  );
  assert.equal(ball.w, 20);
  assert.equal(ball.h, 20);
  assert.ok(ball.color_evidence > 0.9);
  assert.equal(motionCandidates(bg, bg, w, h, [0, 0, 1, 1], w, h).length, 0);
});
