// No implicit assignment to the same person based on upload order.
export function proposedMetadata(files, prior = []) {
  const identified = files.map((f) =>
    f.name.match(/(?:^|[^a-z0-9])(P\d+)[ _-]+(S\d+)(?!\d)/i),
  );
  const ids = new Set(prior.map((m) => m.player_id.trim().toUpperCase()));
  for (const match of identified) if (match) ids.add(match[1].toUpperCase());
  let i = 1;
  return identified.map((match) => {
    let player;
    if (match) player = match[1].toUpperCase();
    else {
      do {
        player = "P" + String(i++).padStart(2, "0");
      } while (ids.has(player));
      ids.add(player);
    }
    const prev = prior.find((m) => m.player_id.trim() === player);
    return {
      player_id: player,
      session_id: match?.[2].toUpperCase() ?? "S01",
      expected_shots: "",
      experience: prev?.experience ?? "unknown",
      shooting_hand: prev?.shooting_hand ?? "right",
      goal_side: prev?.goal_side ?? "right",
    };
  });
}
export function expected(m) {
  const a = String(m.expected_shots ?? "").trim();
  if (a === "") return null;
  if (!/^\d+$/.test(a) || !Number.isSafeInteger(Number(a)) || Number(a) < 1)
    throw Error("撮影投数は1以上の整数で入力するか、空欄にしてください。");
  return Number(a);
}
export function countProblem(d) {
  const n = d.shots.length;
  let e;
  try {
    e = expected(d.meta);
  } catch (err) {
    return err.message;
  }
  if (!n) return "0投です。投を追加するか、出力対象から外してください。";
  return e != null && n !== e
    ? "撮影 " + e + " 投に対して登録 " + n + " 投です。映像と照合してください。"
    : "";
}
