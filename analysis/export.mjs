// Compatibility entry point for the single-session CLI.
const [input, out] = process.argv.slice(2);
if (!out) throw Error("node analysis/export.mjs INPUT.json OUTPUT_DIRECTORY");
process.argv.splice(2, 2, out, input);
await import("./forms.mjs");
