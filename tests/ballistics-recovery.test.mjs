import test from "node:test";
import assert from "node:assert/strict";
import {
  fitFlight,
  correctBallistics,
  BALL_METHOD,
} from "../public/ballistics.mjs";

const meta = { width: 640, height: 360, duration: 1.8 };
const shot = { id: 1, start: 0, drive: 0, release: 0, end: 1.8 };
const projected = (fit, t) => ({
  x: fit.x[0] + fit.x[1] * t,
  y: fit.y[0] + fit.y[1] * t + fit.y[2] * t * t,
});
const candidate = (p) => ({
  ...p,
  r: 6,
  color_evidence: 0.9,
  source: "motion_component",
});
function framesFor(path, { distractors = 0, gap = () => false } = {}) {
  return Array.from({ length: 55 }, (_, i) => {
    const t = i / 30;
    const background = Array.from({ length: distractors }, (_, j) => ({
      x: 20 + ((j * 83) % 600) + Math.sin(t * 3 + j),
      y: 275 + ((j * 23) % 65) + Math.cos(t * 4 + j),
      r: 5,
      color_evidence: j % 8 === 0 ? 0.8 : 0,
      source: "motion_component",
    }));
    const p = path(t);
    const observed = p && !gap(t) && p.y >= 0 && p.y <= 360;
    return {
      i,
      t,
      p: null,
      ball: null,
      ball_candidates: observed ? [...background, candidate(p)] : background,
      f: {},
    };
  });
}

test("recover a flight among 39 competing components without changing raw evidence", () => {
  const path = (t) =>
    t <= 1.2 ? { x: 550 - 300 * t, y: 220 - 600 * t + 500 * t * t } : null;
  const frames = framesFor(path, { distractors: 39, gap: (t) => t === 0.5 });
  const raw = structuredClone(frames.map((f) => f.ball_candidates));
  const data = { meta: { ...meta }, shots: [shot], frames };
  correctBallistics(data);
  const fit = data.ball_fits[0];
  assert.equal(fit.status, "fitted");
  assert.equal(fit.method, BALL_METHOD);
  assert.ok(fit.n_inliers >= 35);
  assert.ok(fit.start_s <= 0.04 && fit.end_s >= 1.16);
  assert.ok(
    Math.hypot(
      projected(fit, 0.7).x - path(0.7).x,
      projected(fit, 0.7).y - path(0.7).y,
    ) < 0.01,
  );
  assert.deepEqual(
    frames.map((f) => f.ball_candidates),
    raw,
  );
  assert.ok(frames.every((f) => f.ball_auto === null));
  assert.equal(frames[15].f.ball_correction_status, "interpolated");
  const first = structuredClone(data.ball_fits);
  correctBallistics(data);
  assert.deepEqual(data.ball_fits, first);
});

test("an offscreen apex does not turn unrelated visible components into an impact", () => {
  const path = (t) =>
    t <= 1.2 ? { x: 570 - 350 * t, y: 200 - 700 * t + 500 * t * t } : null;
  const frames = framesFor(path, { distractors: 39 });
  // The release pose supplies the same origin constraint used in an actual
  // pose-detected shot; visible background motion is otherwise ambiguous.
  for (const f of frames) {
    f.p = Array(33).fill(null);
    f.p[15] = [570 / meta.width, 200 / meta.height, 0, 1];
  }
  const fit = fitFlight(frames, shot, meta);
  assert.equal(fit.status, "fitted");
  assert.ok(fit.start_s <= 0.04);
  assert.ok(fit.end_s >= 1.06);
  assert.ok(fit.support.some((p) => p.t < 0.25));
  assert.ok(fit.support.some((p) => p.t > 1));
  assert.ok(projected(fit, 0.6).y < 0);
  assert.ok(Math.abs(projected(fit, 1).y - path(1).y) < 0.01);
});

test("small background drift and an unrelated late arc do not become a released shot", () => {
  const shallow = framesFor((t) => ({
    x: 100 + 40 * t,
    y: 200 - 20 * t + 20 * t * t,
  }));
  assert.notEqual(fitFlight(shallow, shot, meta).status, "fitted");
  const late = framesFor((t) =>
    t < 0.4
      ? null
      : {
          x: 550 - 300 * t,
          y: 220 - 600 * t + 500 * t * t,
        },
  );
  assert.notEqual(fitFlight(late, shot, meta).status, "fitted");
});

test("a post-contact rebound is not folded into the original flight", () => {
  const before = (t) => ({
    x: 550 - 300 * t,
    y: 220 - 600 * t + 500 * t * t,
  });
  const frames = framesFor(
    (t) =>
      t <= 1
        ? before(t)
        : {
            x: 250 + 150 * (t - 1),
            y: 120 - 150 * (t - 1) + 500 * (t - 1) ** 2,
          },
    { distractors: 12 },
  );
  const fit = fitFlight(frames, shot, meta);
  assert.equal(fit.status, "fitted");
  assert.ok(fit.end_s <= 1.034);
  assert.ok(fit.end_s >= 0.96);
  assert.ok(Math.abs(projected(fit, 0.7).y - before(0.7).y) < 1);
});
