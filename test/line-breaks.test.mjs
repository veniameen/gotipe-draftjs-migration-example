import assert from "node:assert/strict";
import test from "node:test";
import { check, checkFiles } from "../audit.mjs";

const href = "https://example.org/cycling?id=4&day=1#view";
const label = "Маршрут e\u0301 🚲";
const mark = { type: "link", attrs: { href } };
const linked = (text) => ({ type: "text", text, marks: [mark] });
const raw = (start) => ({
  blocks: [
    {
      type: "unstyled",
      depth: 0,
      text: `🧭 A\n${label}`,
      entityRanges: [{ offset: start, length: 16 - start, key: 0 }],
    },
  ],
  entityMap: { 0: { type: "LINK", data: { url: href } } },
});
const paragraph = (...content) => ({ type: "doc", content: [{ type: "paragraph", content }] });
const before = { type: "text", text: "🧭 A" };

for (const type of ["hardBreak", "hard_break"]) {
  test(`${type} counts as one character before a link`, async () => {
    const doc = paragraph(before, { type }, linked(label));
    const ref = { paragraph: 1, start: 4, label, href };
    const kept = await check(raw(4), doc, ref);
    assert.equal(kept.status, "MATCH");
    assert.equal(kept.expectedLink.gotipe, "match");

    const lost = paragraph(before, { type }, { type: "text", text: label });
    const report = await check(raw(4), lost, ref);
    assert.equal(report.status, "REVIEW");
    assert.deepEqual(report.differences, [
      { stage: "Draft.js to Tiptap", paragraph: 1, issue: "missing link", start: 4, end: 16 },
    ]);
  });

  test(`${type} distinguishes a missing link mark on input from one lost on import`, async () => {
    const line = (marks) =>
      paragraph({ type: "text", text: "🧭 " }, linked("A"), { type, marks }, linked(label));
    const ref = { paragraph: 1, label: `A\n${label}`, href };
    for (const [marks, stage] of [
      [[], "Draft.js to Tiptap"],
      // The pinned @gotipe/migration 0.1.1 drops marks on the newline.
      [[mark], "Tiptap to GoTipe"],
    ]) {
      const report = await check(raw(2), line(marks), ref);
      assert.equal(report.status, "REVIEW");
      assert.equal(report.expectedLink.draft, "match");
      assert.equal(report.expectedLink.tiptap, marks.length ? "match" : "different range");
      assert.equal(report.expectedLink.gotipe, "different range");
      assert.deepEqual(
        report.differences.map((r) => [r.stage, r.issue, r.start, r.end]),
        [[stage, "link interrupted at line break", 3, 4]],
      );
    }
  });
}

test("a break cannot hide extra text, nested nodes, custom fields or a malformed link", async () => {
  for (const attrs of [
    { text: "secret" },
    { content: [] },
    { attrs: { id: 8 } },
    { marks: [mark, mark] },
    { marks: [{ type: "link", attrs: {} }] },
    { marks: null },
    { type: "customBreak" },
  ]) {
    const doc = paragraph(before, { type: "hardBreak", ...attrs }, linked(label));
    await assert.rejects(check(raw(4), doc), TypeError);
  }
});

test("a missing character or a second destination needs the full comparison", async () => {
  const other = { type: "link", attrs: { href: "https://example.org/other" } };
  for (const { gap, middle, right } of [
    { gap: " ", middle: [], right: mark },
    { gap: "\n", middle: [], right: other },
    { gap: "\n", middle: [other], right: mark },
  ]) {
    const source = raw(2);
    source.blocks[0].text = source.blocks[0].text.replace("\n", gap);
    const doc = paragraph(
      { type: "text", text: "🧭 " },
      linked("A"),
      { type: "text", text: gap, marks: middle },
      { type: "text", text: label, marks: [right] },
    );
    const report = await check(source, doc);
    assert.equal(report.status, "REVIEW");
    assert.equal(report.differences[0].issue, "missing link");
    assert.equal(report.differences.length, 3 + middle.length);
  }
});

test("the two-line example flags only the newline in the released converter", async () => {
  const report = await checkFiles(
    new URL("../fixtures/draft-lines.json", import.meta.url),
    new URL("../fixtures/tiptap-lines.json", import.meta.url),
  );
  assert.equal(report.status, "REVIEW");
  assert.deepEqual(report.differences, [
    {
      stage: "Tiptap to GoTipe",
      paragraph: 1,
      issue: "link interrupted at line break",
      start: 11,
      end: 12,
    },
  ]);
});
