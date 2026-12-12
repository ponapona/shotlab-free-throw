import test from "node:test";
import assert from "node:assert/strict";
import {
  proposedMetadata,
  countProblem,
  expected,
} from "../public/batches.mjs";
import { tables, prepare, unpack } from "../public/study.mjs";
import { tipRatio, wristRatio, extraHand } from "../public/form.mjs";
import {
  dictionary,
  formatTable,
  exportParts,
  studyParts,
  cols,
} from "../public/columns.mjs";
import { refineThrows } from "../public/throw-timing.mjs";
import { suggestShots } from "../public/engine.mjs";

function make(i, n) {
  const meta = {
    source_sha256: "file" + i,
    player_id: "P" + Math.floor(i / 4 + 1),
    session_id: "S" + ((i % 4) + 1),
    shooting_hand: "right",
    goal_side: "right",
    experience: "beginner",
    expected_shots: n || "",
    width: 1000,
    height: 600,
    duration: Math.max(n, 1) * 4,
  };
  return prepare({
    schema: "shotlab/1.0",
    meta,
    shots: Array.from({ length: n }, (_, j) => ({
      id: j + 1,
      start: j * 4 + 0.2,
      drive: j * 4 + 1,
      release: j * 4 + 1.4,
      end: j * 4 + 3.4,
      outcome: j === 0 ? null : j % 2,
    })),
    frames: Array.from({ length: Math.max(1, n) * 120 }, (_, i) => ({
      i,
      t: i / 30,
      p: null,
    })),
  });
}
test("20 videos of 1,3,7,12,17 shots each cycle: 160 unique trials, append, Japanese/English, roundtrip", () => {
  const files = Array.from({ length: 20 }, (_, i) =>
    make(i, [1, 3, 7, 12, 17][i % 5]),
  );
  const df = tables(files);
  assert.equal(df.features.length, 160);
  assert.equal(df.hands.length, 160);
  assert.equal(df.computation.length, 160);
  assert.equal(
    new Set(
      df.features.map((f) => [f.player_id, f.set_id, f.shot_id].join("-")),
    ).size,
    160,
  );
  const first = unpack(JSON.parse([...studyParts(files.slice(0, 8))].join("")));
  const after = first.concat(files.slice(8));
  for (const lang of ["ja", "en"]) {
    for (const k of ["features", "computation", "hands", "waves"]) {
      const z = [...exportParts(after, k, lang)].join("");
      assert.equal(z, formatTable(k, df[k], lang));
      assert.equal(z.split("\ufeff").length, 2);
      assert.equal(z.split("\r\n").length, df[k].length + 1);
      if (k === "features" && lang === "ja") {
        assert.match(z, /選手ID,セットID,投番号,経験区分,投球側,成否/);
        assert.match(z, /P1,S1,1,初心者,右,,1.4/);
      }
    }
  }
});
test("zero shots and mismatches are flagged and never padded to ten", () => {
  const d = make(0, 0),
    a = make(1, 7);
  assert.ok(countProblem(d));
  assert.throws(() => tables([d, a]), /0投/);
  a.meta.expected_shots = 8;
  assert.throws(() => tables([a]), /撮影 8 投/);
  a.meta.expected_shots = "";
  assert.equal(tables([a]).features.length, 7);
  for (const key of ["0", -1, "2.5", "abc"])
    assert.throws(() => expected({ expected_shots: key }), /整数/);
});
test("IDs from filenames can cover 3+ sets and unrelated names get distinct provisional IDs", () => {
  const ids = proposedMetadata(
    ["P01_S04.mp4", "x.mov", "p03-s02.mp4", "new.mov", "z_P01_S08.mp4"].map(
      (name) => ({ name }),
    ),
    [{ player_id: "P01", experience: "experienced", shooting_hand: "left" }],
  );
  assert.deepEqual(
    ids.map((d) => [d.player_id, d.session_id]),
    [
      ["P01", "S04"],
      ["P02", "S01"],
      ["P03", "S02"],
      ["P04", "S01"],
      ["P01", "S08"],
    ],
  );
  assert.equal(ids.at(-1).shooting_hand, "left");
  assert.equal(ids.at(-1).experience, "experienced");
});
test("shot detector is variable in length under simulated repeated shooting gestures", () => {
  for (const n of [1, 3, 7, 12, 17]) {
    const data = make(0, n);
    for (const f of data.frames) {
      const u = f.t % 4,
        hand = u >= 1.3 && u <= 1.95 ? 0.15 : 0.8;
      f.p = Array.from({ length: 33 }, (_, j) => [
        0.1,
        j === 0 ? 0.35 : j === 16 ? hand : 0.5,
        0,
        0.95,
        0.95,
      ]);
    }
    const shots = refineThrows(data, suggestShots(data));
    assert.equal(shots.length, n);
  }
});
test("relative height is unchanged by uniform scaling and translation for identical poses", () => {
  for (const scale of [0.5, 1, 2.5]) {
    const place = (x, y) => [scale * x + 30, scale * y + 43];
    const s = place(100, 150),
      w = place(180, 80),
      hip = place(100, 250);
    assert.equal(wristRatio([s, null, w, hip]), 0.7);
    const p = Array.from({ length: 33 }, (_, i) => [
      ...(i === 12 ? s : hip).map((x) => x / 1000),
      0,
      1,
      1,
    ]);
    const hand = Array.from({ length: 21 }, (_, j) =>
      j === 8 ? place(200, 70) : place(180, 80),
    );
    const f = {
        p,
        hands: { side: "right", a: hand, b: structuredClone(hand) },
      },
      m = { width: 1000, height: 1000, shooting_hand: "right" };
    assert.ok(Math.abs(tipRatio(f, m) - 0.8) < 1e-7);
    const frames = [1, 2, 3].map((i) => ({
      ...structuredClone(f),
      i,
      t: i / 30,
    }));
    frames[1].hands.b[8] = place(220, 70);
    assert.equal(extraHand(frames, m, { release: 0 }).index_tip_ratio, 0.8);
    frames[0].hands.a = null;
    assert.equal(extraHand(frames, m, { release: 0 }).index_tip_ratio, null);
  }
});
test("dictionary includes a Japanese and an English field for every column", () => {
  const entries = dictionary();
  const a = tables([make(0, 3)]);
  for (const [k, schema] of Object.entries(cols)) {
    const expected = Object.values(schema).map(([key]) => key);
    assert.deepEqual(
      formatTable(k, a[k]).split("\r\n")[0].slice(1).split(","),
      expected,
    );
    if (a[k].length)
      assert.deepEqual(Object.keys(a[k][0]), Object.keys(schema));
    assert.equal(new Set(expected).size, expected.length);
  }
  assert.equal(entries.length, 57);
});
