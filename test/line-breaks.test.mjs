import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { check, checkFiles } from "../audit.mjs";
import { compare, gotipeParagraphs, tiptapParagraphs } from "../links.mjs";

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

  test(`${type} preserves a linked newline and flags a missing mark on input`, async () => {
    const line = (marks) =>
      paragraph({ type: "text", text: "🧭 " }, linked("A"), { type, marks }, linked(label));
    const ref = { paragraph: 1, label: `A\n${label}`, href };
    const kept = await check(raw(2), line([mark]), ref);
    assert.equal(kept.status, "MATCH");
    assert.deepEqual(kept.expectedLink, {
      paragraph: 1, draft: "match", tiptap: "match", gotipe: "match",
    });
    assert.deepEqual(kept.differences, []);

    const missing = await check(raw(2), line([]), ref);
    assert.equal(missing.status, "REVIEW");
    assert.deepEqual(missing.expectedLink, {
      paragraph: 1, draft: "match", tiptap: "different range", gotipe: "different range",
    });
    assert.deepEqual(missing.differences, [
      { stage: "Draft.js to Tiptap", paragraph: 1, issue: "link interrupted at line break", start: 3, end: 4 },
    ]);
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

test("the two-line example keeps the full link across the newline", async () => {
  const report = await checkFiles(
    new URL("../fixtures/draft-lines.json", import.meta.url),
    new URL("../fixtures/tiptap-lines.json", import.meta.url),
  );
  assert.deepEqual(report, {
    status: "MATCH", paragraphs: 1, links: 1, warnings: 0, unmapped: 0, differences: [],
  });
});

test("removing the mark from the example break flags only the newline on input", async () => {
  const fixture = async (name) =>
    JSON.parse(await readFile(new URL(`../fixtures/${name}-lines.json`, import.meta.url), "utf8"));
  const doc = await fixture("tiptap");
  delete doc.content[0].content.find((run) => run.type === "hardBreak").marks;
  const report = await check(await fixture("draft"), doc);
  assert.equal(report.status, "REVIEW");
  assert.deepEqual(report.differences, [
    { stage: "Draft.js to Tiptap", paragraph: 1, issue: "link interrupted at line break", start: 11, end: 12 },
  ]);
});

function severalLines(chunks, separators) {
  const block = raw(2);
  const title = chunks.join("\n");
  block.blocks[0].text = "🧭 " + title;
  block.blocks[0].entityRanges[0].length = Array.from(title).length;
  const runs = [{ type: "text", text: "🧭 " }];
  chunks.forEach((value, i) => {
    if (i) runs.push(separators[i - 1]);
    if (value) runs.push(linked(value));
  });
  return { block, doc: paragraph(...runs), ref: { paragraph: 1, label: title, href } };
}

for (const type of ["hardBreak", "hard_break"]) {
  const marked = { type, marks: [mark] };
  const bare = { type };
  for (const [first, second, gaps] of [
    [bare, bare, [4, 10]],
    [marked, marked, []],
    [bare, marked, [4]],
    [marked, bare, [10]],
  ]) {
    test(`${type} reports only unmarked breaks in a three-line link (gaps: ${gaps.join(", ") || "none"})`, async () => {
      const { block, doc, ref } = severalLines(["Пн", "Cafe\u0301", "Berlin"], [first, second]);
      const result = await check(block, doc, ref);
      const verdict = gaps.length ? "different range" : "match";
      assert.equal(result.status, gaps.length ? "REVIEW" : "MATCH");
      assert.deepEqual(result.expectedLink, {
        paragraph: 1, draft: "match", tiptap: verdict, gotipe: verdict,
      });
      assert.deepEqual(result.differences, gaps.map((start) => ({
        stage: "Draft.js to Tiptap", paragraph: 1, issue: "link interrupted at line break", start, end: start + 1,
      })));
    });
  }

  test(`${type} groups consecutive missing newlines without swallowing either linked word`, async () => {
    const { block, doc } = severalLines(["Пн", "", "Berlin"], [bare, bare]);
    const result = await check(block, doc);
    assert.equal(result.status, "REVIEW");
    assert.deepEqual(result.differences, [
      { stage: "Draft.js to Tiptap", paragraph: 1, issue: "link interrupted at line break", start: 4, end: 6 },
    ]);
  });

  test(`${type} still diagnoses a link interrupted only in the saved document`, () => {
    // Reproduce the old converter's output independently of the installed version.
    const { doc } = severalLines(["Пн", "Cafe\u0301", "Berlin"], [marked, marked]);
    const content = doc.content[0].content.map((run) => run.type === type ? { text: "\n" } : run);
    const saved = gotipeParagraphs({ blocks: [{ type: "paragraph", children: [], content }] });
    const stage = "Tiptap to GoTipe";
    assert.deepEqual(compare(tiptapParagraphs(doc), saved, stage), [
      { stage, paragraph: 1, issue: "link interrupted at line break", start: 4, end: 5 },
      { stage, paragraph: 1, issue: "link interrupted at line break", start: 10, end: 11 },
    ]);
  });
}

test("a later changed target, missing word or unlinked space leaves all ranges for comparison", async () => {
  const other = { type: "link", attrs: { href: href + "x" } };
  for (const [last, runs, starts] of [
    ["C", [{ type: "text", text: "C", marks: [other] }], [2, 4, 6]],
    ["C", [{ type: "text", text: "C" }], [2, 4]],
    [" C", [{ type: "text", text: " " }, linked("C")], [2, 4, 7]],
  ]) {
    const breaks = [{ type: "hardBreak" }, { type: "hardBreak" }];
    const { block, doc } = severalLines(["A", "B", last], breaks);
    doc.content[0].content.splice(-1, 1, ...runs);
    const result = await check(block, doc);
    assert.deepEqual(result.differences.map(({ issue, start }) => [issue, start]), [
      ["missing link", 2],
      ...starts.map((start) => ["extra link", start]),
    ]);
  }
});
