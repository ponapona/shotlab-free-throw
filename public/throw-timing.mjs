// Refine the wrist-above-face candidate by the first approach to peak hand height.
// This is a search suggestion only. Review the actual hand/ball separation on video.
export function refineThrows(data, candidates) {
  const dropped = [];
  const shots = [];
  for (const s of candidates) {
    const f = data.frames.filter(
      (v) => v.t >= s.release - 0.05 && v.t <= Math.min(s.end, s.release + 0.4),
    );
    const track = f
      .map((v) => {
        const y = [15, 16]
          .map((i) => v.p?.[i])
          .filter((p) => p && Math.min(p[3], p[4] ?? 1) >= 0.5)
          .map((p) => p[1]);
        return y.length ? { t: v.t, y: Math.min(...y) } : null;
      })
      .filter(Boolean);
    if (
      track.length < 5 ||
      track.length < 0.8 * f.length ||
      track.at(-1).t - track[0].t < 0.28
    ) {
      shots.push({ ...s });
      continue;
    }
    const first = track[0].y,
      top = Math.min(...track.map((p) => p.y));
    if (
      first - top < 0.01 &&
      track.at(-1).y - first > 0.1 &&
      track[2].y >= first
    ) {
      dropped.push(s);
      continue;
    }
    const near = track.find((p) => p.y <= top + 0.05 * (first - top));
    if (!near || first - top < 0.035 || near.t <= s.drive) {
      shots.push({ ...s });
      continue;
    }
    shots.push({
      ...s,
      release: near.t,
      timing_source: "wrist_peak_candidate",
      timing_reviewed: false,
    });
  }
  data.meta.dropped_descending_candidates = dropped;
  return shots.map((s, i) => ({ ...s, id: i + 1 }));
}
