// One Tiptap export. Compare only what can be verified before and after the import.
import { constants, existsSync } from "node:fs";
import { open } from "node:fs/promises";
import { pathToFileURL } from "node:url";

async function runtime() {
  // The offline link checker ships its own GoTipe bundle instead of package.json.
  if (!existsSync(new URL("./package.json", import.meta.url))) return import("./runtime.mjs");
  const { FullPreset } = await import("@gotipe/core/presets");
  const { createHeadlessEditor } = await import("@gotipe/core/server");
  const { convertProseMirrorToGoTipe } = await import("@gotipe/migration");
  return { FullPreset, createHeadlessEditor, convertProseMirrorToGoTipe };
}

function requireInput(valid) {
  if (!valid) throw new TypeError("Unsupported export");
}

async function readJson(path) {
  const file = await open(path, constants.O_RDONLY | constants.O_NONBLOCK);
  try {
    const stat = await file.stat();
    const limit = 1024 * 1024;
    requireInput(stat.isFile() && stat.size <= limit);
    const bytes = Buffer.alloc(limit + 1);
    let used = 0;
    while (used < bytes.length) {
      const part = await file.read(bytes, used, bytes.length - used, null);
      if (!part.bytesRead) break;
      used += part.bytesRead;
    }
    requireInput(used <= limit);
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, used)));
  } finally {
    await file.close();
  }
}

function only(value, keys) {
  requireInput(value && typeof value === "object" && !Array.isArray(value));
  requireInput(Object.keys(value).every(key => keys.includes(key)));
}

function checkMarks(marks = []) {
  requireInput(Array.isArray(marks));
  const seen = new Set();
  for (const mark of marks) {
    only(mark, ["type", "attrs"]);
    requireInput(!seen.has(mark.type));
    seen.add(mark.type);
    if (mark.type === "link") {
      only(mark.attrs, ["href", "target", "rel", "class", "title"]);
      requireInput(typeof mark.attrs.href === "string" && mark.attrs.href.trim());
      requireInput(Object.values(mark.attrs).every(v => v === null || (typeof v === "string" && v.isWellFormed())));
    } else {
      requireInput(mark.type === "bold" || mark.type === "italic");
      if (mark.attrs !== undefined) only(mark.attrs, []);
    }
  }
}

function topLevel(doc) {
  only(doc, ["type", "content"]);
  requireInput(doc.type === "doc" && Array.isArray(doc.content) && doc.content.length);
  for (const node of doc.content) {
    requireInput(typeof node?.type === "string" && node.type.trim().length > 0);
  }
  return doc.content;
}

function isBreak(node) {
  return node?.type === "hardBreak" || node?.type === "hard_break";
}

// Inventory only. A candidate still has to pass every shape and import check.
function listCandidates(blocks) {
  const candidates = [];
  for (const [index, node] of blocks.entries()) {
    if (node.type !== "paragraph" || !Array.isArray(node.content)) continue;
    const count = node.content.filter(isBreak).length;
    if (count) candidates.push({ block: index + 1, breaks: count });
  }
  return { status: "LIST", totalBlocks: blocks.length, candidates };
}

function checkShape(doc) {
  let breaks = 0;
  for (const paragraph of topLevel(doc)) {
    only(paragraph, ["type", "content"]);
    requireInput(paragraph.type === "paragraph");
    if (paragraph.content === undefined) continue;
    requireInput(Array.isArray(paragraph.content));
    for (const [index, part] of paragraph.content.entries()) {
      if (part?.type === "text") {
        only(part, ["type", "text", "marks"]);
        // Every newline we count must have been an explicit break in the export.
        requireInput(typeof part.text === "string" && !/[\r\n]/u.test(part.text));
      } else {
        only(part, ["type", "marks"]);
        requireInput(isBreak(part));
        requireInput(paragraph.content[index - 1]?.type === "text");
        requireInput(paragraph.content[index + 1]?.type === "text");
        breaks++;
      }
      checkMarks(part.marks);
    }
  }
  requireInput(breaks > 0);
}

// Intervals and offsets here count Unicode code points, like the other checks in links.mjs.
function breakTargets({ text, links }) {
  const points = Array.from(text);
  const target = new Array(points.length);
  for (const { start, end, href } of links) target.fill(href, start, end);
  return { points, target };
}

export function inspectBreaks(before, after) {
  requireInput(before.length === after.length);
  const result = [];
  before.forEach((paragraph, i) => {
    requireInput(paragraph.text === after[i].text);
    const { points, target } = breakTargets(paragraph);
    const saved = breakTargets(after[i]).target;
    for (let offset = 0; offset < points.length; offset++) {
      if (points[offset] !== "\n") continue;
      const from = target[offset];
      const to = saved[offset];
      const between = target[offset - 1] && target[offset - 1] === target[offset + 1];
      let source = between ? "gap between matching links" : "unlinked";
      if (from) source = between && from === target[offset - 1] ? "linked" : "linked without matching neighbors";
      const imported = from === to ? "unchanged" : !from ? "added" : !to ? "lost" : "different target";
      result.push({ paragraph: i + 1, offset, source, imported });
    }
  });
  return result;
}

async function inspect(source) {
  checkShape(source);
  const { compare, tiptapParagraphs, gotipeParagraphs } = await import("./links.mjs");
  const before = tiptapParagraphs(source);
  const { convertProseMirrorToGoTipe, createHeadlessEditor, FullPreset } = await runtime();
  const result = convertProseMirrorToGoTipe(source, { strict: true });
  requireInput(!result.skippedNodes && !result.preserved.length && !result.unmapped.length && !result.warnings.length);
  const editor = await createHeadlessEditor({ extensions: FullPreset });
  try {
    requireInput(editor.validate(result.document));
    editor.setContent(result.document);
    const after = gotipeParagraphs(editor.getJSON());
    const breaks = inspectBreaks(before, after);
    const differences = compare(before, after, "Tiptap to GoTipe");
    const crossing = breaks.filter(item => item.source === "linked").length;
    const review = !crossing || differences.length ||
      breaks.some(item => item.source !== "linked" && item.source !== "unlinked");
    return { status: review ? "REVIEW" : "MATCH", crossing, breaks, differences };
  } finally {
    editor.destroy();
  }
}

export function reportBlock(report, block, totalBlocks) {
  // The importer saw one paragraph. Preserve its address in the original file.
  const locate = ({ paragraph, ...detail }) => {
    requireInput(paragraph === 1);
    return { block, ...detail };
  };
  return {
    scope: { block, totalBlocks },
    ...report,
    breaks: report.breaks.map(locate),
    differences: report.differences.map(locate),
  };
}

async function inspectBlock(blocks, block) {
  requireInput(block <= blocks.length);
  const report = await inspect({ type: "doc", content: [blocks[block - 1]] });
  return reportBlock(report, block, blocks.length);
}

async function main(args) {
  if (args.length === 1 && args[0] === "--help") {
    console.log("Check links across explicit line breaks in a local Tiptap export.");
    console.log("  node check-breaks.mjs export.json            Check a document of flat paragraphs.");
    console.log("  node check-breaks.mjs export.json --list     List top-level paragraphs with breaks.");
    console.log("  node check-breaks.mjs export.json --block N  Check one top-level paragraph using its listed number.");
    console.log("Use a UTF-8 JSON file up to 1 MiB. See README.md for examples and optional feedback.");
    return 0;
  }
  const [path, option, number] = args;
  const list = args.length === 2 && option === "--list";
  const select = args.length === 3 && option === "--block" &&
    /^[1-9][0-9]*$/.test(number) && Number.isSafeInteger(Number(number));
  if (!path || path.startsWith("--") || (args.length !== 1 && !list && !select)) {
    console.error("Supply one local Tiptap JSON file.");
    return 2;
  }
  try {
    const doc = await readJson(path);
    const blocks = topLevel(doc);
    if (list) {
      console.log(JSON.stringify(listCandidates(blocks), null, 2));
      return 0;
    }
    if (!select && blocks.some(block => block.type !== "paragraph") && listCandidates(blocks).candidates.length) {
      console.error("Cannot check the whole document. It contains blocks other than paragraphs.");
      console.error("Append --list to find top-level paragraphs with breaks. Replace --list with --block N to check one listed paragraph.");
      return 2;
    }
    const report = select ? await inspectBlock(blocks, Number(number)) : await inspect(doc);
    console.log(JSON.stringify(report, null, 2));
    return report.status === "MATCH" ? 0 : 1;
  } catch {
    // File and parser errors can include the path and excerpts from the document.
    console.error("Cannot check. Verify the setup, UTF-8 JSON (up to 1 MiB), flat paragraphs and explicit line breaks.");
    return 2;
  }
}

// Node 24.0 and 24.1 predate import.meta.main.
if (import.meta.main ?? (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
