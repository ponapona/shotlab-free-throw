import { countProblem } from "./batches.mjs";
import { measure, extraHand, wave, keys } from "./form.mjs";
import { validateSession, validateShots } from "./engine.mjs";
import { correctBallistics } from "./ballistics.mjs";
export const isNum = Number.isFinite;
export const fix = (n, k = 4) => (isNum(n) ? Number(n.toFixed(k)) : null);
export const groupText = {
  unknown: "未登録",
  beginner: "初心者",
  experienced: "経験者",
};
export function storable(d) {
  return {
    schema: "shotlab/1.0",
    meta: d.meta,
    shots: d.shots,
    frames: d.frames.map((f) => {
      const {
        i,
        t,
        p,
        ball_edit,
        ball_candidates,
        ball_auto,
        ball_tracking_status,
        hands,
      } = f;
      return {
        i,
        t,
        p,
        ball_edit,
        ball_candidates,
        ball_auto: ball_auto === undefined ? (f.ball ?? null) : ball_auto,
        ball_tracking_status,
        hands,
      };
    }),
  };
}
export function prepare(d) {
  if (
    d?.schema !== "shotlab/1.0" ||
    !Array.isArray(d.shots) ||
    !d.frames?.length ||
    !d.meta?.source_sha256
  )
    throw Error(
      "動画ごとのセッション JSON か、保存した作業ファイルを選択してください。",
    );
  validateSession(d);
  if (
    !d.shots.every(
      (s) =>
        [null, 0, 1].includes(s.outcome) &&
        [s.start, s.drive, s.release, s.end].every(Number.isFinite) &&
        Number.isInteger(s.id) &&
        s.id > 0,
    ) ||
    new Set(d.shots.map((s) => s.id)).size !== d.shots.length
  )
    throw Error("投番号・時刻または成否が不正です。");
  if (
    d.frames.some(
      (f) =>
        f.hands &&
        ["a", "b"].some(
          (k) =>
            f.hands[k] != null &&
            (!Array.isArray(f.hands[k]) ||
              f.hands[k].length !== 21 ||
              f.hands[k].some(
                (v) =>
                  !Array.isArray(v) ||
                  v.length !== 2 ||
                  !v.every(Number.isFinite),
              )),
        ),
    )
  )
    throw Error("手の座標が不正です。");
  if (
    !d.shots.every(
      (r) =>
        typeof r.timing_reviewed === "boolean" || r.timing_reviewed == null,
    )
  )
    throw Error("投の確認状態が不正です。");
  const meta = { ...d.meta };
  for (const k of ["filename", "player_id", "session_id"])
    meta[k] = String(meta[k] ?? "");
  if (!Object.hasOwn(groupText, meta.experience)) meta.experience = "unknown";
  const dd = storable({ ...d, meta });
  dd.frames.forEach((f) => {
    f.f = {};
  });
  return correctBallistics(dd);
}
export function refit(d, shots, edits) {
  const frames = d.frames.map((f) => ({
    ...f,
    f: {},
    ...(edits?.has(f.i) ? { ball_edit: edits.get(f.i) } : {}),
  }));
  return correctBallistics({ ...d, frames, shots });
}
export function poseFor(f, m) {
  return (
    f.p?.map((p) =>
      Math.min(p[3], p[4] ?? 1) >= 0.5
        ? [p[0] * m.width, p[1] * m.height]
        : null,
    ) ?? []
  );
}
export function closest(fs, t) {
  let l = 0,
    r = fs.length - 1;
  while (l < r) {
    let m = (l + r) >> 1;
    if (fs[m].t < t) l = m + 1;
    else r = m;
  }
  if (l > 0 && Math.abs(fs[l - 1].t - t) < Math.abs(fs[l].t - t)) l--;
  return l;
}
export function derive(d, includeSeries = true) {
  const { frames, meta: m, shots } = d;
  const series = includeSeries ? frames.map((f) => wave(f, m)) : [];
  const rows = shots.map((s) => {
    const b = d.ball_fits.find(
      (f) => f.shot_id === s.id && f.status === "fitted",
    );
    const path = b
      ? frames
          .filter((f) => f.ball_corrected?.shot_id === s.id)
          .map((f) => [
            f.t,
            f.i,
            f.f.ball_fit_inlier === 1 ? fix(f.ball?.x, 2) : null,
            f.f.ball_fit_inlier === 1 ? fix(f.ball?.y, 2) : null,
            fix(f.ball_corrected.x, 3),
            fix(f.ball_corrected.y, 3),
          ])
      : [];
    const z = measure(frames, m, s),
      hand = extraHand(frames, m, s);
    const apex = b ? -b.y[1] / (2 * b.y[2]) : null;
    const apexTime = b ? b.origin_s + apex : null;
    const ok = b && apexTime >= b.start_s && apexTime <= b.end_s;
    return {
      ...s,
      ...z,
      hand,
      path,
      apexTime: ok ? apexTime : null,
      apex: ok ? fix(b.y[0] + b.y[1] * apex + b.y[2] * apex ** 2, 2) : null,
      observed: path.filter((q) => q[2] != null).length,
      assumed: b?.n_assumed ?? 0,
      verdict:
        s.verdict_s ?? Math.min(s.end, (b?.end_s ?? s.release + 0.9) + 0.17),
      reviewed: !!s.timing_reviewed,
      issue: [z.issue, !isNum(z.wrist_height_ratio) ? "手首の高さ欠測" : ""]
        .filter(Boolean)
        .join(" / "),
    };
  });
  return { meta: m, series, rows };
}
export function checkDatasets(items) {
  const seen = new Set(),
    id = new Set(),
    groups = new Map();
  for (const d of items) {
    const m = d.meta,
      p = m.player_id.trim(),
      s = m.session_id.trim(),
      key = JSON.stringify([p, s]);
    if (!p || !s) throw Error("選手IDとセットIDを入力してください。");
    if (seen.has(m.source_sha256)) throw Error("同じ動画が重複しています。");
    if (id.has(key))
      throw Error(
        p +
          " / " +
          s +
          " が重複しています。動画ごとに選手IDとセットIDの組を変えてください。",
      );
    if (groups.has(p) && groups.get(p) !== m.experience)
      throw Error(p + " の経験区分をそろえてください。");
    if (
      !["left", "right"].includes(m.shooting_hand) ||
      !["left", "right"].includes(m.goal_side)
    )
      throw Error(p + " / " + s + " の投球側とゴール方向を設定してください。");
    seen.add(m.source_sha256);
    id.add(key);
    groups.set(p, m.experience);
    validateShots(d.shots, m.duration);
    const problem = countProblem(d);
    if (problem) throw Error(p + " / " + s + "　" + problem);
  }
}
export function tables(items, only = null) {
  checkDatasets(items);
  const computation = [],
    features = [],
    hands = [],
    trajectory = [],
    waves = [];
  for (const d of items) {
    const { meta: m, series, rows } = derive(d, !only || only === "waves");
    for (const r of rows) {
      const key = {
        player_id: m.player_id.trim(),
        set_id: m.session_id.trim(),
        shot_id: r.id,
      };
      const quality = {
        release_checked: +r.reviewed,
        quality_note: r.issue || "",
      };
      if (!only || only === "features")
        features.push({
          ...key,
          experience: m.experience,
          shooting_hand: m.shooting_hand,
          success: r.outcome,
          release_s: fix(r.release, 6),
          ...Object.fromEntries(keys.map((k) => [k, fix(r[k], 6)])),
          ...quality,
        });
      if (!only || only === "computation")
        computation.push({
          ...key,
          knee50_s: r.knee50_s ?? null,
          elbow50_s: r.elbow50_s ?? null,
          lag_ms: fix(r.lag_ms, 6),
          wrist_before: r.wrist_samples?.[0] ?? null,
          wrist_at: r.wrist_samples?.[1] ?? null,
          wrist_after: r.wrist_samples?.[2] ?? null,
          wrist_height_ratio: fix(r.wrist_height_ratio, 6),
        });
      if (!only || only === "hands")
        hands.push({ ...key, ...r.hand, release_checked: +r.reviewed });
      if (!only || only === "trajectory")
        for (const [t, i, x, y, fx, fy] of r.path)
          trajectory.push({
            ...key,
            frame: i,
            t_s: fix(t, 6),
            observed_x_px: x,
            observed_y_px: y,
            fit_x_px: fx,
            fit_y_px: fy,
            source_width: m.width,
            source_height: m.height,
            assumed_count: r.assumed,
          });
      for (const v of series)
        if (v.t >= r.start && v.t <= r.end)
          waves.push({
            ...key,
            frame: v.i,
            t_s: fix(v.t, 6),
            from_release_s: fix(v.t - r.release, 6),
            knee_deg: v.y[0],
            elbow_deg: v.y[1],
            trunk_deg: v.y[2],
            wrist_height_ratio: v.y[3],
          });
    }
  }
  return { features, hands, trajectory, waves, computation };
}
export function pack(items) {
  return { schema: "shotlab/study-5", sessions: items.map(storable) };
}
export function unpack(obj) {
  const a = obj.schema === "shotlab/study-5" ? obj.sessions : [obj];
  if (!Array.isArray(a) || !a.length) throw Error("空の作業ファイルです。");
  return a.map(prepare);
}
