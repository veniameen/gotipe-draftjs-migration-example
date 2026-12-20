import { checkFiles } from "./audit.mjs";

const args = process.argv.slice(2);
const expectsLink = args.length === 4 && args[2] === "--expect-link";
const usage = "Usage: node check.mjs draft.json tiptap.json [--expect-link expected.json]";
if (args.length === 1 && ["--help", "-h"].includes(args[0])) {
  console.log(usage);
  console.log("Try: node check.mjs fixtures/draft.json fixtures/kept.json --expect-link fixtures/expected.json");
  console.log("Use an independent reference with paragraph (from 1), label and href.");
  console.log("For repeated labels add start, counting Unicode code points from 0.");
  console.log("Exit codes: 0 MATCH, 1 REVIEW, 2 cannot compare.");
} else if (
  (args.length !== 2 && !expectsLink) ||
  [args[0], args[1], args[3]].some((arg) => arg === "" || arg === "--expect-link")
) {
  console.error(usage);
  process.exitCode = 2;
} else {
  try {
    const report = await checkFiles(args[0], args[1], args[3]);
    console.log(JSON.stringify(report, null, 2));
    process.exitCode = report.status === "MATCH" ? 0 : 1;
  } catch {
    // File paths, input fragments and library errors may contain private content.
    console.error(
      "Could not compare. Check file access, size, UTF-8, JSON, paragraph structure and supported links.",
    );
    if (args[3] !== undefined) console.error("Check the expected link fields with node check.mjs --help.");
    process.exitCode = 2;
  }
}
