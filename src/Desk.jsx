import { Exports } from "./Exports";
import { studyParts } from "../public/columns.mjs";
import { countProblem } from "../public/batches.mjs";
import React, { useState, useRef, useEffect, useMemo } from "react";
import {
  Plus,
  ChevronDown,
  Download,
  Save,
  FolderOpen,
  Check,
  X,
  Play,
  Pause,
  StepForward,
  StepBack,
  SlidersHorizontal,
  Trash2,
  Film,
  PenLine,
  ChevronRight,
  FileVideo,
  ScanLine,
} from "lucide-react";
import { Batch, Identity, Dialog, guard } from "./Batch";
import { Traces, Side, Overlay, fmt, no, stamp } from "./Plots";
import { specs } from "../public/form.mjs";
import {
  prepare,
  derive,
  closest,
  unpack,
  refit,
  groupText,
} from "../public/study.mjs";
import { validateShots } from "../public/engine.mjs";
import { sha256 } from "../public/file-hash.mjs";
const preview = !!window.__sample;
const id = (d) => d.meta.source_sha256;
const save = (name, content, type = "text/csv;charset=utf-8") => {
  const a = document.createElement("a"),
    url = URL.createObjectURL(
      content instanceof Blob ? content : new Blob([content], { type }),
    );
  a.download = name;
  a.href = url;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
};
function Brand() {
  return (
    <div className="brand">
      <svg
        width="29"
        height="29"
        viewBox="0 0 32 32"
        fill="#f1a658"
        stroke="#15171a"
        strokeWidth="1.8"
      >
        <g transform="rotate(31 16 16)">
          <circle cx="16" cy="16" r="15.5" />
          <path
            d="M1 16H31 M16 1V31 M6 4Q18 16 6 28 M26 4Q14 16 26 28"
            fill="none"
          />
        </g>
      </svg>
      ShotLab
    </div>
  );
}
const colors = ["#9bdd82", "#aab2ff", "#f3b562", "#6dd2d2", "#a7afb9"];
function Editor({ d, update, close, time, row }) {
  const [err, warn] = useState(""),
    [draft, set] = useState(() =>
      row
        ? { ...row }
        : {
            id: 1 + Math.max(0, ...d.shots.map((r) => r.id)),
            start: Math.max(0, time - 1.1),
            drive: Math.max(0, time - 0.35),
            release: time,
            end: Math.min(d.meta.duration, time + 1.6),
            outcome: null,
          },
    );
  function done(remove) {
    try {
      const newShots = d.shots.filter((s) => s.id !== row?.id);
      if (!remove) {
        const v = { ...draft };
        for (const k of ["start", "drive", "release", "end"]) {
          if (v[k] === "") throw Error("すべての時刻を入力してください。");
          v[k] = Number(v[k]);
        }
        if (v.release !== row?.release) delete v.verdict_s;
        v.timing_reviewed = true;
        v.timing_source = "manual";
        newShots.push(v);
      }
      newShots.sort((a, b) => a.release - b.release);
      validateShots(newShots, d.meta.duration);
      update(refit(d, newShots));
      close();
    } catch (e) {
      warn(e.message);
    }
  }
  return (
    <Dialog
      title={row ? "第" + row.id + "投の時刻を編集" : "1投を追加"}
      close={close}
    >
      <p className="muted">
        動画の先頭からの秒数です。現在のコマは {fmt(time, 4)} 秒です。
      </p>
      <div className="timeedit">
        {[
          ["start", "開始"],
          ["drive", "上昇開始"],
          ["release", "離手"],
          ["end", "終了"],
        ].map(([key, label]) => (
          <label key={key}>
            {label}
            <input
              value={draft[key]}
              type="number"
              step=".03333"
              onChange={(e) => set({ ...draft, [key]: e.target.value })}
            />
          </label>
        ))}
      </div>
      <button className="text" onClick={() => set({ ...draft, release: time })}>
        現在のコマを離手に設定
      </button>
      {err && <p className="warn">{err}</p>}
      <div className="dialogbottom">
        {row && (
          <button
            className="danger"
            onClick={() => {
              if (confirm("この投の区間と成否を削除しますか？")) done(true);
            }}
          >
            <Trash2 />
            この投を削除
          </button>
        )}
        <div className="grow" />
        <button className="primary" onClick={() => done(false)}>
          時刻を確定
        </button>
      </div>
    </Dialog>
  );
}
function Review({ item, update, editMeta, pickFile, alertUser }) {
  const { data: d, file } = item,
    { meta: m, frames, shots } = d;
  const { series, rows } = useMemo(() => derive(d), [d]);
  const video = useRef(null),
    [url, setUrl] = useState(item.src || ""),
    [playing, play] = useState(false),
    [rate, speed] = useState(0.5);
  const [time, at] = useState(
    () => (item.src && rows[2] ? rows[2] : rows[0])?.release ?? 0,
  );
  const [hand, showHand] = useState(false),
    [body, bones] = useState(true),
    [ball, track] = useState(true),
    [all, setAll] = useState(false);
  const [mode, edit] = useState(""),
    [correct, setCorrect] = useState(false),
    [busy, running] = useState("");
  const index = closest(frames, time),
    f = frames[index],
    r = rows.length
      ? rows.reduce((a, b) =>
          Math.abs(b.release - time) < Math.abs(a.release - time) ? b : a,
        )
      : null;
  const row = shots.find((s) => s.id === r?.id);
  const good = shots.filter((s) => s.outcome === 1).length,
    known = shots.filter((s) => s.outcome != null).length;
  useEffect(() => {
    if (!file) return;
    const src = URL.createObjectURL(file);
    setUrl(src);
    return () => URL.revokeObjectURL(src);
  }, [file]);
  useEffect(() => {
    if (video.current) video.current.playbackRate = rate;
  }, [rate, url]);
  useEffect(() => {
    if (!playing) return;
    let raf;
    const tick = () => {
      const el = video.current;
      if (!el) return;
      at(el.currentTime);
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [playing]);
  const pause = () => video.current?.pause();
  function seek(t) {
    pause();
    t = Math.min(m.duration, Math.max(0, t));
    at(t);
    if (video.current)
      video.current.currentTime = Math.min(t + 0.0005, m.duration);
  }
  function toggle() {
    const el = video.current;
    if (!el) return;
    if (el.paused)
      el.play().catch(() =>
        alertUser("動画を再生できません。元動画をご確認ください。"),
      );
    else pause();
  }
  function step(k) {
    seek(frames[Math.min(frames.length - 1, Math.max(0, index + k))].t);
  }
  function outcome(v) {
    update({
      ...d,
      shots: shots.map((s) =>
        s.id === r.id
          ? { ...s, outcome: v, label_source: v == null ? "" : "manual" }
          : s,
      ),
    });
  }
  function point(value) {
    try {
      update(refit(d, shots, new Map([[f.i, value]])));
    } catch (e) {
      alertUser(e.message);
    }
  }
  function selectPoint(e) {
    if (!correct) {
      toggle();
      return;
    }
    if (playing) {
      pause();
      return;
    }
    const b = e.currentTarget.getBoundingClientRect();
    point({
      kind: "point",
      x: ((e.clientX - b.left) / b.width) * m.width,
      y: ((e.clientY - b.top) / b.height) * m.height,
    });
  }
  async function redo() {
    pause();
    running("手元を準備中");
    try {
      const mod = await import(
        /* @vite-ignore */ new URL("hands.mjs", document.baseURI).href
      );
      update(
        await mod.trackHands(file, d, { onProgress: (p, t) => running(t) }),
      );
    } catch (e) {
      alertUser(e.message);
    } finally {
      running("");
    }
  }
  useEffect(() => {
    function keys(e) {
      if (
        document.querySelector("dialog[open]") ||
        e.target.closest("input,select,button,summary,textarea")
      )
        return;
      if (e.key === " ") {
        toggle();
        e.preventDefault();
      }
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        step(e.key === "ArrowRight" ? 1 : -1);
        e.preventDefault();
      }
    }
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  });
  useEffect(() => {
    const strip = document.querySelector(".shotbuttons"),
      sel = strip?.querySelector("[aria-pressed=true]");
    if (
      sel &&
      (sel.offsetLeft - strip.offsetLeft < strip.scrollLeft ||
        sel.offsetLeft - strip.offsetLeft + sel.offsetWidth >
          strip.scrollLeft + strip.clientWidth)
    )
      strip.scrollLeft =
        sel.offsetLeft - strip.offsetLeft - strip.clientWidth / 2;
  }, [r?.id]);
  const jumps = [
    ["沈み込み", r?.dip_s],
    ["離手", r?.release],
    ["成否確認", r?.verdict],
  ];
  return (
    <>
      <div className="shotbar">
        <button
          className="idlabel text"
          onClick={() => {
            pause();
            editMeta();
          }}
          title="選手情報を編集"
        >
          <b>
            {m.player_id || "未設定"} <span>/</span> {m.session_id || "未設定"}
          </b>
          <small>{groupText[m.experience]}</small>
          <PenLine size={13} />
        </button>
        <div className="shotbuttons">
          {rows.map((s) => (
            <button
              key={s.id}
              aria-pressed={r.id === s.id}
              title={
                "第" +
                s.id +
                "投　" +
                (s.outcome === 1 ? "成功" : s.outcome === 0 ? "失敗" : "未確認")
              }
              onClick={() => seek(s.release)}
            >
              {no(s.id)}
              <i className={"mark m" + s.outcome} />
            </button>
          ))}
          <button
            className="icon"
            title="現在位置に1投を追加"
            onClick={() => {
              pause();
              edit("add");
            }}
          >
            <Plus />
          </button>
        </div>
        <div className="grow" />
        <span className="score">
          {known ? (
            <>
              <span>成功</span>
              <b>{good}</b> / {known} 投
            </>
          ) : null}
          {known < shots.length && <>　未確認 {shots.length - known}</>}
        </span>
      </div>
      {countProblem(d) && (
        <div role="status" className="countalert">
          {countProblem(d)}{" "}
          <button
            className="text"
            onClick={() => {
              pause();
              editMeta();
            }}
          >
            撮影投数を確認
          </button>
        </div>
      )}
      <div className="stage">
        <div className="film">
          {url ? (
            <div
              className={"picture" + (correct ? " target" : "")}
              style={{
                aspectRatio: m.width + "/" + m.height,
                maxWidth: (m.width / m.height) * 60 + "vh",
              }}
              onClick={selectPoint}
            >
              <video
                muted
                playsInline
                ref={video}
                src={url}
                onLoadedMetadata={(e) => {
                  e.target.currentTime = time + 0.0005;
                  e.target.playbackRate = rate;
                }}
                onPlay={() => play(true)}
                onPause={(e) => {
                  play(false);
                  if (!e.target.seeking) at(e.target.currentTime);
                }}
                onError={() =>
                  alertUser(
                    "映像を開けません。MP4（H.264）を確認してください。",
                  )
                }
              />
              <Overlay
                w={m.width}
                h={m.height}
                frame={series[index]}
                shot={r}
                allRows={rows}
                body={body}
                ball={ball}
                all={all}
              />
              {correct && f.ball_edit?.kind === "point" && (
                <i
                  className="cross"
                  style={{
                    left: (f.ball_edit.x / m.width) * 100 + "%",
                    top: (f.ball_edit.y / m.height) * 100 + "%",
                  }}
                />
              )}
            </div>
          ) : (
            <div className="blank">
              <Film size={28} />
              <p>映像は作業ファイルに含まれません</p>
              <button onClick={pickFile}>元動画を照合</button>
            </div>
          )}
        </div>
        <Side
          m={m}
          f={f}
          video={video}
          time={time}
          src={url}
          hand={hand}
          setHand={showHand}
        />
        <aside>
          {r ? (
            <>
              <div className="asidetitle">
                <h2>第 {no(r.id)} 投</h2>
                <span className="grow" />
                <button
                  className="text"
                  onClick={() => {
                    pause();
                    edit("edit");
                  }}
                  title="投の範囲と離手を編集"
                >
                  <SlidersHorizontal />
                  {r.reviewed ? "時刻を編集" : "時刻を確認"}
                </button>
              </div>
              <div className="outcomes">
                {[
                  [1, "成功"],
                  [0, "失敗"],
                  [null, "未確認"],
                ].map(([k, label]) => (
                  <button
                    className={"o" + k}
                    key={label}
                    aria-pressed={r.outcome === k}
                    onClick={() => outcome(k)}
                  >
                    {k === 1 ? <Check /> : k === 0 ? <X /> : null}
                    {label}
                  </button>
                ))}
              </div>
              <div className="asidebody">
                <div className="asidehead">
                  {hand ? "手元の参考値" : "フォームの特徴量"}
                  <span>{hand ? "離手後 0.1 秒" : "1投ごと"}</span>
                </div>
                {hand ? (
                  <>
                    {[
                      ["手首の曲がり", "wrist_bend_deg", "wrist_valid_n"],
                      ["人差し指の第2関節", "index_pip_deg", "index_valid_n"],
                      ["人差し指先の相対高", "index_tip_ratio", "tip_valid_n"],
                    ].map(([name, k, v]) => (
                      <div className="metric" key={k}>
                        <span>
                          {name} <small>{r.hand[v]}/3</small>
                        </span>
                        <b>
                          {fmt(r.hand[k], k === "index_tip_ratio" ? 2 : 1)}
                          <em>{k === "index_tip_ratio" ? "倍" : "°"}</em>
                        </b>
                      </div>
                    ))}
                    <p className="muted">
                      離手後3時点のうち、2時点以上で推定が一致した参考値です。指先の高さは肩を基準に体幹長で補正します。
                    </p>
                    <button
                      className="text"
                      onClick={() => seek(r.release + 2 / 30)}
                    >
                      離手の約0.067秒後を見る <ChevronRight />
                    </button>
                    {file && !preview && (
                      <button onClick={redo}>この動画の手元を再取得</button>
                    )}
                  </>
                ) : (
                  specs.map(([k, name, unit, tip], i) => (
                    <div key={k} className="metric" title={tip}>
                      <i style={{ background: colors[i] }} />
                      <span>{name}</span>
                      <b>
                        {fmt(r[k], i === 3 ? 2 : 1)}
                        <em>{unit}</em>
                      </b>
                    </div>
                  ))
                )}
              </div>
              <div className="summary">
                {r.issue ? (
                  <span className="warn">{r.issue}</span>
                ) : (
                  <>
                    軌道の観測点 <strong>{r.observed} 点</strong>
                    <div className="grow" />
                    {r.reviewed ? (
                      <>
                        <Check />
                        離手確認済
                      </>
                    ) : (
                      "離手未確認"
                    )}
                  </>
                )}
              </div>
            </>
          ) : (
            <div className="blank">
              投を選んでください
              <button onClick={() => edit("add")}>
                現在のコマを離手に指定
              </button>
            </div>
          )}
        </aside>
      </div>
      <div className="controls">
        <div className="seek">
          <input
            aria-label="再生位置"
            type="range"
            step="any"
            min="0"
            max={m.duration}
            value={time}
            style={{ "--at": (time / m.duration) * 100 + "%" }}
            onChange={(e) => seek(Number(e.target.value))}
          />
          {rows.map((s) => (
            <i
              key={s.id}
              style={{ left: (s.release / m.duration) * 100 + "%" }}
            />
          ))}
        </div>
        <div className="controlrow">
          <div className="playback">
            <button className="icon" title="前のコマ" onClick={() => step(-1)}>
              <StepBack />
            </button>
            <button
              className="icon play"
              title={playing ? "一時停止" : "再生"}
              disabled={!url}
              onClick={toggle}
            >
              {playing ? <Pause /> : <Play />}
            </button>
            <button className="icon" title="次のコマ" onClick={() => step(1)}>
              <StepForward />
            </button>
            <span className="clock">
              {stamp(time)} <span>/ {stamp(m.duration)}</span>
            </span>
            <select
              aria-label="再生速度"
              value={rate}
              onChange={(e) => speed(Number(e.target.value))}
            >
              {[0.25, 0.5, 1, 1.5].map((v) => (
                <option key={v} value={v}>
                  {v}×
                </option>
              ))}
            </select>
          </div>
          <div className="jumps">
            {jumps.map(([name, t]) => (
              <button
                className="text"
                key={name}
                disabled={!Number.isFinite(t)}
                aria-pressed={Math.abs(time - t) < 0.017}
                onClick={() => seek(t)}
              >
                {name}
              </button>
            ))}
          </div>
          <div className="toggles">
            {[
              ["関節", body, bones],
              ["軌道", ball, track],
              ["全投", all, setAll],
            ].map(([name, v, set]) => (
              <label key={name}>
                <input
                  type="checkbox"
                  checked={v}
                  onChange={() => {
                    set(!v);
                    if (set === setAll) track(true);
                    if (set === track && v) setAll(false);
                  }}
                />
                {name}
              </label>
            ))}
            <button
              className="icon"
              disabled={!url}
              aria-pressed={correct}
              title="ボール位置を補正"
              onClick={() => {
                pause();
                setCorrect(!correct);
                track(true);
              }}
            >
              <ScanLine />
            </button>
          </div>
        </div>
        {correct && (
          <div className="correct line">
            <span>
              停止中の画像でボール中心をクリックしてください。コマ送りで続けられます。
            </span>
            <div className="grow" />
            <button onClick={() => point({ kind: "missing" })}>
              この点を除外
            </button>
            <button onClick={() => point(undefined)}>自動に戻す</button>
            <button className="primary" onClick={() => setCorrect(false)}>
              完了
            </button>
          </div>
        )}
      </div>
      <Traces
        series={series}
        shot={r}
        duration={m.duration}
        time={time}
        seek={seek}
      />
      <details className="summarytable">
        <summary>
          全投の記録　<span>{shots.length} 投</span>
        </summary>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>投</th>
                <th>成否</th>
                <th>離手</th>
                {specs.map(([k, name, unit]) => (
                  <th key={k}>
                    {name} ({unit})
                  </th>
                ))}
                <th>軌道点</th>
                <th>確認事項</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id} onClick={() => seek(s.release)}>
                  <td>
                    <button className="text">{no(s.id)}</button>
                  </td>
                  <td>
                    {s.outcome === 1
                      ? "成功"
                      : s.outcome === 0
                        ? "失敗"
                        : "未確認"}
                  </td>
                  <td>{stamp(s.release)}</td>
                  {specs.map(([k], i) => (
                    <td key={k}>{fmt(s[k], i === 3 ? 3 : 1)}</td>
                  ))}
                  <td>{s.observed}</td>
                  <td>
                    {[s.reviewed ? "" : "離手未確認", s.issue]
                      .filter(Boolean)
                      .join(" / ") || "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      {mode && (
        <Editor
          d={d}
          row={mode === "edit" ? row : null}
          time={f.t}
          update={update}
          close={() => edit("")}
        />
      )}
      {busy && (
        <Dialog title="手元を再取得">
          <p>{busy}</p>
        </Dialog>
      )}
    </>
  );
}
export default function Desk() {
  const [items, list] = useState(() =>
    preview ? [{ data: prepare(window.__sample), src: window.__movie }] : [],
  );
  const [active, open] = useState(""),
    [adding, add] = useState([]),
    [modal, dialog] = useState(""),
    [draft, set] = useState(null);
  const [err, warn] = useState(""),
    [busy, status] = useState(""),
    [dirty, mark] = useState(false);
  const video = useRef(null),
    json = useRef(null);
  const item = items.find((o) => id(o.data) === active) || items[0];
  const datasets = useMemo(() => items.map((o) => o.data), [items]),
    n = datasets.reduce((a, d) => a + d.shots.length, 0);
  const close = () => {
    dialog("");
    warn("");
  };
  useEffect(() => {
    if (!dirty || preview) return;
    function ask(e) {
      e.preventDefault();
      e.returnValue = "";
    }
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [dirty]);
  function update(d) {
    list((a) => a.map((o) => (id(o.data) === id(d) ? { ...o, data: d } : o)));
    mark(true);
  }
  function editMeta() {
    set({ ...item.data.meta });
    dialog("meta");
    warn("");
  }
  function apply() {
    try {
      const m = {
        ...draft,
        player_id: draft.player_id.trim(),
        session_id: draft.session_id.trim(),
      };
      const others = datasets.filter((d) => d !== item.data).map((d) => d.meta);
      guard(
        m,
        others.map((t) =>
          t.player_id === m.player_id ? { ...t, experience: m.experience } : t,
        ),
      );
      list((a) =>
        a.map((o) =>
          o === item
            ? { ...o, data: { ...o.data, meta: m } }
            : o.data.meta.player_id === m.player_id
              ? {
                  ...o,
                  data: {
                    ...o.data,
                    meta: { ...o.data.meta, experience: m.experience },
                  },
                }
              : o,
        ),
      );
      mark(true);
      close();
    } catch (e) {
      warn(e.message);
    }
  }
  function remove() {
    if (
      !confirm(
        "この動画の記録を作業から外しますか？ 未保存の編集は失われます。",
      )
    )
      return;
    list(items.filter((o) => o !== item));
    open("");
    mark(items.length > 1);
    close();
  }
  function backup() {
    try {
      save(
        "ShotLab_study.json",
        new Blob(
          Array.from(studyParts(datasets), (s) => new Blob([s])),
          { type: "application/json" },
        ),
        "application/json",
      );
      mark(false);
      warn("");
    } catch (e) {
      warn(e.message);
    }
  }
  async function load(input) {
    if (!input.length || busy || adding.length) return;
    const data = [...items],
      videos = [],
      errors = [];
    warn("");
    status("ファイルを確認しています");
    let focus = "";
    try {
      for (const file of input.filter((f) => /\.json$/i.test(f.name))) {
        try {
          const sessions = unpack(
            JSON.parse((await file.text()).replace(/^\uFEFF/, "")),
          );
          for (const d of sessions) {
            const before = data.findIndex((o) => id(o.data) === id(d));
            if (before >= 0) {
              if (
                !confirm(
                  d.meta.filename + " は作業中です。保存した記録に戻しますか？",
                )
              )
                continue;
              data[before] = { ...data[before], data: d };
            } else data.push({ data: d });
            focus = id(d);
          }
        } catch (e) {
          errors.push(file.name + "　" + e.message);
        }
      }
      for (const file of input.filter((f) => !/\.json$/i.test(f.name))) {
        try {
          if (
            !file.type.startsWith("video/") &&
            !/\.(mp4|m4v|mov|webm)$/i.test(file.name)
          )
            throw Error("動画か作業JSONを選択してください。");
          const missing = data.some((o) => !o.file && !o.src);
          const hash = missing ? await sha256(await file.arrayBuffer()) : "";
          const pos = data.findIndex((o) => id(o.data) === hash);
          if (pos >= 0) {
            data[pos] = { ...data[pos], file };
            focus = hash;
          } else if (preview)
            throw Error(
              "プレビューでは読み込んだ記録と一致する原動画だけを開けます。新規解析はGitHub版で行えます。",
            );
          else videos.push(file);
        } catch (e) {
          errors.push(file.name + "　" + e.message);
        }
      }
      list(data);
      if (focus) open(focus);
      add(videos);
      warn(errors.join(" / "));
    } finally {
      status("");
    }
  }
  const input = (e) => {
    const a = Array.from(e.target.files);
    e.target.value = "";
    load(a);
  };
  const picker = () => video.current.click();
  return (
    <main
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (!modal) load([...e.dataTransfer.files]);
      }}
    >
      <input
        type="file"
        hidden
        multiple
        ref={video}
        accept="video/*,.mp4,.mov,.m4v,.webm"
        onChange={input}
      />
      <input
        type="file"
        hidden
        multiple
        ref={json}
        accept=".json,application/json"
        onChange={input}
      />
      <header>
        <div className="wrap bar">
          <Brand />
          {preview && <small className="preview">プレビュー</small>}
          {item && (
            <div className="selector">
              <FileVideo />
              <select
                aria-label="動画を切替"
                value={id(item.data)}
                onChange={(e) => open(e.target.value)}
              >
                {items.map((o, i) => (
                  <option key={id(o.data)} value={id(o.data)}>
                    {o.data.meta.filename}　{o.data.shots.length}投　
                    {items.length > 1
                      ? o.data.meta.player_id + " / " + o.data.meta.session_id
                      : ""}
                  </option>
                ))}
              </select>
              <ChevronDown />
            </div>
          )}
          <div className="grow" />
          {items.length > 0 && (
            <small className="count">
              {items.length} 動画　{n} 投
            </small>
          )}
          {!preview && (
            <button onClick={picker}>
              <Plus />
              動画を追加
            </button>
          )}
          <button
            title="作業ファイルを読み込む"
            className="tool"
            onClick={() => json.current.click()}
          >
            <FolderOpen />
            <span>作業読込</span>
          </button>
          <button
            title="全動画の作業を保存"
            className="tool"
            disabled={!item}
            onClick={backup}
          >
            <Save />
            <span>作業保存</span>
            {dirty && <i />}
          </button>
          <button
            className="primary"
            aria-label="CSV出力・説明書"
            onClick={() => {
              document.querySelector(".film video")?.pause();
              warn("");
              dialog("csv");
            }}
          >
            <Download />
            CSV・説明書
          </button>
        </div>
      </header>
      <div className="wrap">
        {err && !modal && (
          <div className="notice warn" role="alert">
            {err}
            <button className="icon" onClick={() => warn("")}>
              <X />
            </button>
          </div>
        )}
        {item ? (
          <Review
            key={id(item.data)}
            item={item}
            update={update}
            editMeta={editMeta}
            pickFile={picker}
            alertUser={warn}
          />
        ) : (
          <section className="empty">
            <div>
              <Film size={35} />
              <h1>フリースローの動作解析</h1>
              <p>動画をここにドロップするか、まとめて選択してください。</p>
              <button className="primary" onClick={picker}>
                <Plus />
                動画を選択
              </button>{" "}
              <button onClick={() => json.current.click()}>
                <FolderOpen />
                作業を再開
              </button>
              <p className="muted">
                MP4 推奨　／　1動画に複数投を収録できます。
                <br />
                選手IDとセットIDを付けて、全動画を1つのCSVにまとめます。
              </p>
            </div>
          </section>
        )}
        <footer>
          <span>ShotLab　0.6.0</span>
          <span>
            {preview
              ? "確認用プレビュー　新しい動画の解析はGitHub版で行えます。"
              : "作業の続きは、保存したJSONと元の動画から再開できます。"}
          </span>
        </footer>
      </div>
      {adding.length > 0 && (
        <Batch
          files={adding}
          items={items}
          close={() => add([])}
          commit={(o) => {
            list((a) => [...a, o]);
            open(id(o.data));
            mark(true);
          }}
        />
      )}
      {busy && (
        <Dialog title={busy}>
          <progress />
        </Dialog>
      )}
      {modal === "csv" && (
        <Exports
          datasets={datasets}
          close={close}
          jump={(d) => {
            open(id(d));
            close();
          }}
          save={save}
        />
      )}
      {modal === "meta" && (
        <Dialog title="動画と選手情報" close={close}>
          <p className="muted">{draft.filename}</p>
          <Identity m={draft} set={set} />
          <p className="muted">
            撮影投数は任意です。登録した投数との照合に使います。経験区分は同じ選手IDの全動画に反映します。投球側を変更した場合は手元の参考値を再取得してください。
          </p>
          {err && <p className="warn">{err}</p>}
          <div className="dialogbottom">
            <button className="danger" onClick={remove}>
              <Trash2 />
              作業から外す
            </button>
            <div className="grow" />
            <button className="primary" onClick={apply}>
              適用
            </button>
          </div>
        </Dialog>
      )}
    </main>
  );
}
