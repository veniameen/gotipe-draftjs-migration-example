import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { check } from "../audit.mjs";

const fixture = (name) =>
  JSON.parse(readFileSync(new URL(`../fixtures/${name}.json`, import.meta.url), "utf8"));
const run = (tip) => check(fixture("draft"), fixture(tip));

test("UTF-16 index 7 is Draft raw offset 6", async () => {
  const block = fixture("draft").blocks[0];
  assert.equal(block.text.indexOf("route A"), 7);
  assert.equal(block.entityRanges[0].offset, 6);
  assert.deepEqual(await run("kept"), {
    status: "MATCH",
    paragraphs: 1,
    links: 1,
    warnings: 0,
    unmapped: 0,
    differences: [],
  });
});

for (const [file, issue] of [
  ["lost", "missing link"],
  ["changed", "different target"],
]) {
  test(`${file} has the same words and a clean import`, async () => {
    const report = await run(file);
    assert.equal(report.status, "REVIEW");
    assert.equal(report.warnings + report.unmapped, 0);
    assert.deepEqual(report.differences, [
      { stage: "Draft.js to Tiptap", paragraph: 1, issue, start: 6, end: 13 },
    ]);
  });
}

test("compares coverage when bold splits a link", async () => {
  const doc = fixture("kept");
  const parts = doc.content[0].content;
  const text = parts[1];
  parts.splice(
    1,
    1,
    { ...text, text: "route" },
    { ...text, text: " A", marks: [...text.marks, { type: "bold" }] },
  );
  assert.equal((await check(fixture("draft"), doc)).status, "MATCH");
  parts[2].marks = [];
  const review = await check(fixture("draft"), doc);
  assert.deepEqual(
    review.differences.map((x) => [x.issue, x.start, x.end]),
    [
      ["missing link", 6, 13],
      ["extra link", 6, 11],
    ],
  );
});

test("a second paragraph, decomposed accents and an emoji inside a link", async () => {
  const draft = fixture("draft");
  const tip = fixture("kept");
  draft.blocks.push({
    ...draft.blocks[0],
    key: "block2",
    text: "Cafe\u0301 🧭 маршрут",
    entityRanges: [{ offset: 6, length: 9, key: 0 }],
  });
  const marks = tip.content[0].content[1].marks;
  tip.content.push({
    type: "paragraph",
    content: [
      { type: "text", text: "Cafe\u0301 " },
      { type: "text", text: "🧭 маршрут", marks },
    ],
  });
  assert.equal((await check(draft, tip)).status, "MATCH");
  tip.content[1].content[0].text = "Café ";
  const report = await check(draft, tip);
  assert.deepEqual(report.differences, [
    { stage: "Draft.js to Tiptap", paragraph: 2, issue: "text changed" },
  ]);
  tip.content.pop();
  assert.equal((await check(draft, tip)).differences[0].issue, "paragraph count changed");
});

test("adjacent identical links coalesce even in reverse raw order", async () => {
  const raw = fixture("draft");
  raw.blocks[0].entityRanges = [
    { offset: 9, length: 4, key: 0 },
    { offset: 6, length: 3, key: 0 },
  ];
  const original = structuredClone(raw);
  assert.equal((await check(raw, fixture("kept"))).status, "MATCH");
  assert.deepEqual(raw, original);
});

test("a field outside the GoTipe document requires review even when the href matches", async () => {
  const tip = fixture("kept");
  tip.content[0].content[1].marks[0].attrs.class = "external";
  const report = await check(fixture("draft"), tip);
  assert.equal(report.status, "REVIEW");
  assert.equal(report.unmapped, 1);
  assert.deepEqual(report.differences, []);
});

test("an empty paragraph and a new link", async () => {
  const draft = fixture("draft");
  draft.blocks[0].entityRanges = [];
  draft.blocks.unshift({ ...draft.blocks[0], text: "", key: "empty" });
  const tip = fixture("kept");
  tip.content.unshift({ type: "paragraph" });
  const result = await check(draft, tip);
  assert.equal(result.differences.length, 1);
  assert.equal(result.differences[0].issue, "extra link");
  assert.equal(result.differences[0].paragraph, 2);
});

test("invalid ranges and unsupported shapes cannot count as matches", async () => {
  const alter = [
    (b) => b.entityRanges.push(b.entityRanges[0]),
    (b) => {
      b.entityRanges[0].length = 0;
    },
    (b) => {
      b.entityRanges[0].offset = -1;
    },
    (b) => {
      b.entityRanges[0].offset = 0.25;
    },
    (b) => {
      b.entityRanges[0].length = 50;
    },
    (b) => {
      b.entityRanges[0].key = 1;
    },
    (b) => {
      b.type = "atomic";
    },
    (b) => {
      b.text = "\uD800";
    },
    (_, e) => {
      e.type = "MENTION";
    },
    (_, e) => {
      e.data.href = "https://example.org/b";
    },
    (_, e) => {
      e.data = {};
    },
    (_, _entry, part) => {
      part.type = "image";
    },
    (_, _entry, part) => {
      part.marks.push(part.marks[0]);
    },
    (_, _entry, part) => {
      part.marks[0].attrs = {};
    },
  ];
  for (const edit of alter) {
    const draft = fixture("draft");
    const tip = fixture("kept");
    edit(draft.blocks[0], draft.entityMap[0], tip.content[0].content[1]);
    await assert.rejects(check(draft, tip), TypeError);
  }
});
