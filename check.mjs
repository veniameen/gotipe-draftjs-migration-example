import { checkFiles } from "./audit.mjs";

if (process.argv.length !== 4) {
  console.error("Usage: node check.mjs draft.json tiptap.json");
  process.exitCode = 2;
} else {
  try {
    const report = await checkFiles(process.argv[2], process.argv[3]);
    console.log(JSON.stringify(report, null, 2));
    process.exitCode = report.status === "MATCH" ? 0 : 1;
  } catch {
    // File paths, input fragments and library errors may contain private content.
    console.error(
      "Could not compare. Check file access, size, UTF-8, JSON, paragraph structure and supported links.",
    );
    process.exitCode = 2;
  }
}
