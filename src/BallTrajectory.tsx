// @ts-nocheck
import React from "react";
export default function BallTrajectory({ data, shot, time, onSeek }) {
  const frames = data.frames.filter(
    (f) => !shot || (f.t >= shot.start && f.t <= shot.end),
  );
  const observed = frames.filter((f) => f.ball);
  const anchors = frames.filter((f) =>
    ["point", "assumed"].includes(f.ball_edit?.kind),
  );
  const fit = data.ball_fits?.find((f) => f.shot_id === shot?.id);
  const fitLabels = {
    insufficient_observations:
      "自動候補が不足しています。3点を指定して復元できます。",
    no_valid_parabola:
      "自動候補が飛行軌道につながりません。3点を指定するか、点を修正してください。",
    anchors_too_close:
      "指定した時刻が近すぎます。飛行の前半・中間・後半へ点を離してください。",
    inconsistent_anchors:
      "点が放物線に整合しません。時刻・位置・リング接触前かを確認してください。",
    insufficient_flight_span:
      "飛行の時間範囲が不足しています。離れた時刻の点を追加してください。",
  };
  return (
    <div className="ball-trajectory">
      <div className="ball-trajectory-heading">
        <strong>{shot ? `SHOT ${shot.id} の軌道` : "ボールの軌道"}</strong>
        <span>
          観測 {observed.length} 点 / 指定 {anchors.length} 点
        </span>
      </div>
      {fit && (
        <p role="status">
          {fit.status === "fitted"
            ? `放物線を復元：${fit.start_s.toFixed(3)}〜${fit.end_s.toFixed(3)}秒。${fit.n_assumed ? "仮定点を含む推定です。" : "観測候補に基づく補間です。"}${fit.n_inliers === 3 ? "3点だけのため精度は検証できません。" : ""}`
            : (fitLabels[fit.status] ?? "軌道を確認してください。")}
        </p>
      )}
      {anchors.length > 0 && (
        <div className="ball-anchor-list">
          {anchors.map((f) => (
            <button
              className="button small"
              key={f.i}
              onClick={() => onSeek(f.t + 0.001)}
            >
              {f.t.toFixed(3)}秒 ·{" "}
              {f.ball_edit.kind === "assumed" ? "仮定" : "観測"}点
            </button>
          ))}
        </div>
      )}
      <p>
        {observed.length
          ? "軌道は左の動画にオレンジ色で重ねます。「ボール軌道を重ねる」で表示を切り替えられます。時刻ボタンを押すと指定点へ移動します。"
          : "自動観測がなくても、3時刻の点から放物線を復元できます。紫の丸は仮定点です。"}
      </p>
      <small>
        画像上のXY座標（左上が原点・Yは下向き）。実空間の3D軌道ではありません。
      </small>
    </div>
  );
}
