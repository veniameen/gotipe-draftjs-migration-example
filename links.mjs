// Project each snapshot onto paragraph text and linked intervals in Unicode code points.
function requireShape(ok) {
  if (!ok) throw new TypeError("Unsupported text, link or paragraph structure");
}
const record = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const list = (v) => {
  requireShape(v === undefined || Array.isArray(v));
  return v ?? [];
};
function size(text) {
  requireShape(typeof text === "string" && text.isWellFormed());
  return Array.from(text).length;
}

function append(links, start, end, href) {
  requireShape(typeof href === "string" && href.trim().length > 0 && href.isWellFormed());
  const prev = links.at(-1);
  requireShape(!prev || prev.end <= start);
  // A bold word can split one link into several text nodes.
  if (prev && prev.end === start && prev.href === href) prev.end = end;
  else links.push({ start, end, href });
}

export function draftParagraphs(raw) {
  requireShape(record(raw?.entityMap) && Array.isArray(raw.blocks) && raw.blocks.length > 0);
  return raw.blocks.map((block) => {
    requireShape(
      block?.type === "unstyled" && block.depth === 0 && !Object.hasOwn(block, "children"),
    );
    const length = size(block.text);
    requireShape(Array.isArray(block.entityRanges));
    const links = [];
    for (const range of block.entityRanges.toSorted((a, b) => a.offset - b.offset)) {
      const { offset, length: count, key } = range;
      requireShape(Number.isSafeInteger(offset) && offset >= 0);
      requireShape(Number.isSafeInteger(count) && count > 0 && count <= length - offset);
      requireShape(Number.isSafeInteger(key) && key >= 0 && Object.hasOwn(raw.entityMap, key));
      const entry = raw.entityMap[key];
      requireShape(entry?.type === "LINK" && record(entry.data));
      const { url, href } = entry.data;
      requireShape(url === undefined || href === undefined || url === href);
      append(links, offset, offset + count, url === undefined ? href : url);
    }
    return { text: block.text, links };
  });
}

function inline(parts, tiptap) {
  let text = "";
  let start = 0;
  const links = [];
  for (const part of list(parts)) {
    if (tiptap) requireShape(part?.type === "text" && !Object.hasOwn(part, "content"));
    const count = size(part.text);
    requireShape(count > 0 || !tiptap);
    let linked = false;
    for (const mark of list(part.marks)) {
      requireShape(typeof mark?.type === "string");
      if (mark.type !== "link") continue;
      requireShape(!linked && count > 0 && record(mark.attrs));
      append(links, start, start + count, mark.attrs.href);
      linked = true;
    }
    text += part.text;
    start += count;
  }
  return { text, links };
}

export function tiptapParagraphs(doc) {
  requireShape(doc?.type === "doc" && Array.isArray(doc.content) && doc.content.length > 0);
  return doc.content.map((block) => {
    requireShape(block?.type === "paragraph" && block.text === undefined);
    return inline(block.content, true);
  });
}

export function gotipeParagraphs(doc) {
  return doc.blocks.map((block) => {
    requireShape(block.type === "paragraph" && block.children.length === 0);
    return inline(block.content, false);
  });
}

// Never infer a character mapping across a changed paragraph.
export function compare(before, after, stage) {
  if (before.length !== after.length) return [{ stage, issue: "paragraph count changed" }];
  const differences = [];
  before.forEach(({ text, links }, index) => {
    const where = { stage, paragraph: index + 1 };
    const next = after[index];
    if (text !== next.text) {
      differences.push({ ...where, issue: "text changed" });
      return;
    }
    const byStart = new Map(next.links.map((item) => [item.start, item]));
    for (const { start, end, href } of links) {
      const match = byStart.get(start);
      if (!match || match.end !== end) {
        differences.push({ ...where, issue: "missing link", start, end });
      } else {
        byStart.delete(start);
        if (match.href !== href)
          differences.push({ ...where, issue: "different target", start, end });
      }
    }
    for (const { start, end } of byStart.values()) {
      differences.push({ ...where, issue: "extra link", start, end });
    }
  });
  return differences;
}
