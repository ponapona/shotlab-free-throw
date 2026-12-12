import React, { useRef, useState, useEffect } from "react";
import { X, FileVideo2, Copy } from "lucide-react";
import { groupText, prepare } from "../public/study.mjs";
import { sha256 } from "../public/file-hash.mjs";
import {
  proposedMetadata,
  expected,
  countProblem,
} from "../public/batches.mjs";

const both = { right: "右", left: "左" };
export function Identity({ m, set }) {
  const sel = (key, name, labels) => (
    <label>
      {name}
      <select
        value={m[key] || ""}
        onChange={(e) => set({ ...m, [key]: e.target.value })}
      >
        {!labels[m[key]] && <option value="">選択</option>}
        {Object.entries(labels).map(([k, t]) => (
          <option key={k} value={k}>
            {t}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <div className="identity">
      <label>
        選手ID
        <input
          maxLength={32}
          placeholder="P01"
          value={m.player_id}
          onChange={(e) => set({ ...m, player_id: e.target.value })}
        />
      </label>
      <label>
        セットID
        <input
          maxLength={32}
          placeholder="S01"
          value={m.session_id}
          onChange={(e) => set({ ...m, session_id: e.target.value })}
        />
      </label>
      {sel("experience", "経験区分", groupText)}
      {sel("shooting_hand", "投球側", both)}
      {sel("goal_side", "ゴール方向", both)}
      <label>
        撮影投数
        <input
          inputMode="numeric"
          type="text"
          placeholder="任意"
          value={m.expected_shots ?? ""}
          onChange={(e) => set({ ...m, expected_shots: e.target.value })}
        />
      </label>
    </div>
  );
}
export function Dialog({ children, title, close, large = false }) {
  const el = useRef(null);
  useEffect(() => {
    const d = el.current;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      className={large ? "wide" : ""}
      ref={el}
      onCancel={(e) => {
        e.preventDefault();
        close?.();
      }}
    >
      <div className="dialogtop">
        <h2>{title}</h2>
        <div className="grow" />
        {close && (
          <button title="閉じる" onClick={close} className="icon">
            <X />
          </button>
        )}
      </div>
      {children}
    </dialog>
  );
}
export function guard(meta, others) {
  expected(meta);
  const p = meta.player_id.trim(),
    s = meta.session_id.trim();
  if (!p || !s) throw Error("選手IDとセットIDを入力してください。");
  if (!both[meta.shooting_hand] || !both[meta.goal_side])
    throw Error("投球側とゴール方向を選択してください。");
  if (others.some((m) => m.player_id.trim() === p && m.session_id.trim() === s))
    throw Error(p + " / " + s + " は登録済みです。IDを変更してください。");
  if (
    others.some(
      (m) => m.player_id.trim() === p && m.experience !== meta.experience,
    )
  )
    throw Error(p + " の経験区分が異なります。設定をそろえてください。");
}
const full = [0, 0, 1, 1];
export function Batch({ files, items, commit, close }) {
  const [rows, setRows] = useState(() => {
    const metas = proposedMetadata(
      files,
      items.map((o) => o.data.meta),
    );
    return files.map((file, i) => ({
      file,
      meta: metas[i],
      roi: full,
      ballRoi: full,
      state: "待機",
    }));
  });
  const [ix, pick] = useState(0),
    [field, which] = useState("roi"),
    [hands, useHands] = useState(true),
    [busy, run] = useState(false),
    [err, warn] = useState(""),
    [progress, setProgress] = useState([0, ""]),
    [url, link] = useState("");
  const ctl = useRef(null),
    drag = useRef(null),
    row = rows[ix],
    box = row[field];
  useEffect(() => {
    const u = URL.createObjectURL(row.file);
    link(u);
    return () => URL.revokeObjectURL(u);
  }, [row.file]);
  const patch = (i, v) =>
    setRows((cur) => cur.map((r, j) => (i === j ? { ...r, ...v } : r)));
  function selection(e, start) {
    if (busy || row.done) return;
    const b = e.currentTarget.getBoundingClientRect(),
      x = Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)),
      y = Math.max(0, Math.min(1, (e.clientY - b.top) / b.height));
    if (start) {
      drag.current = [x, y];
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    if (!drag.current) return;
    const [u, v] = drag.current;
    if (Math.abs(u - x) > 0.04 && Math.abs(v - y) > 0.04)
      patch(ix, {
        [field]: [
          Math.min(u, x),
          Math.min(v, y),
          Math.max(u, x),
          Math.max(v, y),
        ],
      });
  }
  async function launch() {
    warn("");
    const seen = items.map((a) => a.data.meta);
    for (const [i, r] of rows.entries())
      if (!r.done) {
        try {
          guard(r.meta, seen);
          seen.push(r.meta);
        } catch (e) {
          pick(i);
          warn(e.message);
          return;
        }
      }
    run(true);
    const controller = new AbortController();
    ctl.current = controller;
    const loaded = new Set(items.map((a) => a.data.meta.source_sha256)),
      errors = [];
    const signal = controller.signal;
    let analyzer;
    try {
      analyzer = await import(
        /* @vite-ignore */ new URL("analyzer.mjs", document.baseURI).href
      );
    } catch (e) {
      warn("解析モジュールを開けません。公開用ファイルを確認してください。");
      run(false);
      return;
    }
    for (const [i, r] of rows.entries()) {
      if (r.done || signal.aborted) continue;
      pick(i);
      patch(i, { state: "処理中" });
      setProgress([0, "動画を確認しています"]);
      try {
        const hash = await sha256(await r.file.arrayBuffer());
        if (loaded.has(hash)) throw Error("同じ動画が登録済みです。");
        let d = await analyzer.analyzeVideo(r.file, {
          roi: r.roi,
          ballRoi: r.ballRoi,
          fps: 30,
          trackBall: true,
          signal,
          onProgress: (p, t) => setProgress([p * (hands ? 0.91 : 1), t]),
        });
        Object.assign(d.meta, r.meta, {
          player_id: r.meta.player_id.trim(),
          session_id: r.meta.session_id.trim(),
        });
        d = prepare(d);
        let issue = countProblem(d);
        if (d.meta.ball_detection?.status === "error")
          issue += " ボール検出を確認";
        if (hands && d.shots.length) {
          try {
            const mod = await import(
              /* @vite-ignore */ new URL("hands.mjs", document.baseURI).href
            );
            d = await mod.trackHands(r.file, d, {
              signal,
              onProgress: (p, t) => setProgress([0.91 + 0.09 * p, t]),
            });
          } catch (e) {
            if (signal.aborted) throw e;
            issue += " 手元は未取得";
          }
        }
        if (signal.aborted) throw Error("中断");
        if (issue) errors.push(r.file.name + "　" + issue);
        loaded.add(hash);
        commit({ file: r.file, data: d });
        patch(i, {
          done: true,
          state: d.shots.length + "投" + (issue ? " ※" : ""),
        });
      } catch (e) {
        patch(i, { state: signal.aborted ? "中断" : "要確認" });
        if (!signal.aborted) errors.push(r.file.name + "　" + e.message);
      }
    }
    run(false);
    setProgress([0, ""]);
    if (errors.length || signal.aborted)
      warn(errors.join(" / ") || "中断しました。完了分は残っています。");
    else close();
  }
  return (
    <Dialog
      title={"動画を追加　" + rows.length + " 本"}
      close={busy ? null : close}
      large
    >
      <div className="queue">
        <div className="queuelist">
          {rows.map((r, i) => (
            <button
              disabled={busy}
              key={i}
              aria-pressed={i === ix}
              onClick={() => pick(i)}
            >
              <FileVideo2 size={15} />
              <span>
                {r.file.name}
                <small>
                  {r.meta.player_id} / {r.meta.session_id}
                </small>
              </span>
              <em>{r.state}</em>
            </button>
          ))}
        </div>
        <div className="rightform">
          <fieldset disabled={busy || row.done}>
            <Identity
              m={row.meta}
              set={(meta) =>
                setRows((all) =>
                  all.map((o, j) =>
                    j === ix
                      ? { ...o, meta }
                      : !o.done &&
                          o.meta.player_id === meta.player_id &&
                          meta.experience !== row.meta.experience
                        ? {
                            ...o,
                            meta: { ...o.meta, experience: meta.experience },
                          }
                        : o,
                  ),
                )
              }
            />
            <div className="line roirow">
              <div className="seg">
                {[
                  ["roi", "全身"],
                  ["ballRoi", "ボール"],
                ].map(([k, v]) => (
                  <button
                    key={k}
                    onClick={() => which(k)}
                    aria-pressed={field === k}
                  >
                    {v}
                  </button>
                ))}
              </div>
              <div className="grow" />
              <button
                className="text"
                onClick={() => patch(ix, { [field]: full })}
              >
                範囲を戻す
              </button>
            </div>
            <div
              className="roi"
              onPointerDown={(e) => {
                if (!row.done) selection(e, true);
              }}
              onPointerMove={(e) => selection(e, false)}
              onPointerUp={() => (drag.current = null)}
              onPointerCancel={() => (drag.current = null)}
            >
              <video
                playsInline
                muted
                src={url}
                onLoadedMetadata={(e) =>
                  (e.target.currentTime = Math.min(0.3, e.target.duration / 2))
                }
              />
              <div
                style={{
                  left: box[0] * 100 + "%",
                  top: box[1] * 100 + "%",
                  width: (box[2] - box[0]) * 100 + "%",
                  height: (box[3] - box[1]) * 100 + "%",
                }}
              />
            </div>
            <p className="muted">
              画面をドラッグして
              {field === "roi"
                ? "腕を伸ばした姿から足先まで"
                : "離手からリングまでの軌道全体"}
              を囲みます。初期値は画面全体です。
            </p>
            <div className="line">
              <label className="switch">
                <input
                  type="checkbox"
                  checked={hands}
                  onChange={(e) => useHands(e.target.checked)}
                />
                手元の参考値を取得
              </label>
              <div className="grow" />
              <button
                className="text"
                onClick={() =>
                  setRows((old) =>
                    old.map((o) =>
                      o.done ? o : { ...o, roi: row.roi, ballRoi: row.ballRoi },
                    ),
                  )
                }
              >
                <Copy size={14} />
                範囲を全動画に適用
              </button>
            </div>
          </fieldset>
        </div>
      </div>
      {err && <p className="warn">{err}</p>}
      {busy ? (
        <>
          <progress max="1" value={progress[0]} />
          <div className="line">
            <span>
              {ix + 1}/{rows.length}　{progress[1]}
            </span>
            <div className="grow" />
            <button onClick={() => ctl.current?.abort()}>中断</button>
          </div>
        </>
      ) : (
        <div className="dialogbottom">
          <p>
            P01_S03
            などの表記がない動画には個別の仮IDを付けます。撮影投数を入れると検出数と照合できます。
          </p>
          <button
            className="primary"
            onClick={rows.every((r) => r.done) ? close : launch}
          >
            {rows.every((r) => r.done) ? "完了" : "順番に解析"}
          </button>
        </div>
      )}
    </Dialog>
  );
}
