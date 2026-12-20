// Compare the intended link to each snapshot, even when both input files agree.
const validText = (value) =>
  typeof value === "string" && value.trim().length > 0 && value.isWellFormed();

function validate(reference) {
  if (
    !reference || typeof reference !== "object" || Array.isArray(reference) ||
    !Number.isSafeInteger(reference.paragraph) || reference.paragraph < 1 ||
    !validText(reference.label) || !validText(reference.href) ||
    (Object.hasOwn(reference, "start") && (!Number.isSafeInteger(reference.start) || reference.start < 0)) ||
    Object.keys(reference).some((key) => !["paragraph", "label", "href", "start"].includes(key))
  ) throw new TypeError("Invalid expected link");
}

function inspect(paragraphs, { paragraph, label, href, start }) {
  const block = paragraphs[paragraph - 1];
  if (!block) return "paragraph not found";
  const { text, links } = block;
  // String search returns UTF-16 offsets. Stored intervals count Unicode code points.
  if (start === undefined) {
    const index = text.indexOf(label);
    if (index < 0) return "label not found";
    if (text.indexOf(label, index + 1) >= 0) return "ambiguous label";
    start = Array.from(text.slice(0, index)).length;
  } else {
    const points = Array.from(text);
    if (start >= points.length || !points.slice(start).join("").startsWith(label)) {
      return "label not at start";
    }
  }
  const end = start + Array.from(label).length;
  const link = links.find((item) => item.start < end && item.end > start);
  if (!link) return "missing link";
  if (link.start !== start || link.end !== end) return "different range";
  return link.href === href ? "match" : "different target";
}

export function inspectLink(reference, draft, tiptap, gotipe) {
  validate(reference);
  return {
    paragraph: reference.paragraph,
    draft: inspect(draft, reference),
    tiptap: inspect(tiptap, reference),
    gotipe: inspect(gotipe, reference),
  };
}
