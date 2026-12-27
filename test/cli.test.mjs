import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const run = (...args) =>
  spawnSync(process.execPath, ["check.mjs", ...args], {
    cwd: new URL("../", import.meta.url),
    encoding: "utf8",
    timeout: 5000,
  });

test("CLI distinguishes MATCH, REVIEW and unsupported input", () => {
  const a = "fixtures/draft.json";
  for (const [file, code] of [
    ["kept", 0],
    ["lost", 1],
    ["changed", 1],
  ]) {
    const res = run(a, `fixtures/${file}.json`);
    assert.equal(res.status, code);
    assert.equal(JSON.parse(res.stdout).status, code ? "REVIEW" : "MATCH");
    assert.doesNotMatch(res.stdout, /example\.org|Friday|route A/);
    assert.equal(res.stderr, "");
  }
  assert.equal(run().status, 2);
  assert.equal(run(a, a).status, 2);
});

test("read failures leave files untouched and print no source, URLs or paths", (t) => {
  const temp = mkdtempSync(join(tmpdir(), "migration-check-"));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const path = join(temp, "private_name.json");
  for (const bytes of [null, Buffer.from("private_text"), Buffer.of(0xff), Buffer.alloc(1048577)]) {
    if (bytes) writeFileSync(path, bytes);
    const res = run(path, "fixtures/kept.json");
    assert.equal(res.status, 2);
    assert.equal(res.stdout, "");
    assert.match(res.stderr, /Could not compare/);
    assert.doesNotMatch(res.stderr, /private_|example\.org|Friday|route A/);
    if (bytes) assert.deepEqual(readFileSync(path), bytes);
  }
});

test("the optional reference stays local, including failures and paths with spaces", (t) => {
  const temp = mkdtempSync(join(tmpdir(), "migration-check-"));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const path = join(temp, "private_пример with spaces.json");
  const args = ["fixtures/draft.json", "fixtures/kept.json", "--expect-link"];
  const reference = { paragraph: 1, label: "route A", href: "https://example.org/private_token" };
  const expected = run(...args, "fixtures/expected.json");
  assert.equal(expected.status, 0);
  assert.equal(JSON.parse(expected.stdout).expectedLink.gotipe, "match");
  for (const [content, code] of [
    [null, 2],
    [Buffer.alloc(1048577), 2],
    [Buffer.of(0xff), 2],
    ["private_invalid_json", 2],
    ["null", 2],
    [JSON.stringify({ ...reference, start: false }), 2],
    [JSON.stringify({ ...reference, label: "private_canary" }), 1],
    [JSON.stringify(reference), 1],
  ]) {
    if (content !== null) writeFileSync(path, content);
    const result = run(...args, path);
    assert.equal(result.status, code);
    assert.doesNotMatch(result.stdout + result.stderr, /private_|пример|example\.org|Friday|route A/);
    if (code === 2) {
      assert.equal(result.stdout, "");
      assert.match(result.stderr, /Could not compare/);
    } else {
      assert.equal(result.stderr, "");
      assert.equal(JSON.parse(result.stdout).status, "REVIEW");
    }
    if (content !== null) assert.deepEqual(readFileSync(path), Buffer.from(content));
  }
});

test("help and incomplete options never fall back to the default comparison", () => {
  for (const arg of ["--help", "-h"]) {
    const help = run(arg);
    assert.equal(help.status, 0);
    assert.match(help.stdout, /--expect-link fixtures\/expected.json/);
    assert.match(help.stdout, /README[.]md/);
    assert.match(help.stdout, /public/i);
    assert.match(help.stdout, /omit.*labels.*URLs.*paths/i);
    assert.equal(help.stderr, "");
  }
  for (const extra of [["--expect-link"], ["--unknown", "private_1"], ["--expect-link", ""]]) {
    const result = run("fixtures/draft.json", "fixtures/kept.json", ...extra);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, "");
    assert.doesNotMatch(result.stderr, /private_1/);
  }
});

test("select two top-level paragraphs without claiming a whole file match", (t) => {
  const temp = mkdtempSync(join(tmpdir(), "migration-pair-"));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const fixture = (name) =>
    JSON.parse(readFileSync(new URL("../fixtures/" + name + ".json", import.meta.url), "utf8"));
  const file = (name, value) => {
    const path = join(temp, "PRIVATE выбор " + name + ".json");
    writeFileSync(path, JSON.stringify(value));
    return path;
  };
  const draft = fixture("draft");
  draft.blocks.unshift({ type: "header-one", text: "PRIVATE heading", depth: 0 });
  const a = file("original", draft);
  const reference = file("reference", { ...fixture("expected"), paragraph: 2 });
  for (const [kind, issue] of [
    ["kept", undefined], ["lost", "missing link"], ["changed", "different target"],
  ]) {
    const tip = fixture(kind);
    tip.content.unshift({ type: "heading" }, { type: "paragraph" });
    const b = file("export", tip);
    const before = [a, b, reference].map((p) => readFileSync(p));
    const whole = run(a, b);
    assert.equal(whole.status, 2);
    assert.match(whole.stderr, /--blocks/);
    const result = run(a, b, "--blocks", "2", "3", "--expect-link", reference);
    assert.equal(result.status, issue ? 1 : 0, result.stderr);
    assert.equal(result.stderr, "");
    assert.doesNotMatch(result.stdout + whole.stderr, /PRIVATE|выбор|Friday|route A|example\.org/);
    const report = JSON.parse(result.stdout);
    assert.equal(report.status, issue ? "BLOCK_REVIEW" : "BLOCK_MATCH");
    assert.equal(report.scope, "selected blocks only");
    assert.equal(report.draftBlock, 2);
    assert.equal(report.tiptapBlock, 3);
    assert.equal(report.links, 1);
    assert.deepEqual(report.expectedLink, { draft: "match", tiptap: issue ?? "match", gotipe: issue ?? "match" });
    assert.deepEqual(report.differences, issue ?
      [{ stage: "Draft.js to Tiptap", issue, start: 6, end: 13 }] : []);
    assert.deepEqual([a, b, reference].map((p) => readFileSync(p)), before);
    for (const args of [["1", "3"], ["2", "1"], ["2", "3", "--expect-link", "fixtures/expected.json"]]) {
      const bad = run(a, b, "--blocks", ...args);
      assert.equal(bad.status, 2);
      assert.equal(bad.stdout, "");
      assert.doesNotMatch(bad.stderr, /PRIVATE|выбор|Friday|route A|example\.org/);
    }
  }
});

test("bad block positions cannot fall back to auditing a different document", () => {
  const pair = ["fixtures/draft.json", "fixtures/kept.json", "--blocks"];
  const single = run(...pair, "1", "1");
  assert.equal(single.status, 0, single.stderr);
  assert.equal(JSON.parse(single.stdout).status, "BLOCK_MATCH");
  for (const args of [
    [], ["1"], ["0", "1"], ["1", "-1"], ["2", "1"], ["1", "2"], ["1.0", "1"],
    ["1", "9007199254740992"], ["1", "1", "--expect-link"], ["1", "1", "--blocks", "1", "1"],
  ]) {
    const result = run(...pair, ...args);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, "");
  }
});

test("choosing a block still requires a document and the original entity map", (t) => {
  const temp = mkdtempSync(join(tmpdir(), "migration-shape-"));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const file = join(temp, "invalid.json");
  const source = "fixtures/draft.json";
  const target = "fixtures/kept.json";
  const read = (name) => JSON.parse(readFileSync(new URL("../" + name, import.meta.url), "utf8"));
  writeFileSync(file, JSON.stringify({ ...read(target), type: "blockquote" }));
  assert.equal(run(source, file, "--blocks", "1", "1").status, 2);
  writeFileSync(file, JSON.stringify({ ...read(source), entityMap: {} }));
  assert.equal(run(file, target, "--blocks", "1", "1").status, 2);
});

test("the demo never reports a sample result for caller-supplied files or flags", (t) => {
  const temp = mkdtempSync(join(tmpdir(), "migration-demo-"));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const demo = new URL("../demo.mjs", import.meta.url);
  const invoke = (...args) => spawnSync(process.execPath, [fileURLToPath(demo), ...args],
    { cwd: temp, encoding: "utf8", timeout: 5000 });
  for (const args of [
    ["PRIVATE_draft.json", "PRIVATE_target.json"],
    ["PRIVATE 文件.json"],
    ["--expect-link", "PRIVATE_expected.json"],
    ["--help", "PRIVATE.json"],
  ]) {
    const result = invoke(...args);
    assert.equal(result.status, 2, result.stderr);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /node check\.mjs draft\.json tiptap\.json/);
    assert.doesNotMatch(result.stderr, /PRIVATE|MATCH|REVIEW|ENOENT|文件|example\.org/);
  }
  for (const arg of ["--help", "-h"]) {
    const result = invoke(arg);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stderr, "");
    assert.match(result.stdout, /--expect-link/);
    assert.doesNotMatch(result.stdout, /MATCH|REVIEW/);
  }
});

test("the demo with no arguments still runs the three fixtures", () => {
  const result = spawnSync(process.execPath, ["demo.mjs"], {
    cwd: new URL("../", import.meta.url),
    encoding: "utf8",
    timeout: 5000,
  });
  assert.equal(result.status, 0);
  assert.equal(result.stderr, "");
  assert.match(result.stdout, /^kept MATCH .*\nlost REVIEW .*\nchanged REVIEW .*\n$/);
});

test("a missing or malformed input identifies only its role", (t) => {
  const temp = mkdtempSync(join(tmpdir(), "migration-roles-"));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const bad = join(temp, "PRIVATE_file.json");
  const source = "fixtures/draft.json";
  const target = "fixtures/kept.json";
  for (const bytes of [null, Buffer.from("PRIVATE_fragment"), Buffer.of(0xff)]) {
    if (bytes) writeFileSync(bad, bytes);
    for (const [role, args] of [
      ["Draft.js", [bad, target]],
      ["Tiptap", [source, bad]],
      ["reference", [source, target, "--blocks", "1", "1", "--expect-link", bad]],
    ]) {
      const result = run(...args);
      assert.equal(result.status, 2);
      assert.equal(result.stdout, "");
      assert.ok(result.stderr.includes(role + " file"), result.stderr);
      assert.doesNotMatch(result.stderr, /PRIVATE|example\.org|--blocks|heading|at position/);
    }
    if (bytes) assert.deepEqual(readFileSync(bad), bytes);
  }
});
