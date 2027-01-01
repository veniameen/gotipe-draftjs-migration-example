import test from "node:test";
import assert from "node:assert/strict";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { inspectBreaks } from "../check-breaks.mjs";
import { tiptapParagraphs } from "../links.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const file = name => join(root, "fixtures", "tiptap-" + name + ".json");
const read = name => JSON.parse(readFileSync(file(name), "utf8"));
const run = (args, cwd = root) => spawnSync(process.execPath, ["check-breaks.mjs", ...args], { cwd, encoding: "utf8" });

function local(t) {
  const dir = mkdtempSync(join(tmpdir(), "private-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return join(dir, "private-name.json");
}

function cannotCheck(r) {
  assert.equal(r.status, 2);
  assert.equal(r.stdout, "");
  assert.match(r.stderr, /^Cannot check\. Verify the setup, UTF-8 JSON \(up to 1 MiB\), flat paragraphs and explicit line breaks\.\n$/);
}

for (const [fixture, status, source] of [
  ["lines", 0, "linked"],
  ["gap", 1, "gap between matching links"],
  ["unlinked", 1, "unlinked"],
]) {
  test("one Tiptap export, " + fixture, () => {
    const input = readFileSync(file(fixture));
    const r = run([file(fixture)]);
    assert.equal(r.status, status);
    assert.equal(r.stderr, "");
    assert.deepEqual(JSON.parse(r.stdout), {
      status: status === 0 ? "MATCH" : "REVIEW",
      crossing: status === 0 ? 1 : 0,
      breaks: [{ paragraph: 1, offset: 11, source, imported: "unchanged" }],
      differences: [],
    });
    assert.deepEqual(readFileSync(file(fixture)), input);
  });
}

test("a simulated import loss, addition or destination change has its own verdict", () => {
  const linked = tiptapParagraphs(read("lines"));
  const gap = tiptapParagraphs(read("gap"));
  const changed = read("lines");
  changed.content[0].content[2].marks[0].attrs.href = "https://example.invalid/private";
  const other = tiptapParagraphs(changed);
  const position = { paragraph: 1, offset: 11 };
  assert.deepEqual(inspectBreaks(linked, gap), [{ ...position, source: "linked", imported: "lost" }]);
  assert.deepEqual(inspectBreaks(gap, linked), [{ ...position, source: "gap between matching links", imported: "added" }]);
  assert.deepEqual(inspectBreaks(linked, other), [{ ...position, source: "linked", imported: "different target" }]);
  assert.throws(() => inspectBreaks(linked, []));
  assert.throws(() => inspectBreaks(linked, [{ text: "private", links: [] }]));
});

test("code points, a split label, another paragraph and an already missing mark", t => {
  const path = local(t);
  const doc = read("lines");
  const parts = doc.content[0].content;
  parts[0].text = "🧭 Яe\u0301";
  parts[1].marks.push({ type: "bold" });
  parts[2].type = "hard_break";
  parts[3].marks.unshift({ type: "italic" });
  doc.content.unshift({ type: "paragraph" });
  doc.content.push(read("gap").content[0]);
  writeFileSync(path, "\uFEFF" + JSON.stringify(doc));
  const result = run([path]);
  assert.equal(result.status, 1);
  assert.equal(result.stderr, "");
  assert.deepEqual(JSON.parse(result.stdout), {
    status: "REVIEW",
    crossing: 1,
    breaks: [
      { paragraph: 2, offset: 10, source: "linked", imported: "unchanged" },
      { paragraph: 3, offset: 11, source: "gap between matching links", imported: "unchanged" },
    ],
    differences: [],
  });
});

test("a mark on the break alone cannot prove a link crosses the break", t => {
  const path = local(t);
  const doc = read("unlinked");
  doc.content[0].content[2] = read("lines").content[0].content[2];
  writeFileSync(path, JSON.stringify(doc));
  const r = run([path]);
  assert.equal(r.status, 1);
  assert.equal(JSON.parse(r.stdout).breaks[0].source, "linked without matching neighbors");
  assert.doesNotMatch(r.stdout + r.stderr, /private|North|https:|example\.org/);
});

test("reject unsupported input even alongside a genuine linked break", t => {
  const path = local(t);
  const link = { type: "link", attrs: { href: "https://example.invalid/private" } };
  const text = { type: "text", text: "private" };
  const br = { type: "hardBreak" };
  const paragraph = content => ({ type: "paragraph", content });
  for (const block of [
    { type: "paragraph", attrs: { id: "private" } }, { type: "heading" }, { type: "bulletList" },
    paragraph([br, text]), paragraph([text, br]), paragraph([text, br, br, text]),
    paragraph([{ type: "image" }]), paragraph([{ ...text, text: "a\nb" }]),
    paragraph([{ ...text, marks: [link, link] }]), paragraph([{ ...text, marks: null }]),
    paragraph([{ ...text, marks: [{ type: "private" }] }]),
    paragraph([{ ...text, marks: [{ type: "link", attrs: { href: " " } }] }]),
    paragraph([{ ...text, marks: [{ type: "link", attrs: { ...link.attrs, id: "private" } }] }]),
    paragraph([text, { ...br, content: [text] }, text]), paragraph([{ ...text, text: "\ud800" }]),
  ]) {
    const doc = read("lines");
    doc.content.push(block);
    writeFileSync(path, JSON.stringify(doc));
    cannotCheck(run([path]));
  }
});

test("file, parser, setup and usage failures omit paths and data", t => {
  const path = local(t);
  const folder = join(path, "..");
  cannotCheck(run([path]));
  cannotCheck(run([folder]));
  for (const input of [
    '{"private":"https://example.invalid/private",oops}', "", Buffer.from([0xff]),
    JSON.stringify(read("lines")) + " ".repeat(1024 * 1024),
    JSON.stringify({ type: "doc", content: [{ type: "paragraph" }] }),
  ]) {
    writeFileSync(path, input);
    cannotCheck(run([path]));
  }
  copyFileSync(join(root, "check-breaks.mjs"), join(folder, "check-breaks.mjs"));
  cannotCheck(run([file("lines")], folder));
  for (const args of [[], [path, path], ["--private"]]) {
    const r = run(args);
    assert.equal(r.status, 2);
    assert.equal(r.stdout, "");
    assert.equal(r.stderr, "Supply one local Tiptap JSON file.\n");
  }
});
