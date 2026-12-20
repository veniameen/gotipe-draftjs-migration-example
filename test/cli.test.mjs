import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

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
  }
  for (const extra of [["--expect-link"], ["--unknown", "private_1"], ["--expect-link", ""]]) {
    const result = run("fixtures/draft.json", "fixtures/kept.json", ...extra);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, "");
    assert.doesNotMatch(result.stderr, /private_1/);
  }
});
