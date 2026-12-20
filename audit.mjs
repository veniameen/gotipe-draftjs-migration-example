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

export async function checkFiles(draftPath, tiptapPath, referencePath) {
  const reference = referencePath === undefined ? undefined : await load(referencePath);
  return check(await load(draftPath), await load(tiptapPath), reference);
}
