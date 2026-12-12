import React, { useState, useMemo, useRef, useEffect } from "react";
import { poseFor, closest } from "../public/study.mjs";
import { CONNECTIONS, BODY } from "../public/engine.mjs";

export const fmt = (v, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : "—");
export const no = (i) => String(i).padStart(2, "0");
export function stamp(t) {
  const n = Math.round(100 * t);
  return (
    no(Math.floor(n / 6000)) +
    ":" +
    no(Math.floor(n / 100) % 60) +
    "." +
    no(n % 100)
  );
}
const chartNames = ["膝の角度", "肘の角度", "体幹の前傾", "手首の相対高"];
const colors = ["#9bdd82", "#f3b562", "#aab2ff", "#6dd2d2"];
const sig = (v, i) => fmt(v, i === 3 ? 2 : 1);
const u = (i) => (i === 3 ? " 倍" : "°");
function Trace({ idx, plot, point, at, hover, seek, release, active, range }) {
  const color = colors[idx];
  const geom = useMemo(() => {
    const X = (t) => 47 + ((t - range[0]) / (range[1] - range[0])) * 525;
    const valid = plot.map((v) => v.y[idx]).filter(Number.isFinite);
    const bins = [20, 20, 10, 0.5][idx],
      lo = Math.floor(valid.reduce((a, b) => Math.min(a, b), 0) / bins) * bins,
      hi = Math.max(
        bins,
        Math.ceil(valid.reduce((a, b) => Math.max(a, b), 0) / bins) * bins,
      ),
      Y = (x) => 83 - ((x - lo) / (hi - lo)) * 72;
    let path = "",
      prev = null;
    for (const v of plot) {
      const a = v.y[idx];
      if (a === null) {
        prev = null;
        continue;
      }
      path +=
        (prev == null || v.t - prev > 0.089 ? "M" : "L") +
        fmt(X(v.t), 2) +
        " " +
        fmt(Y(a), 2);
      prev = v.t;
    }
    return { path, X, Y, lo, hi };
  }, [plot, idx, range]);
  const { X, Y, lo, hi, path } = geom;
  function input(e, force = false) {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(
      1,
      Math.max(0, (((e.clientX - rect.left) / rect.width) * 582 - 47) / 525),
    );
    const t = range[0] + (range[1] - range[0]) * ratio;
    hover(t);
    if (force || e.buttons === 1) seek(t);
  }
  return (
    <div className="trace">
      <div className="trace-head">
        <i style={{ background: color }} />
        <b>{chartNames[idx]}</b>
        <strong style={{ color }}>
          {sig(point?.y[idx], idx)}
          <em>{u(idx)}</em>
        </strong>
      </div>
      <svg
        aria-label={chartNames[idx] + "の波形"}
        viewBox="0 0 582 111"
        preserveAspectRatio="none"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          input(e, true);
        }}
        onPointerMove={(e) => input(e)}
        onPointerLeave={() => hover(null)}
        onPointerUp={(e) => {
          if (e.pointerType === "touch") hover(null);
        }}
      >
        {[lo, (lo + hi) / 2, hi].map((t) => (
          <g key={t}>
            <path
              stroke="#353a41"
              strokeDasharray="2 4"
              d={"M47 " + Y(t) + "H572"}
            />
            <text x={38} y={Y(t) + 4} textAnchor="end">
              {idx === 3 ? +t.toFixed(2) : t}
            </text>
          </g>
        ))}
        {Array.from({ length: 7 }, (_, i) => {
          let t = range[0] + ((range[1] - range[0]) * i) / 6;
          return (
            <g key={i}>
              <line x1={X(t)} x2={X(t)} y1="10" y2="83" stroke="#2c3036" />
              <text
                y="103"
                x={X(t)}
                textAnchor={i === 0 ? "start" : i === 6 ? "end" : "middle"}
              >
                {active
                  ? (t - release > 0.005 ? "+" : "") +
                    fmt(Math.abs(t - release) < 0.005 ? 0 : t - release, 2)
                  : fmt(t, 1)}
                s
              </text>
            </g>
          );
        })}
        <path
          d={path}
          stroke={color}
          fill="none"
          strokeWidth="1.65"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
        {release != null && release >= range[0] && release <= range[1] && (
          <line
            x1={X(release)}
            x2={X(release)}
            y1="3"
            y2="88"
            stroke="#eaedf177"
            strokeDasharray="4 4"
          />
        )}
        <line
          x1={X(at)}
          x2={X(at)}
          y1="3"
          y2="88"
          stroke="#dce3ed"
          opacity=".83"
        />
        {Number.isFinite(point?.y[idx]) && (
          <circle
            cx={X(at)}
            cy={Y(point.y[idx])}
            r="4"
            fill={color}
            stroke="#181a1f"
            strokeWidth="1.8"
          />
        )}
      </svg>
    </div>
  );
}
export function Traces({ series, shot, time, seek, duration }) {
  const [full, whole] = useState(false),
    [over, hover] = useState(null);
  const active = !!shot && !full;
  const r = shot?.release;
  const range = useMemo(
    () =>
      active
        ? [Math.max(0, r - 1), Math.min(duration, r + 0.5)]
        : [0, duration],
    [active, r, duration],
  );
  const plot = useMemo(
    () =>
      series.filter(
        (f) => f.t >= range[0] - 0.0001 && f.t <= range[1] + 0.0001,
      ),
    [range, series],
  );
  const at = Math.min(range[1], Math.max(range[0], over ?? time)),
    pt = plot[closest(plot, at)];
  return (
    <section className="traces">
      <div className="sectionline">
        <h2>動作波形</h2>
        <span className="hint">
          {active ? "離手を 0 秒として表示" : "動画の先頭から表示"}
        </span>
        <div className="grow" />
        <span className="readtime">
          {over !== null ? "読取　" : ""}
          {active ? (at - r > 0 ? "+" : "") + fmt(at - r, 3) + " s" : stamp(at)}
        </span>
        <div className="seg">
          <button
            disabled={!shot}
            aria-pressed={active}
            onClick={() => whole(false)}
          >
            1投
          </button>
          <button aria-pressed={!active} onClick={() => whole(true)}>
            動画全体
          </button>
        </div>
      </div>
      <div className="charts" onPointerLeave={() => hover(null)}>
        {colors.map((c, i) => (
          <Trace
            key={c}
            idx={i}
            plot={plot}
            range={range}
            hover={hover}
            active={active}
            point={
              over != null ||
              (time >= range[0] - 0.001 && time <= range[1] + 0.001)
                ? pt
                : null
            }
            at={at}
            release={r}
            seek={seek}
          />
        ))}
      </div>
    </section>
  );
}
const edges = CONNECTIONS.filter(
  ([a, b]) => BODY.includes(a) && BODY.includes(b),
);
function Skeleton({ m, f }) {
  const p = poseFor(f, m),
    on = m.shooting_hand === "left" ? 1 : 0;
  const points = BODY.map((i) => p[i]).filter(Boolean);
  if (!points.length) return <div className="blank">姿勢を検出できません</div>;
  const xs = points.map((a) => a[0]),
    ys = points.map((a) => a[1]);
  const l = Math.min(...xs),
    r = Math.max(...xs),
    top = Math.min(...ys),
    bot = Math.max(...ys);
  const height = Math.max(m.height * 0.16, bot - top),
    cx = (l + r) / 2,
    cy = (top + bot) / 2;
  const tx = (i) => 125 + (p[i][0] - cx) * scale,
    ty = (i) => 174 + (p[i][1] - cy) * scale,
    scale = Math.min(254 / height, 185 / Math.max(1, r - l));
  return (
    <svg viewBox="0 0 250 342" className="bone" aria-label="骨格の動き">
      <g stroke="#292e33" strokeWidth=".7">
        {[...Array(8)].map((_, i) => (
          <path
            key={i}
            d={"M" + (13 + 32 * i) + " 22V321 M12 " + (59 + 32 * i) + "H238"}
          />
        ))}
      </g>
      {p[0] && p[11] && p[12] && (
        <g stroke="#687480" strokeWidth="2">
          <line
            x1={(tx(11) + tx(12)) / 2}
            y1={(ty(11) + ty(12)) / 2}
            x2={tx(0)}
            y2={ty(0)}
          />
          <circle cx={tx(0)} cy={ty(0)} r="13" fill="#1a1f25" />
        </g>
      )}
      {[...edges]
        .sort(([a], [b]) => Number(a % 2 === on) - Number(b % 2 === on))
        .map(
          ([a, b], j) =>
            p[a] &&
            p[b] && (
              <line
                key={j}
                x1={tx(a)}
                x2={tx(b)}
                y1={ty(a)}
                y2={ty(b)}
                stroke={a % 2 === on && b % 2 === on ? "#ecf2ee" : "#7c8a97"}
                strokeWidth={a % 2 === on ? 3 : 2.2}
                strokeLinecap="round"
              />
            ),
        )}
      {BODY.map(
        (i) =>
          p[i] && (
            <circle
              key={i}
              cx={tx(i)}
              cy={ty(i)}
              r={i % 2 === on ? 4.4 : 3}
              fill={
                i % 2 !== on
                  ? "#9ca8b4"
                  : i <= 12
                    ? "#aab2ff"
                    : i <= 14
                      ? "#f3b562"
                      : i <= 16
                        ? "#6dd2d2"
                        : i === 25 || i === 26
                          ? "#9bdd82"
                          : "#d5dddf"
              }
              stroke="#15181c"
              strokeWidth="1.1"
            />
          ),
      )}
    </svg>
  );
}
function CloseUp({ video, frame, m, time }) {
  const canvas = useRef(null);
  useEffect(() => {
    const el = video.current,
      c = canvas.current;
    if (!el || !c) return;
    const ctx = c.getContext("2d"),
      w = frame.p?.[m.shooting_hand === "left" ? 15 : 16];
    const paint = () => {
      ctx.fillStyle = "#14171a";
      ctx.fillRect(0, 0, 400, 500);
      if (!w || el.readyState < 2) return;
      const W = m.width,
        H = m.height,
        l = H * 0.196,
        x = w[0] * W - l * 0.5,
        y = w[1] * H - l * 0.625;
      ctx.drawImage(
        el,
        (x * el.videoWidth) / W,
        (y * el.videoHeight) / H,
        (l * el.videoWidth) / W,
        (l * 1.25 * el.videoHeight) / H,
        0,
        0,
        400,
        500,
      );
      const q =
        frame.hands?.side === m.shooting_hand
          ? frame.hands.a || frame.hands.b
          : null;
      if (!q) return;
      q.forEach(([a, b], i) => {
        if (![0, 5, 6, 7, 8, 9].includes(i)) return;
        ctx.beginPath();
        ctx.arc(((a - x) * 400) / l, ((b - y) * 400) / l, 4, 0, 2 * Math.PI);
        ctx.fillStyle = i === 0 || i === 9 ? "#6ff4ff" : "#ffe282";
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = "#14181a";
        ctx.stroke();
      });
    };
    paint();
    el.addEventListener("seeked", paint);
    el.addEventListener("loadeddata", paint);
    return () => {
      el.removeEventListener("seeked", paint);
      el.removeEventListener("loadeddata", paint);
    };
  }, [time, frame, m, video]);
  return <canvas ref={canvas} width="400" height="500" aria-label="手元拡大" />;
}
export function Side({ m, f, video, time, src, hand, setHand }) {
  return (
    <div className="sideview">
      <div className="sidebuttons">
        <button aria-pressed={!hand} onClick={() => setHand(false)}>
          骨格
        </button>
        <button
          disabled={!src}
          aria-pressed={hand && !!src}
          onClick={() => setHand(true)}
        >
          手元
        </button>
      </div>
      {hand && src ? (
        <CloseUp frame={f} m={m} time={time} video={video} />
      ) : (
        <Skeleton m={m} f={f} />
      )}
    </div>
  );
}
export function Overlay({ w, h, frame, shot, allRows, body, ball, all }) {
  const line = (path) => path.map((p) => p[4] + "," + p[5]).join(" "),
    k = w / 960;
  const q = frame?.q ?? [],
    near = shot?.path.find((p) => p[1] === frame.i);
  return (
    <svg className="overlay" viewBox={"0 0 " + w + " " + h} aria-hidden="true">
      {ball &&
        all &&
        allRows.map(
          (r) =>
            r.id !== shot?.id && (
              <polyline
                key={r.id}
                points={line(r.path)}
                stroke="#d0edff"
                strokeWidth={1.6 * k}
                fill="none"
                opacity=".65"
              />
            ),
        )}
      {ball && shot?.path?.length > 0 && (
        <>
          <polyline
            points={line(shot.path)}
            stroke="#31221088"
            fill="none"
            strokeWidth={4.3 * k}
          />
          <polyline
            points={line(shot.path)}
            stroke="#ffbb54"
            fill="none"
            strokeWidth={2.4 * k}
          />
          {shot.path.map(
            ([t, i, x, y]) =>
              x != null && (
                <circle key={i} cx={x} cy={y} r={2.15 * k} fill="white" />
              ),
          )}
          {near && (
            <circle
              cx={near[2] ?? near[4]}
              cy={near[3] ?? near[5]}
              r={15 * k}
              stroke="#ffffff"
              strokeWidth={1.8 * k}
              fill="none"
            />
          )}
        </>
      )}
      {body &&
        [
          [0, 1],
          [1, 2],
          [0, 3],
          [3, 4],
          [4, 5],
        ].map(
          ([a, b]) =>
            q[a] &&
            q[b] && (
              <line
                key={b}
                x1={q[a][0]}
                y1={q[a][1]}
                x2={q[b][0]}
                y2={q[b][1]}
                stroke="#b5ffea"
                strokeWidth={2.7 * k}
              />
            ),
        )}
      {body &&
        q.map(
          (a, i) =>
            a && (
              <circle
                key={i}
                cx={a[0]}
                cy={a[1]}
                r={4.9 * k}
                fill={
                  [
                    "#bbbfff",
                    "#ffd17c",
                    "#81f3ec",
                    "#ebf8ee",
                    "#b6fa91",
                    "#ebf8ee",
                  ][i]
                }
                stroke="#14222c"
                strokeWidth={1.4 * k}
              />
            ),
        )}
    </svg>
  );
}
