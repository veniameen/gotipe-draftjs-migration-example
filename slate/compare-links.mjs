import { convertSlateToGoTipe, convertProseMirrorToGoTipe } from "@gotipe/migration";

function inspect(result) {
  const { blocks } = result.document;
  if (result.warnings.length || result.unmapped.length || result.preserved.length ||
      result.skippedNodes || blocks.length !== 1 || blocks[0].type !== "paragraph" ||
      blocks[0].children.length) throw Error("Review the imports first");
  let text = "";
  const links = [];
  for (const span of blocks[0].content) {
    const marks = span.marks.filter(mark => mark.type === "link");
    const href = marks[0]?.attrs.href;
    if (marks.length > 1 || (marks.length && (typeof href !== "string" || !href.trim())))
      throw Error("Ambiguous link");
    if (!span.text.isWellFormed() || (href && !href.isWellFormed())) throw Error("Invalid Unicode");
    const start = text.length;
    text += span.text;
    if (!href || start === text.length) continue;
    const last = links.at(-1);
    if (last?.href === href && last.end === start) last.end = text.length;
    else links.push({ start, end: text.length, href });
  }
  return { text, links };
}

// A zero-width link can disappear on import without leaving a range to compare.
// Plain empty Slate leaves are valid separators between adjacent inline nodes.
function checkStructure(slate, tiptap) {
  if (!Array.isArray(slate) || slate.length !== 1 || slate[0].type !== "paragraph" ||
      tiptap.type !== "doc" || !Array.isArray(tiptap.content) || tiptap.content.length !== 1 ||
      tiptap.content[0].type !== "paragraph") throw Error("Review the paragraph structure");
  for (const node of slate[0].children) {
    if (node.type === "link") {
      if (!node.children.every(leaf => typeof leaf.text === "string" && !leaf.children) ||
          !node.children.some(leaf => leaf.text.length)) throw Error("Empty or nested link");
    } else if (typeof node.text !== "string" || node.children) throw Error("Expected a text leaf");
  }
  for (const node of tiptap.content[0].content) {
    if (node.type !== "text" || !node.text?.length || node.content) throw Error("Expected nonempty text");
  }
}

export function check(slate, tiptap) {
  checkStructure(slate, tiptap);
  const a = inspect(convertSlateToGoTipe(slate, { strict: true }));
  const b = inspect(convertProseMirrorToGoTipe(tiptap, { strict: true }));
  if (a.text !== b.text || !a.links.length) throw Error("Need identical text and a source link");
  const differences = [];
  const targets = new Map(b.links.map(link => [link.start, link]));
  for (const { start, end, href } of a.links) {
    const target = targets.get(start);
    if (target?.end !== end) differences.push(`MISSING [${start}, ${end})`);
    else {
      if (target.href !== href) differences.push(`CHANGED [${start}, ${end})`);
      targets.delete(start);
    }
  }
  for (const { start, end } of targets.values()) differences.push(`ADDED [${start}, ${end})`);
  return differences;
}
