import assert from "node:assert/strict";
import { checkFiles } from "./audit.mjs";

const args = process.argv.slice(2);
if (args.length) {
  const hint = [
    "Run node demo.mjs without arguments for the three samples.",
    "For your files, run node check.mjs draft.json tiptap.json [--expect-link expected.json]",
    "Run node check.mjs --help for block selection and reference fields.",
  ].join("\n");
  if (args.length === 1 && ["--help", "-h"].includes(args[0])) {
    console.log(hint);
  } else {
    console.error(hint);
    process.exitCode = 2;
  }
} else {
  for (const [name, issue] of [
    ["kept", undefined],
    ["lost", "missing link"],
    ["changed", "different target"],
  ]) {
    const result = await checkFiles("fixtures/draft.json", `fixtures/${name}.json`);
    assert.equal(result.status, issue ? "REVIEW" : "MATCH");
    assert.equal(result.unmapped + result.warnings, 0);
    assert.equal(result.differences.length, issue ? 1 : 0);
    const [change] = result.differences;
    assert.equal(change?.issue, issue);
    console.log(
      name,
      result.status,
      change
        ? [
            change.stage,
            "paragraph",
            change.paragraph,
            change.issue,
            `[${change.start}, ${change.end})`,
          ].join(" ")
        : "paragraph text and link targets agree",
    );
  }
}
