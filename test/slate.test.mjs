import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const cwd = new URL("../slate/", import.meta.url);
const fixture = (name) => JSON.parse(readFileSync(new URL(name, cwd), "utf8"));

function compare(t, edit, status, expected, encode = (data) => JSON.stringify(data)) {
  const slate = fixture("slate.json");
  const tiptap = fixture("tiptap.json");
  edit(slate[0].children, tiptap.content[0].content, tiptap);
  const dir = mkdtempSync(join(tmpdir(), "private-slate-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const files = [join(dir, "private source.json"), join(dir, "private target.json")];
  const bytes = [slate, tiptap].map((data, i) => Buffer.from(encode(data, i)));
  files.forEach((path, i) => writeFileSync(path, bytes[i]));
  const result = spawnSync(process.execPath, ["check.mjs", ...files], {
    cwd,
    encoding: "utf8",
    timeout: 5000,
  });
  assert.equal(result.status, status);
  assert.doesNotMatch(result.stdout + result.stderr, /private|example\.org|spec|Compare|🚀/);
  if (status === 2) {
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /^REVIEW\b/);
  } else {
    assert.equal(result.stderr, "");
    assert.match(result.stdout.trim(), expected);
  }
  files.forEach((path, i) => assert.deepEqual(readFileSync(path), bytes[i]));
}

test("Slate CLI matches the original pair and a link split by bold formatting", (t) => {
  compare(t, () => {}, 0, /^MATCH\b/);
  compare(t, (s, p) => {
    const link = p[3];
    p.splice(3, 1, { ...link, text: "sp", marks: [...link.marks, { type: "bold" }] },
      { ...link, text: "ec" });
  }, 0, /^MATCH\b/);
});

test("Slate CLI locates the second identical label in UTF-16 after an emoji", (t) => {
  compare(t, (s, p) => {
    p[3].marks[0].attrs.href = s[1].url;
  }, 1, /^CHANGED \[21, 25\)$/);
  compare(t, (s, p) => {
    delete p[3].marks;
  }, 1, /^MISSING \[21, 25\)$/);
  compare(t, (s, p) => {
    p[3].text = "spe";
    p[4].text = "c.";
  }, 1, /^MISSING \[21, 25\)\r?\nADDED \[21, 24\)$/);
});

test("Slate CLI rejects empty links, unexpected shapes and unknown metadata", (t) => {
  compare(t, (s) => s.push({ ...s[1], children: [{ text: "" }] }), 2);
  compare(t, (s, p) => p.push({ ...p[1], text: "" }), 2);
  compare(t, (s, p, doc) => doc.content.push({ type: "paragraph" }), 2);
  compare(t, (s, p, doc) => {
    doc.content = null;
  }, 2);
  compare(t, (s) => {
    s[1].privateField = "private";
  }, 2);
  compare(t, (s, p) => {
    p[0].text = "private";
  }, 2);
});

test("Slate CLI refuses malformed Unicode before it can hide different destinations", (t) => {
  compare(t, (s, p) => {
    s[1].url = p[1].marks[0].attrs.href = "https://example.org/\uD800";
  }, 2);
  compare(t, (s, p) => {
    s[0].text = p[0].text = "private\uDFFF";
  }, 2);
  // A non-fatal decoder would collapse both invalid bytes to the same replacement character.
  compare(t, () => {}, 2, undefined, (data, i) => {
    const bytes = Buffer.from(JSON.stringify(data));
    const offset = bytes.indexOf("v2");
    assert.ok(offset > 0);
    bytes[offset] = 0xfe + i;
    return bytes;
  });
});
