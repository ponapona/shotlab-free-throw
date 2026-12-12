// ShotLab 0.6. All angles are sagittal image-plane proxies. Work from unfiltered
// model outputs so the additional causal filter in the legacy editor adds no lag.
export const specs = [
  ["knee_min_deg", "膝の最小内角", "°", "小さいほど深い沈み込み"],
  ["trunk_deg", "体幹の前傾", "°", "リリース付近、ゴール方向が正"],
  ["elbow_max_deg", "肘の最大内角", "°", "リリース付近、大きいほど伸展"],
  ["wrist_height_ratio", "手首の相対高", "倍", "肩からの高さを体幹長で補正"],
  ["lag_ms", "膝と肘の時間差", "ms", "伸展の中間点。正なら膝が先"],
];
export const keys = specs.map((a) => a[0]);

const finite = Number.isFinite;
const rnd = (x, d = 6) => (finite(x) ? Number(x.toFixed(d)) : null);
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;

const deg = 180 / Math.PI;
function angle(a, b, c) {
  if (!a || !b || !c) return null;
  const x = a[0] - b[0],
    y = a[1] - b[1],
    u = c[0] - b[0],
    v = c[1] - b[1];
  if (Math.min(Math.hypot(x, y), Math.hypot(u, v)) < 2) return null;
  return Math.abs(Math.atan2(x * v - y * u, x * u + y * v)) * deg;
}
export function six(f, meta) {
  if (!["left", "right"].includes(meta.shooting_hand))
    return Array(6).fill(null);
  const offset = meta.shooting_hand === "left" ? 0 : 1;
  return [11, 13, 15, 23, 25, 27].map((i) => {
    const p = f.p?.[i + offset];
    return p && Math.min(p[3], p[4] ?? 1) >= 0.5
      ? [p[0] * meta.width, p[1] * meta.height]
      : null;
  });
}
export function measure(frames, meta, shot, shift = 0) {
  const bad = [],
    fail = (s) => bad.push(s);
  const sample = frames.filter(
    (f) =>
      f.t >= Math.max(shot.start, shot.release - 1.1) &&
      f.t <= Math.min(shot.end, shot.release + 0.32),
  );
  if (sample.length < 10) return { issue: "解析区間不足" };
  const i0 = sample.reduce(
    (i, f, j) =>
      Math.abs(f.t - shot.release) < Math.abs(sample[i].t - shot.release)
        ? j
        : i,
    0,
  );
  const r = i0 + shift;
  if (!sample[r] || Math.abs(sample[i0].t - shot.release) > 0.021)
    return { issue: "リリース時刻の欠測" };
  const delta = sample
    .map((f, i) => (i ? f.t - sample[i - 1].t : 0))
    .slice(1)
    .sort((a, b) => a - b);
  const dt = delta[Math.floor(delta.length / 2)];
  if (dt > 0.037) return { issue: "30 fpsで再解析" };
  const arr = sample.map((f) => {
    const [s, e, w, h, k, a] = six(f, meta);
    return [
      angle(h, k, a),
      angle(s, e, w),
      s && h
        ? Math.atan2(s[0] - h[0], h[1] - s[1]) *
          deg *
          (meta.goal_side === "left" ? -1 : 1)
        : null,
    ];
  });
  const step = Math.max(1, Math.round(1 / (30 * dt))),
    ix = (n) => r + n * step;
  const smooth = (j, i) => {
    const a = arr.slice(Math.max(0, i - step), i + step + 1).map((v) => v[j]);
    if (
      a.length !== 2 * step + 1 ||
      a.some((x) => !finite(x)) ||
      sample[i + step].t - sample[i - step].t > 0.085
    )
      return null;
    return mean(a);
  };
  const seq = sample.map((f, i) => ({
    t: f.t,
    i,
    k: smooth(0, i),
    e: smooth(1, i),
    tr: smooth(2, i),
  }));
  function extreme(j, b, end, sign) {
    const win = seq.filter((v) => v.i >= ix(b) && v.i <= ix(end)),
      valid = win.filter((v) => finite(v[j]));
    if (win.length < (end - b) * step + 1 || valid.length < 0.8 * win.length)
      return null;
    return valid.reduce((a, v) => (sign * v[j] > sign * a[j] ? v : a));
  }
  const low = extreme("k", -27, -4, -1),
    elow = extreme("e", -12, -1, -1),
    khigh = extreme("k", -1, 3, 1),
    high = extreme("e", -1, 2, 1);
  if (!low || low.i === ix(-27) || low.i === ix(-4)) fail("膝の谷を確認");
  if (!high || !elow) fail("肘の欠測");
  if (!finite(seq[r].tr)) fail("体幹の欠測");
  function half(j, a, b) {
    if (!a || !b || b[j] - a[j] < 10 || b.i <= a.i) return null;
    const target = (a[j] + b[j]) / 2;
    for (let i = b.i - 1; i >= a.i; i--) {
      const u = seq[i],
        v = seq[i + 1];
      if (
        finite(u[j]) &&
        finite(v[j]) &&
        u[j] <= target &&
        v[j] > target &&
        v.t - u.t <= 0.05
      )
        return u.t + ((v.t - u.t) * (target - u[j])) / (v[j] - u[j]);
    }
    return null;
  }
  const kt = half("k", low, khigh),
    et = half("e", elow, high);
  if (!finite(kt) || !finite(et)) fail("伸展の中間点を確認");
  if (!["right", "left"].includes(meta.shooting_hand)) fail("投球側を設定");
  if (!["right", "left"].includes(meta.goal_side)) fail("ゴール方向を設定");
  const wrist = sample
    .slice(Math.max(0, r - step), r + step + 1)
    .map((f) => wristRatio(six(f, meta)));
  const wh =
    wrist.length === 2 * step + 1 &&
    wrist.every(finite) &&
    sample[r + step].t - sample[r - step].t <= 0.085
      ? wrist.sort((a, b) => a - b)[step]
      : null;
  return {
    wrist_height_ratio: rnd(wh),
    knee_min_deg: rnd(low?.k),
    trunk_deg: rnd(seq[r].tr),
    elbow_max_deg: rnd(high?.e),
    lag_ms: rnd(finite(kt) && finite(et) ? 1000 * (et - kt) : null),
    wrist_samples: [-step, 0, step].map((k) =>
      sample[r + k] ? rnd(wristRatio(six(sample[r + k], meta))) : null,
    ),
    release_frame: sample[r].i,
    release_s: sample[r].t,
    dip_s: rnd(low?.t),
    knee50_s: rnd(kt),
    elbow50_s: rnd(et),
    issue: bad.join(" · "),
  };
}
export function wristRatio([s, e, w, h]) {
  if (!w || !h || !s) return null;
  const l = Math.hypot(s[0] - h[0], s[1] - h[1]);
  return l >= 8 ? (s[1] - w[1]) / l : null;
}
export function wave(f, meta) {
  const pts = six(f, meta),
    [s, e, w, h, k, a] = pts;
  const trunk =
    s && h
      ? Math.atan2(s[0] - h[0], h[1] - s[1]) *
        deg *
        (meta.goal_side === "left" ? -1 : 1)
      : null;
  return {
    i: f.i,
    t: f.t,
    q: pts,
    y: [angle(h, k, a), angle(s, e, w), trunk, wristRatio(pts)].map((v) =>
      rnd(v, 5),
    ),
  };
}
// Raw per-frame values remain separate from 3-frame aggregate measurements.
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export function handValues(f, meta, pts) {
  const elbow = six(f, meta)[1];
  if (
    !elbow ||
    !pts ||
    ![0, 5, 6, 7, 9].every((i) => pts[i]?.length === 2 && pts[i].every(finite))
  )
    return [null, null];
  const [w, m, p, d, c] = [0, 5, 6, 7, 9].map((i) => pts[i]);
  const k = angle(elbow, w, c);
  return [
    k != null && dist(c, w) >= 8 ? 180 - k : null,
    Math.min(dist(m, p), dist(d, p)) >= 4 ? angle(m, p, d) : null,
  ];
}
// Index-tip height in the first 100 ms AFTER release, in trunk lengths.
// This is exploratory. A match between two crops is not an accuracy estimate.
export function tipRatio(f, m) {
  const [s, , , hip] = six(f, m);
  const [a, b] = [f.hands?.a?.[8], f.hands?.b?.[8]];
  if (!s || !hip || !a || !b || ![...a, ...b].every(finite)) return null;
  const length = dist(s, hip);
  if (length < 8 || dist(a, b) > 0.05 * length) return null;
  return (s[1] - (a[1] + b[1]) / 2) / length;
}
export function extraHand(frames, m, shot) {
  const times = [1, 2, 3].map((n) => shot.release + n / 30);
  const small = frames.filter(
    (f) => f.t > shot.release && f.t < shot.release + 0.13,
  );
  const valid = [[], []],
    tips = [],
    seen = new Set();
  let n = 0;
  for (const t of times) {
    const f = small.reduce(
      (a, f) => (Math.abs(f.t - t) < Math.abs((a?.t ?? Infinity) - t) ? f : a),
      null,
    );
    if (
      !f ||
      seen.has(f.i) ||
      Math.abs(f.t - t) > 0.0167 ||
      !f.hands ||
      f.hands.side !== m.shooting_hand
    )
      continue;
    seen.add(f.i);
    const height = tipRatio(f, m);
    if (finite(height)) tips.push(height);
    const [x, y] = ["a", "b"].map((k) => handValues(f, m, f.hands[k]));
    n++;
    for (const j of [0, 1])
      if (finite(x[j]) && finite(y[j]) && Math.abs(x[j] - y[j]) <= 15)
        valid[j].push((x[j] + y[j]) / 2);
  }
  const v = valid.map((a) => (a.length >= 2 ? rnd(mean(a), 2) : null));
  return {
    hand_frames: n,
    wrist_bend_deg: v[0],
    wrist_valid_n: valid[0].length,
    index_pip_deg: v[1],
    index_valid_n: valid[1].length,
    index_tip_ratio: tips.length >= 2 ? rnd(mean(tips)) : null,
    tip_valid_n: tips.length,
  };
}
