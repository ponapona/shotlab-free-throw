// The UI, CLI and dictionary all use these exact field definitions.
import { csv } from "./engine.mjs";
import { groupText, checkDatasets, tables, storable } from "./study.mjs";
export const labels = {
  features: "特徴量",
  computation: "計算確認",
  waves: "波形",
  trajectory: "ボール軌道",
  hands: "手元参考値",
};
const id = {
  player_id: [
    "選手ID",
    "識別子",
    "同じ人には全動画で同じIDを使います。",
    "例　P01",
  ],
  set_id: [
    "セットID",
    "識別子",
    "同じ選手の動画を区別します。1動画につき1セットです。",
    "例　S01、S02、S03",
  ],
  shot_id: [
    "投番号",
    "識別子",
    "セット内で各投を区別します。後から追加・削除すると番号が連続しないことがあります。",
    "投数は行数で数えます。時系列順に見るときは離手時刻を使います。",
  ],
};
const check = [
  "離手確認済み",
  "0／1",
  "映像で離手時刻を確認したかを示します。",
  "1は確認済み、0は未確認。成否の確認とは別です。",
];
const time = {
  frame: [
    "フレーム番号",
    "コマ",
    "動画内の標本番号です。0から始まります。",
    "ブラウザ版では30 Hzで標本化した番号です。",
  ],
  t_s: [
    "動画時刻_秒",
    "秒",
    "動画先頭からの経過時間です。",
    "動画ごとに0から始まります。",
  ],
};
const lag = [
  "膝と肘の伸展時間差_ms",
  "ミリ秒",
  "膝と肘のどちらが先に伸び幅の半分に達したかを表します。",
  "（肘の伸展中点時刻 − 膝の伸展中点時刻）× 1000。正は膝が先、負は肘が先、0は同時です。",
];
const height = [
  "手首の相対高_体幹長比",
  "倍",
  "肩から見た手首の高さを体幹長を基準に表します。",
  "（肩の縦座標 − 手首の縦座標）÷ 同じ側の肩と腰の距離。離手と前後各1コマの中央値です。",
];
const cols = {
  features: {
    ...id,
    experience: [
      "経験区分",
      "分類",
      "研究で定めた基準で登録した区分です。",
      "初心者、経験者、未登録。英語出力は beginner、experienced、unknown。",
    ],
    shooting_hand: [
      "投球側",
      "分類",
      "動作の測定に使う身体の側です。",
      "右、左。英語出力は right、left。",
    ],
    success: [
      "成否",
      "0／1",
      "映像で確認したシュート結果です。",
      "成功は1、失敗は0、未確認は空欄です。",
    ],
    release_s: [
      "離手時刻_秒",
      "秒",
      "動画の先頭からボールが手を離れるまでの時刻です。",
      "確認前は自動候補です。動作の所要時間とは異なります。",
    ],
    knee_min_deg: [
      "膝の最小内角_度",
      "度",
      "沈み込みの深さを表します。小さいほど深く曲げています。",
      "腰・膝・足首の内角。離手の27～4コマ前で最小の値です。",
    ],
    trunk_deg: [
      "体幹の前傾角_度",
      "度",
      "離手時の体幹が鉛直線からどれだけ傾いたかを表します。",
      "腰から肩へ引いた線と上向き鉛直線の角度。ゴール側が正、反対側が負です。",
    ],
    elbow_max_deg: [
      "肘の最大内角_度",
      "度",
      "離手付近で肘がどこまで伸びたかを表します。",
      "肩・肘・手首の内角。離手の1コマ前～2コマ後の最大値。180度に近いほどまっすぐです。",
    ],
    wrist_height_ratio: height,
    lag_ms: lag,
    release_checked: check,
    quality_note: [
      "測定上の注意",
      "文字",
      "角度の欠測や測定範囲の端で最小となった場合などに表示します。",
      "空欄は自動チェックで指摘なし。精度や目視確認を保証しません。",
    ],
  },
  computation: {
    ...id,
    knee50_s: [
      "膝の伸展中点時刻_秒",
      "秒",
      "膝が伸び幅の半分の角度に達した動画内の時刻です。",
      "最小角とその後の最大角の平均を、最後に上向きに通過した時刻です。",
    ],
    elbow50_s: [
      "肘の伸展中点時刻_秒",
      "秒",
      "肘が伸び幅の半分の角度に達した動画内の時刻です。",
      "膝と同じ計算法です。各関節で伸び幅を決めます。",
    ],
    lag_ms: lag,
    wrist_before: [
      "離手前の手首相対高_体幹長比",
      "倍",
      "離手の約1コマ前の手首相対高です。",
      "各コマで肩からの高さを体幹長で割ります。",
    ],
    wrist_at: [
      "離手時の手首相対高_体幹長比",
      "倍",
      "離手に最も近いコマの手首相対高です。",
      "中央値と異なることがあります。",
    ],
    wrist_after: [
      "離手後の手首相対高_体幹長比",
      "倍",
      "離手の約1コマ後の手首相対高です。",
      "各コマで肩からの高さを体幹長で割ります。",
    ],
    wrist_height_ratio: height,
  },
  waves: {
    ...id,
    ...time,
    from_release_s: [
      "離手からの時間_秒",
      "秒",
      "離手を基準とする相対時刻です。",
      "動画時刻 − 離手時刻。離手前は負、離手後は正です。",
    ],
    knee_deg: [
      "膝の内角_度",
      "度",
      "各コマの腰・膝・足首の角度です。",
      "平滑化前。膝で曲がる内側の角度です。",
    ],
    elbow_deg: [
      "肘の内角_度",
      "度",
      "各コマの肩・肘・手首の角度です。",
      "平滑化前。肘で曲がる内側の角度です。",
    ],
    trunk_deg: [
      "体幹の前傾角_度",
      "度",
      "各コマの鉛直線に対する体幹の傾きです。",
      "平滑化前。ゴール方向が正です。",
    ],
    wrist_height_ratio: [
      height[0],
      "倍",
      "各コマで肩から見た手首の高さを体幹長で割った値です。",
      "画像は下向きが正なので、肩の縦座標から手首の縦座標を引きます。",
    ],
  },
  trajectory: {
    ...id,
    ...time,
    observed_x_px: [
      "ボール中心の観測X_px",
      "px",
      "軌道に採用した球中心の横座標です。",
      "左端から右が正。補正した点を含みます。",
    ],
    observed_y_px: [
      "ボール中心の観測Y_px",
      "px",
      "軌道に採用した球中心の縦座標です。",
      "上端から下が正。補正した点を含みます。",
    ],
    fit_x_px: [
      "ボール中心の推定X_px",
      "px",
      "近似軌道から計算した横座標です。",
      "時間の一次式。観測がない時刻でも推定値を持つ場合があります。",
    ],
    fit_y_px: [
      "ボール中心の推定Y_px",
      "px",
      "近似軌道から計算した縦座標です。",
      "時間の二次式。実空間の高さとは異なります。",
    ],
    source_width: [
      "動画の幅_px",
      "px",
      "元動画の横の画素数です。",
      "画像の左上を原点とします。",
    ],
    source_height: [
      "動画の高さ_px",
      "px",
      "元動画の縦の画素数です。",
      "撮影位置・倍率が違う動画間で画素数を直接比較できません。",
    ],
    assumed_count: [
      "軌道の仮定点数",
      "点",
      "この投で近似に使われた仮定点の総数です。",
      "旧版の仮定点も含みます。各行で同じ数が繰り返されるため合計しません。",
    ],
  },
  hands: {
    ...id,
    hand_frames: [
      "手元の処理時点数",
      "0～3",
      "離手後の3時点で処理した時点数です。",
      "検出できなかった時点も含みます。",
    ],
    wrist_bend_deg: [
      "手首の曲がり角_度",
      "度",
      "前腕の延長線と手の向きのずれの大きさです。",
      "180度 − 肘・手首・中指付け根の内角。曲がる方向は区別しません。",
    ],
    wrist_valid_n: [
      "手首角の有効時点数",
      "0～3",
      "手首角の採用基準を満たした時点数です。",
      "2時点以上で角度を出します。",
    ],
    index_pip_deg: [
      "人差し指の第2関節内角_度",
      "度",
      "人差し指の先から2番目の関節の内角です。",
      "付け根・第2関節・第1関節のなす角。180度に近いほど伸びています。",
    ],
    index_valid_n: [
      "指関節角の有効時点数",
      "0～3",
      "第2関節角の採用基準を満たした時点数です。",
      "2時点以上で角度を出します。",
    ],
    index_tip_ratio: [
      "離手後の人差し指先の相対高_体幹長比",
      "倍",
      "離手直後に肩から見た人差し指先の高さです。",
      "（肩の縦座標 − 指先の縦座標）÷ 体幹長。離手後約33・67・100 msの有効値を平均します。",
    ],
    tip_valid_n: [
      "指先相対高の有効時点数",
      "0～3",
      "指先の位置の採用基準を満たした時点数です。",
      "2時点以上で相対高を出します。指関節角の有効時点数とは異なります。",
    ],
    release_checked: check,
  },
};
export { cols };
export const title = (key, lang = "ja") =>
  "ShotLab_" + (lang === "ja" ? labels[key] : key) + ".csv";
export function dictionary() {
  return Object.entries(cols).flatMap(([table, fields]) =>
    Object.entries(fields).map(([key, [name, unit, meaning, rule]]) => ({
      日本語ファイル名: title(table),
      日本語列名: name,
      英語列名: key,
      "単位・形式": unit,
      何を表すか: meaning,
      "計算方法・読み方": rule,
    })),
  );
}
export function formatTable(key, rows, lang = "ja") {
  const entries = Object.entries(cols[key]);
  const header = entries.map(([k, [jp]]) => (lang === "ja" ? jp : k));
  const localized =
    lang === "ja"
      ? rows.map((r) =>
          Object.fromEntries(
            entries.map(([k, [jp]]) => [
              jp,
              k === "experience"
                ? groupText[r[k]]
                : k === "shooting_hand"
                  ? { left: "左", right: "右" }[r[k]]
                  : r[k],
            ]),
          ),
        )
      : rows;
  return csv(localized, header);
}
// Build chunks one recording at a time to avoid materializing every timestamp
// and every export format for the whole project when only one table is needed.
export function* exportParts(items, key, lang = "ja") {
  checkDatasets(items);
  let first = true;
  for (const d of items) {
    const rows = tables([d], key)[key];
    if (!rows.length) continue;
    const s = formatTable(key, rows, lang);
    yield first ? s : "\r\n" + s.slice(s.indexOf("\r\n") + 2);
    first = false;
  }
}
export function* studyParts(items) {
  yield '{"schema":"shotlab/study-5","sessions":[';
  for (const [i, d] of items.entries()) {
    if (i) yield ",";
    yield JSON.stringify(storable(d));
  }
  yield "]}";
}
