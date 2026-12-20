import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { check } from "../audit.mjs";

const fixture = (name) =>
  JSON.parse(readFileSync(new URL("../fixtures/" + name + ".json", import.meta.url), "utf8"));
const reference = { paragraph: 1, label: "route A", href: "https://example.org/routes/a" };

test("agreement cannot detect the same bad query in both exports without a reference", async () => {
  const draft = fixture("draft");
  const tip = fixture("kept");
  const target = "https://example.org/map?a=1&b=2";
  const wrong = target.replace("&", "&amp;");
  draft.entityMap[0].data.url = wrong;
  tip.content[0].content[1].marks[0].attrs.href = wrong;
  const before = structuredClone([draft, tip]);
  assert.equal((await check(draft, tip)).status, "MATCH");
  const report = await check(draft, tip, { ...reference, href: target });
  assert.equal(report.status, "REVIEW");
  assert.deepEqual(report.differences, []);
  assert.deepEqual(report.expectedLink, {
    paragraph: 1,
    draft: "different target",
    tiptap: "different target",
    gotipe: "different target",
  });
  assert.deepEqual([draft, tip], before);
  assert.doesNotMatch(JSON.stringify(report), /example\.org|route A|Friday|amp;/);
});

test("separates three snapshots and preserves the existing differences", async () => {
  for (const [file, verdict] of [
    ["kept", "match"],
    ["changed", "different target"],
    ["lost", "missing link"],
  ]) {
    const tip = fixture(file);
    const draft = fixture("draft");
    const report = await check(draft, tip, reference);
    assert.deepEqual(report.differences, (await check(draft, tip)).differences);
    assert.deepEqual(report.expectedLink, { paragraph: 1, draft: "match", tiptap: verdict, gotipe: verdict });
    assert.equal(report.status, file === "kept" ? "MATCH" : "REVIEW");
  }
  const bothLost = fixture("draft");
  bothLost.blocks[0].entityRanges = [];
  const report = await check(bothLost, fixture("lost"), reference);
  assert.equal(report.links, 0);
  assert.equal(report.status, "REVIEW");
  assert.equal(report.expectedLink.draft, "missing link");
});

test("a repeated label needs an explicit start in Unicode code points", async () => {
  const draft = fixture("draft");
  const tip = fixture("kept");
  draft.blocks[0].text += " route A";
  tip.content[0].content[2].text += " route A";
  const run = (options) => check(draft, tip, { ...reference, ...options });
  const result = await run({});
  assert.equal(result.status, "REVIEW");
  assert.equal(result.expectedLink.draft, "ambiguous label");
  assert.equal((await run({ start: 6 })).status, "MATCH");
  assert.equal((await run({ start: 7 })).expectedLink.tiptap, "label not at start");
  assert.equal((await run({ start: 29 })).expectedLink.gotipe, "missing link");
  assert.equal((await run({ label: "Route A" })).expectedLink.draft, "label not found");
  assert.equal((await run({ paragraph: 2 })).expectedLink.gotipe, "paragraph not found");
  assert.equal((await run({ label: "route", start: 6 })).expectedLink.gotipe, "different range");
});

test("a trusted label can cross bold text and include emoji or decomposed accents", async () => {
  const draft = fixture("draft");
  const tip = fixture("kept");
  const label = "e\u0301🧭";
  draft.blocks.unshift({ ...draft.blocks[0], text: "Title", entityRanges: [] });
  draft.blocks[1].text = "🧭 " + label;
  draft.blocks[1].entityRanges = [{ offset: 2, length: 3, key: 0 }];
  const link = tip.content[0].content[1].marks[0];
  tip.content = [
    { type: "paragraph", content: [{ type: "text", text: "Title" }] },
    { type: "paragraph", content: [
      { type: "text", text: "🧭 " },
      { type: "text", text: "e\u0301", marks: [link, { type: "bold" }] },
      { type: "text", text: "🧭", marks: [link] },
    ] },
  ];
  const expected = { ...reference, label, paragraph: 2, start: 2 };
  assert.equal((await check(draft, tip, expected)).status, "MATCH");
  assert.equal((await check(draft, tip, { ...expected, label: "é🧭" })).status, "REVIEW");
});

test("malformed references cannot silently weaken the check", async () => {
  for (const value of [
    null, [], {}, "url", { ...reference, paragraph: 0 }, { ...reference, start: -1 },
    { ...reference, start: 1.5 }, { ...reference, start: "6" }, { ...reference, label: "" },
    { ...reference, label: "\ud800" }, { ...reference, href: " " }, { ...reference, href: 3 },
    { ...reference, offest: 6 }, { ...reference, paragraph: Number.MAX_SAFE_INTEGER + 1 },
  ]) await assert.rejects(check(fixture("draft"), fixture("kept"), value));
});

test("a correct reference cannot hide a change elsewhere", async () => {
  const tip = fixture("kept");
  tip.content[0].content[2].text = " after Sunday.";
  const report = await check(fixture("draft"), tip, reference);
  assert.equal(report.expectedLink.tiptap, "match");
  assert.equal(report.expectedLink.gotipe, "match");
  assert.equal(report.status, "REVIEW");
  assert.equal(report.differences[0].issue, "text changed");
});

test("overlapping occurrences in one word are ambiguous until a start is provided", async () => {
  const tip = fixture("kept");
  const draft = fixture("draft");
  tip.content[0].content[0].text = "aaaa ";
  draft.blocks[0].text = "aaaa route A before Friday.";
  draft.blocks[0].entityRanges[0].offset = 5;
  const report = await check(draft, tip, { ...reference, label: "aaa" });
  assert.equal(report.status, "REVIEW");
  assert.equal(report.expectedLink.gotipe, "ambiguous label");
});
