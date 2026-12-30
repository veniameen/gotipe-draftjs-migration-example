import { readFileSync } from "node:fs";
import { check } from "./compare-links.mjs";

function readExport(path) {
  // A replacement character could make two different, damaged URLs look identical.
  const text = new TextDecoder("utf-8", { fatal: true }).decode(readFileSync(path));
  return JSON.parse(text);
}

try {
  if (process.argv.length !== 4) throw Error("Expected two files");
  const differences = check(readExport(process.argv[2]), readExport(process.argv[3]));
  console.log(differences.join("\n") || "MATCH — same text, link ranges and destinations");
  process.exitCode = differences.length ? 1 : 0;
} catch {
  // A parse error can contain the file path or a fragment of the document.
  console.error("REVIEW — supply two readable, clean, single-paragraph JSON exports with identical text and a Slate link");
  process.exitCode = 2;
}
