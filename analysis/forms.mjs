import fs from "node:fs";
import path from "node:path";
import { unpack, checkDatasets, tables } from "../public/study.mjs";
import { csv } from "../public/engine.mjs";
import { formatTable, labels, title, dictionary } from "../public/columns.mjs";
const argv = process.argv.slice(2),
  lang = argv.includes("--en") ? "en" : "ja";
const [out, ...input] = argv.filter((x) => x !== "--en");
if (!input.length)
  throw Error(
    "node analysis/forms.mjs OUTPUT_DIRECTORY INPUT.json [...] [--en]",
  );
const all = input.flatMap((f) =>
  unpack(JSON.parse(fs.readFileSync(f, "utf8").replace(/^\uFEFF/, ""))),
);
checkDatasets(all);
fs.mkdirSync(out, { recursive: true });
const totals = {};
for (const k of Object.keys(labels)) {
  totals[k] = 0;
  fs.writeFileSync(path.join(out, title(k, lang)), formatTable(k, [], lang));
}
for (const d of all) {
  for (const [key, rows] of Object.entries(tables([d]))) {
    if (!rows.length) continue;
    const s = formatTable(key, rows, lang);
    fs.appendFileSync(
      path.join(out, title(key, lang)),
      (totals[key] ? "\r\n" : "") + s.slice(s.indexOf("\r\n") + 2),
    );
    totals[key] += rows.length;
  }
}
fs.writeFileSync(path.join(out, "ShotLab_列一覧.csv"), csv(dictionary()));
console.log(totals);
