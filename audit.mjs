import { open } from "node:fs/promises";
import { FullPreset } from "@gotipe/core/presets";
import { createHeadlessEditor } from "@gotipe/core/server";
import { convertProseMirrorToGoTipe } from "@gotipe/migration";
import { inspectLink } from "./expected-link.mjs";
import { compare, draftParagraphs, gotipeParagraphs, tiptapParagraphs } from "./links.mjs";

export async function check(raw, doc, reference) {
  const draft = draftParagraphs(raw);
  const tiptap = tiptapParagraphs(doc);
  const result = convertProseMirrorToGoTipe(doc, { strict: true });
  const editor = await createHeadlessEditor({ engine: "js", extensions: [FullPreset] });
  try {
    if (!editor.validate(result.document) || result.preserved.length || result.skippedNodes) {
      throw new Error("Cannot compare this import");
    }
    editor.setContent(result.document);
    const saved = gotipeParagraphs(editor.getJSON());
    const differences = [
      ...compare(draft, tiptap, "Draft.js to Tiptap"),
      ...compare(tiptap, saved, "Tiptap to GoTipe"),
    ];
    const warnings = result.warnings.length;
    const unmapped = result.unmapped.length;
    const expectedLink = reference === undefined ? undefined : inspectLink(reference, draft, tiptap, saved);
    const matches = !expectedLink || [expectedLink.draft, expectedLink.tiptap, expectedLink.gotipe]
      .every((verdict) => verdict === "match");
    return {
      status: differences.length || warnings || unmapped || !matches ? "REVIEW" : "MATCH",
      paragraphs: draft.length,
      links: draft.reduce((n, p) => n + p.links.length, 0),
      warnings,
      unmapped,
      differences,
      ...(expectedLink ? { expectedLink } : {}),
    };
  } finally {
    editor.destroy();
  }
}

async function load(path) {
  const file = await open(path, "r");
  try {
    const stat = await file.stat();
    const limit = 1024 * 1024;
    if (!stat.isFile() || stat.size > limit) throw new Error("Expected a small file");
    const buffer = Buffer.alloc(limit + 1);
    let total = 0;
    while (total <= limit) {
      const { bytesRead } = await file.read(buffer, total, buffer.length - total, null);
      if (!bytesRead) break;
      total += bytesRead;
    }
    if (total > limit) throw new Error("File too large");
    const text = new TextDecoder("utf-8", { fatal: true }).decode(buffer.subarray(0, total));
    return JSON.parse(text);
  } finally {
    await file.close();
  }
}

// A pair is a diagnostic for one user-selected link, never a partial whole-file pass.
function select(list, position) {
  if (!Array.isArray(list) || !Number.isSafeInteger(position) || position < 1 || position > list.length) {
    throw new TypeError("Invalid block position");
  }
  return list[position - 1];
}

async function checkPair(raw, doc, reference, { draftBlock, tiptapBlock }) {
  if (doc?.type !== "doc" || (reference !== undefined && reference?.paragraph !== draftBlock)) {
    throw new TypeError("Expected a Tiptap document and a reference for the selected Draft.js block");
  }
  // Keep the original entity keys. Only the two paragraph arrays get renumbered.
  const source = { blocks: [select(raw?.blocks, draftBlock)], entityMap: raw.entityMap };
  const target = { type: "doc", content: [select(doc.content, tiptapBlock)] };
  const local = reference === undefined ? undefined : { ...reference, paragraph: 1 };
  const result = await check(source, target, local);
  // Positions in the synthetic single-paragraph documents would misidentify the original blocks.
  const withoutParagraph = ({ paragraph, ...rest }) => rest;
  return {
    status: result.status === "MATCH" ? "BLOCK_MATCH" : "BLOCK_REVIEW",
    scope: "selected blocks only",
    draftBlock,
    tiptapBlock,
    links: result.links,
    warnings: result.warnings,
    unmapped: result.unmapped,
    differences: result.differences.map(withoutParagraph),
    ...(result.expectedLink ? { expectedLink: withoutParagraph(result.expectedLink) } : {}),
  };
}

// A caller can identify which input failed without printing paths or parser messages.
export class InputFileError extends Error {
  constructor(role, cause) {
    super(`Could not compare. Check the ${role} file for read access, size (up to 1 MiB) and valid UTF-8 JSON.`, { cause });
  }
}

async function readInput(path, role) {
  try {
    return await load(path);
  } catch (cause) {
    throw new InputFileError(role, cause);
  }
}

export async function checkFiles(draftPath, tiptapPath, referencePath, pair) {
  const reference = referencePath === undefined ? undefined : await readInput(referencePath, "reference");
  const raw = await readInput(draftPath, "Draft.js");
  const doc = await readInput(tiptapPath, "Tiptap");
  return pair === undefined ? check(raw, doc, reference) : checkPair(raw, doc, reference, pair);
}
