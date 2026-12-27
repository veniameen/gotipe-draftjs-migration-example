import { checkFiles, InputFileError } from "./audit.mjs";

const args = process.argv.slice(2);
const usage = "Usage: node check.mjs draft.json tiptap.json [--blocks D T] [--expect-link expected.json]";

function options([draft, tiptap, ...rest]) {
  const path = (value) => value && !value.startsWith("--");
  if (!path(draft) || !path(tiptap)) return;
  let pair;
  if (rest[0] === "--blocks") {
    const position = (value) => /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value));
    if (!position(rest[1]) || !position(rest[2])) return;
    pair = { draftBlock: Number(rest[1]), tiptapBlock: Number(rest[2]) };
    rest = rest.slice(3);
  }
  if (rest.length && (rest.length !== 2 || rest[0] !== "--expect-link" || !path(rest[1]))) return;
  return { draft, tiptap, pair, reference: rest[1] };
}

const input = options(args);
if (args.length === 1 && ["--help", "-h"].includes(args[0])) {
  console.log(usage);
  console.log("Try: node check.mjs fixtures/draft.json fixtures/kept.json --expect-link fixtures/expected.json");
  console.log("Use an independent reference with paragraph (from 1), label and href.");
  console.log("For repeated labels add start, counting Unicode code points from 0.");
  console.log("--blocks D T checks only the chosen paragraphs. Count all top-level blocks from 1.");
  console.log("D is the Draft.js block and T is the Tiptap block. Set the reference paragraph to D.");
  console.log("Exit codes: 0 MATCH or BLOCK_MATCH, 1 REVIEW or BLOCK_REVIEW, 2 cannot compare.");
  console.log("Need help with a result? See README.md. GitHub issues are public.");
  console.log("Say which step differed. Omit documents, link labels, URLs, file names and paths.");
} else if (!input) {
  console.error(usage);
  process.exitCode = 2;
} else {
  try {
    const report = await checkFiles(input.draft, input.tiptap, input.reference, input.pair);
    console.log(JSON.stringify(report, null, 2));
    process.exitCode = ["MATCH", "BLOCK_MATCH"].includes(report.status) ? 0 : 1;
  } catch (error) {
    // Only the role-specific message is safe to show. The cause may contain private content.
    if (error instanceof InputFileError) {
      console.error(error.message);
    } else {
      console.error("Could not compare. Check paragraph structure and supported links.");
      if (input.pair) {
        console.error("Select an unstyled Draft.js block and a Tiptap paragraph. Count top-level blocks from 1.");
      } else {
        console.error("Other blocks such as headings? Use --blocks D T for one pair of paragraphs only.");
      }
      if (input.reference) console.error("Check the expected link fields with node check.mjs --help.");
    }
    process.exitCode = 2;
  }
}
