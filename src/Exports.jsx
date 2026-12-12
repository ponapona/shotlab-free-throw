import React, { useState, useMemo } from "react";
import { BookOpen, ArrowDownToLine, Table2, ChevronRight } from "lucide-react";
import { Dialog } from "./Batch";
import { countProblem } from "../public/batches.mjs";
import { dictionary, exportParts, title } from "../public/columns.mjs";
import { csv } from "../public/engine.mjs";
import { measure, keys } from "../public/form.mjs";
import { checkDatasets } from "../public/study.mjs";

const tables = [
  ["features", "投ごとの特徴量", "1投1行。フォーム5項目・成否・選手情報"],
  ["computation", "計算の確認", "膝と肘の中点時刻・離手前後の手首の高さ"],
  ["waves", "動作波形", "各コマの膝・肘・体幹・手首"],
  ["trajectory", "ボール軌道", "球中心の観測点・推定点"],
  ["hands", "手元の参考値", "手首と指の角度・指先の相対高"],
];
export function Exports({ datasets, close, jump, save }) {
  const [lang, setLang] = useState("ja"),
    [excluded, exclude] = useState(() => new Set()),
    [error, alert] = useState(""),
    [running, wip] = useState("");
  const included = datasets.filter((d) => !excluded.has(d));
  const n = included.reduce((s, d) => s + d.shots.length, 0);
  const unchecked = included.reduce(
    (s, d) =>
      s + d.shots.filter((t) => t.outcome == null || !t.timing_reviewed).length,
    0,
  );
  const incomplete = useMemo(
    () =>
      datasets.map(
        (d) =>
          d.shots.filter((s) => {
            const z = measure(d.frames, d.meta, s);
            return keys.some((k) => !Number.isFinite(z[k]));
          }).length,
      ),
    [datasets],
  );
  const missing = incomplete.reduce(
    (a, v, i) => a + (excluded.has(datasets[i]) ? 0 : v),
    0,
  );
  const alerts = datasets.map((d) => countProblem(d));
  let problem = "";
  if (included.length)
    try {
      checkDatasets(included);
    } catch (e) {
      problem = e.message;
    }
  else if (datasets.length) problem = "出力する動画を選択してください。";
  async function download(key) {
    alert("");
    wip("出力を準備しています");
    try {
      const parts = [];
      for (const piece of exportParts(included, key, lang)) {
        parts.push(new Blob([piece]));
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
      if (!parts.length)
        throw Error(
          "出力できる記録がありません。該当する投を確認してください。",
        );
      save(
        title(key, lang),
        new Blob(parts, { type: "text/csv;charset=utf-8" }),
      );
    } catch (e) {
      alert(e.message);
    } finally {
      wip("");
    }
  }
  return (
    <Dialog title="CSV出力・説明書" close={running ? null : close}>
      <div className="guidebuttons">
        <a
          href={window.__guide || "./docs/ShotLab_guide_ja.pdf"}
          download="ShotLab_カラム説明書.pdf"
        >
          <BookOpen />
          <div>
            カラム説明書<small>図と計算例付き・PDF</small>
          </div>
          <ArrowDownToLine />
        </a>
        <button onClick={() => save("ShotLab_列一覧.csv", csv(dictionary()))}>
          <Table2 />
          <div>
            列一覧<small>日英対応・CSV</small>
          </div>
          <ArrowDownToLine />
        </button>
      </div>
      {datasets.length > 0 ? (
        <>
          <div className="exportbar line">
            <h2>
              {included.length} 動画　{n} 投
            </h2>
            <div className="grow" />
            <div className="seg" aria-label="列名の言語">
              <button
                disabled={!!running}
                aria-pressed={lang === "ja"}
                onClick={() => setLang("ja")}
              >
                日本語
              </button>
              <button
                disabled={!!running}
                aria-pressed={lang === "en"}
                onClick={() => setLang("en")}
              >
                英語列名
              </button>
            </div>
          </div>
          <details
            className="inclusion"
            open={alerts.some(Boolean) || undefined}
          >
            <summary>
              出力する動画と投数を確認　
              <span>
                {excluded.size
                  ? "対象外 " + excluded.size + " 件"
                  : unchecked
                    ? "離手・成否の要確認 " + unchecked + " 投"
                    : "全動画を選択中"}
              </span>
            </summary>
            <div className="checkclip">
              {datasets.map((d, i) => (
                <div className="pickclip" key={d.meta.source_sha256}>
                  <label>
                    <input
                      type="checkbox"
                      disabled={!!running}
                      checked={!excluded.has(d)}
                      onChange={() => {
                        const c = new Set(excluded);
                        if (!c.delete(d)) c.add(d);
                        exclude(c);
                        alert("");
                      }}
                    />
                    <span>
                      {d.meta.player_id} / {d.meta.session_id}
                      <small>{d.meta.filename}</small>
                    </span>
                  </label>
                  <strong>{d.shots.length} 投</strong>
                  <button
                    className="text"
                    disabled={!!running}
                    onClick={() => jump(d)}
                  >
                    開く
                    <ChevronRight />
                  </button>
                  {alerts[i] && <div className="countnote">{alerts[i]}</div>}
                  {incomplete[i] > 0 && (
                    <div className="countnote">
                      動作の欠測 {incomplete[i]}{" "}
                      投。対象選手の範囲と離手時刻をご確認ください。
                    </div>
                  )}
                </div>
              ))}
            </div>
          </details>
          {missing > 0 && (
            <p className="warn">
              動作5項目に欠測がある {missing}{" "}
              投も、該当する値を空欄にして出力します。
            </p>
          )}
          {problem && (
            <p className="warn" role="alert">
              {problem}
            </p>
          )}
          <div className="downloadlist">
            {tables.map(([key, label, hint]) => (
              <button
                key={key}
                disabled={!!running || !!problem}
                onClick={() => download(key)}
              >
                <div>
                  {label}
                  <small>{hint}</small>
                </div>
                <div className="grow" />
                <span>{title(key, lang).slice(8)}</span>
                <ArrowDownToLine />
              </button>
            ))}
          </div>
          <p className="muted">
            {running ||
              "成否は成功が1、失敗が0、未確認は空欄です。欠測値は空欄で出力します。"}
          </p>
          {error && <p className="warn">{error}</p>}
        </>
      ) : (
        <p className="muted">
          動画か保存した作業を開くと、ここから日本語のCSVを出力できます。
        </p>
      )}
    </Dialog>
  );
}
