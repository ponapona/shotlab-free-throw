import test from "node:test";
import assert from "node:assert/strict";
import {
  six,
  measure,
  keys,
  extraHand,
  wristRatio,
  wave,
} from "../public/form.mjs";
import {
  prepare,
  tables,
  unpack,
  pack,
  checkDatasets,
} from "../public/study.mjs";
import { csv } from "../public/engine.mjs";
import { refineThrows } from "../public/throw-timing.mjs";
const fixture = (k = 0) =>
  prepare({
    schema: "shotlab/1.0",
    meta: {
      player_id: "P" + Math.floor(k / 2),
      session_id: "S" + (k % 2),
      experience: k < 4 ? "beginner" : "experienced",
      shooting_hand: "right",
      goal_side: "right",
      source_sha256: "mock" + k,
      duration: 30,
      width: 1000,
      height: 600,
    },
    shots: Array.from({ length: 10 }, (_, i) => ({
      id: i + 1,
      start: i * 3,
      drive: i * 3 + 0.6,
      release: i * 3 + 1,
      end: i * 3 + 2,
      outcome: i === 0 ? null : i % 2,
      timing_reviewed: i > 0,
    })),
    frames: Array.from({ length: 900 }, (_, i) => ({ i, t: i / 30, p: null })),
  });
test("100 unique trial rows, 5 form measurements, no scores, outcome remains nullable", () => {
  const all = Array.from({ length: 10 }, (_, i) => fixture(i));
  const s = tables(all);
  assert.equal(s.features.length, 100);
  assert.equal(
    new Set(s.features.map((r) => [r.player_id, r.set_id, r.shot_id].join("/")))
      .size,
    100,
  );
  assert.deepEqual(Object.keys(s.features[0]), [
    "player_id",
    "set_id",
    "shot_id",
    "experience",
    "shooting_hand",
    "success",
    "release_s",
    "knee_min_deg",
    "trunk_deg",
    "elbow_max_deg",
    "wrist_height_ratio",
    "lag_ms",
    "release_checked",
    "quality_note",
  ]);
  assert.equal(s.features[0].success, null);
  assert.equal(s.features[1].success, 1);
  assert.equal(s.features[2].success, 0);
  assert.equal(s.hands.length, 100);
  assert.equal(s.hands[0].index_pip_deg, null);
  assert.equal(s.waves.length, 6100);
  assert.ok(s.features.every((r) => keys.every((k) => r[k] === null)));
  assert.equal(s.trajectory.length, 0);
  assert.match(csv(s.features), /P0,S0,1,beginner,right,,1,/);
});
test("reopening multiple files does not change the CSV", () => {
  const s = [fixture(0), fixture(1)];
  assert.deepEqual(
    tables(unpack(JSON.parse(JSON.stringify(pack(s))))),
    tables(s),
  );
});
test("repeated video, repeated ID or inconsistent experience cannot be exported", () => {
  const a = fixture(),
    b = fixture(1);
  assert.throws(() => checkDatasets([a, a]), /動画/);
  b.meta.session_id = a.meta.session_id;
  assert.throws(() => checkDatasets([a, b]), /重複/);
  b.meta.session_id = "S1";
  b.meta.experience = "experienced";
  assert.throws(() => checkDatasets([a, b]), /経験/);
});
test("wrist ratio respects image dimensions, missing and zero-sized torso", () => {
  assert.equal(wristRatio([[50, 70], null, [60, 40], [50, 130]]), 0.5);
  assert.equal(wristRatio([[50, 70], null, null, [50, 130]]), null);
  assert.equal(wristRatio([[50, 70], null, [60, 40], [50, 70]]), null);
  const p = Array.from({ length: 33 }, () => [0.2, 0.7, 0, 1, 1]);
  p[16][1] = 0.4;
  p[24][1] = 1;
  const meta = {
    width: 100,
    height: 100,
    shooting_hand: "right",
    goal_side: "right",
  };
  const fs = Array.from({ length: 61 }, (_, i) => ({
    i,
    t: i / 30,
    p: structuredClone(p),
  }));
  fs[30].p[16][1] = 0.1;
  assert.equal(wave(fs[30], meta).y[3], 2);
  assert.equal(
    measure(fs, meta, { start: 0, end: 2, release: 1 }).wrist_height_ratio,
    1,
  );
  fs[29].p[16][3] = 0.1;
  assert.equal(
    measure(fs, meta, { start: 0, end: 2, release: 1 }).wrist_height_ratio,
    null,
  );
});
test("two different crops and two distinct frames are required independently per angle", () => {
  const p = Array.from({ length: 33 }, () => [0.2, 0.4, 0, 1, 1]);
  const q = Array.from({ length: 21 }, () => [20, 20]);
  q[9] = [30, 20];
  q[5] = [20, 10];
  q[6] = [25, 10];
  q[7] = [30, 10];
  const fs = [1, 2, 3].map((i) => ({
    i,
    t: i / 30,
    p,
    hands: { side: "right", a: q, b: structuredClone(q) },
  }));
  const measureHand = () =>
    extraHand(
      fs,
      { width: 100, height: 100, shooting_hand: "right" },
      { release: 0 },
    );
  assert.equal(measureHand().wrist_bend_deg, 90);
  assert.equal(measureHand().index_pip_deg, 180);
  fs[0].hands.b[7] = [25, 16];
  fs[1].hands.b[7] = [25, 16];
  assert.equal(measureHand().wrist_bend_deg, 90);
  assert.equal(measureHand().index_pip_deg, null);
  fs[1].hands.b = null;
  fs[0].hands.side = "left";
  assert.equal(measureHand().wrist_bend_deg, null);
});
test("side selection retains exactly six physical landmarks and respects visibility", () => {
  const p = Array.from({ length: 33 }, (_, i) => [i / 100, 0.4, 0, 1, 1]);
  p[16][3] = 0.49;
  const q = six({ p }, { shooting_hand: "right", width: 100, height: 200 });
  assert.deepEqual(q, [
    [12, 80],
    [14.000000000000002, 80],
    null,
    [24, 80],
    [26, 80],
    [28.000000000000004, 80],
  ]);
  assert.equal(
    six({ p }, { shooting_hand: "left", width: 100, height: 200 })[0][0],
    11,
  );
});
test("unreliable or slow sampling flags missing rather than estimating timing", () => {
  const f = Array.from({ length: 45 }, (_, i) => ({ i, t: i / 15, p: null }));
  const s = { start: 0, end: 2, release: 1 };
  assert.match(measure(f, {}, s).issue, /30 fps/);
  f.forEach((u) => (u.t = u.i / 30));
  assert.match(measure(f, {}, s).issue, /欠測/);
});
test("a descending catch is flagged separately and a release is still unconfirmed", () => {
  const frames = Array.from({ length: 72 }, (_, i) => ({
    t: i / 30,
    p: Array.from({ length: 33 }, () => [
      0.2,
      i < 30 ? 0.7 - i * 0.01 : 0.2 + (i - 30) * 0.015,
      0,
      1,
      1,
    ]),
  }));
  const d = { frames, meta: {} },
    a = refineThrows(d, [
      { id: 1, drive: 0.1, release: 0.4, end: 0.95 },
      { id: 2, drive: 1, release: 1.3, end: 2 },
    ]);
  assert.equal(a.length, 1);
  assert.equal(d.meta.dropped_descending_candidates.length, 1);
  assert.equal(a[0].timing_reviewed, false);
  assert.ok(a[0].release > 0.6);
});
