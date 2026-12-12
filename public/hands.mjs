import { sha256 } from "./file-hash.mjs";
import { closest } from "./study.mjs";
const url = (p) => new URL(p, import.meta.url).href;
const check = (s) => {
  if (s?.aborted) throw new DOMException("中断", "AbortError");
};
function wait(v, key, signal) {
  return new Promise((ok, no) => {
    const done = (e) => {
      clearTimeout(t);
      v.removeEventListener(key, yes);
      v.removeEventListener("error", bad);
      signal?.removeEventListener("abort", abort);
      e ? no(e) : ok();
    };
    const yes = () => done(),
      bad = () => done(Error("手元のフレームを取得できません")),
      abort = () => done(new DOMException("中断", "AbortError"));
    const t = setTimeout(bad, 20000);
    v.addEventListener(key, yes);
    v.addEventListener("error", bad);
    signal?.addEventListener("abort", abort);
  });
}
export async function trackHands(
  file,
  d,
  { signal, onProgress = () => {} } = {},
) {
  const side = d.meta.shooting_hand;
  if (!["left", "right"].includes(side))
    throw Error("投球側を設定してください。");
  const index = side === "right" ? 16 : 15;
  const frames = new Set();
  for (const s of d.shots)
    for (let k = -1; k <= 5; k++) {
      const t = s.release + k / 30,
        f = d.frames[closest(d.frames, t)];
      if (f.p?.[index] && Math.abs(f.t - t) < 0.0167) frames.add(f);
    }
  if (!frames.size) throw Error("投球側の手首が確認できません。");
  const { HandLandmarker, FilesetResolver } = await import(
    "./vendor/vision_bundle.mjs"
  );
  const resp = await fetch(url("models/hand.task"), { signal });
  if (!resp.ok) throw Error("手のモデルがありません。");
  const b = await resp.arrayBuffer();
  if (
    (await sha256(b)) !==
    "fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1"
  )
    throw Error("手のモデルを確認できません。");
  const detector = await HandLandmarker.createFromOptions(
    await FilesetResolver.forVisionTasks(url("vendor/wasm")),
    {
      baseOptions: { modelAssetBuffer: new Uint8Array(b), delegate: "CPU" },
      numHands: 2,
      runningMode: "IMAGE",
      minHandDetectionConfidence: 0.35,
      minHandPresenceConfidence: 0.35,
    },
  );
  const video = document.createElement("video"),
    src = URL.createObjectURL(file),
    canvas = document.createElement("canvas");
  canvas.width = canvas.height = 384;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.imageSmoothingQuality = "high";
  const stage = new Map();
  try {
    check(signal);
    video.muted = true;
    video.playsInline = true;
    const loaded = wait(video, "loadeddata", signal);
    video.src = src;
    await loaded;
    const W = video.videoWidth,
      H = video.videoHeight;
    if (W !== d.meta.width || H !== d.meta.height)
      throw Error("元動画の解像度と一致しません。");
    for (const f of frames) {
      check(signal);
      if (Math.abs(video.currentTime - f.t) > 0.0002) {
        const seek = wait(video, "seeked", signal);
        video.currentTime = f.t + 0.001;
        await seek;
      }
      const w = f.p[index],
        other = f.p[31 - index];
      function run(px) {
        if (Math.min(w[3], w[4] ?? 1) < 0.5) return null;
        const l = Math.min(W, H, Math.round((px * H) / 1080)),
          x = Math.round(w[0] * W - l / 2),
          y = Math.round(w[1] * H - l / 2);
        if (x < 0 || y < 0 || x + l > W || y + l > H) return null;
        ctx.drawImage(video, x, y, l, l, 0, 0, 384, 384);
        let best = null,
          threshold = (27 * H) / 1080;
        for (const p of detector.detect(canvas).landmarks) {
          const q = p.map((v) => [x + v.x * l, y + v.y * l]),
            dist = (a) => Math.hypot(q[0][0] - a[0] * W, q[0][1] - a[1] * H);
          const offset = dist(w);
          if (offset < threshold && (!other || offset < dist(other))) {
            threshold = offset;
            best = q;
          }
        }
        return best;
      }
      stage.set(f, { side, a: run(168), b: run(256) });
      onProgress(
        stage.size / frames.size,
        "手元を確認中　" + stage.size + " / " + frames.size,
      );
      await new Promise((ok) => setTimeout(ok, 0));
    }
    check(signal);
    return {
      ...d,
      meta: { ...d.meta, hand_method: "Hand Landmarker 1 / CPU / two crops" },
      frames: d.frames.map((f) =>
        stage.has(f) ? { ...f, hands: stage.get(f) } : f,
      ),
    };
  } finally {
    detector.close();
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(src);
  }
}
