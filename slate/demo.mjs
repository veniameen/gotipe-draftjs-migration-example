import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { check } from "./compare-links.mjs";

const read = file => JSON.parse(readFileSync(new URL(file, import.meta.url), "utf8"));
const slate = read("slate.json");
const tiptap = read("tiptap.json");
function run(label, edit, expected) {
  const copy = structuredClone(tiptap);
  edit(copy.content[0].content);
  const result = check(slate, copy);
  assert.deepEqual(result, expected);
  console.log(label.padEnd(22), result.join(", ") || "MATCH");
}
console.log("🚀 Compare spec with spec.");
run("Second link removed", p => delete p[3].marks, ["MISSING [21, 25)"]);
run("Points to v1", p => { p[3].marks[0].attrs.href = p[1].marks[0].attrs.href; }, ["CHANGED [21, 25)"]);
run("Points to v2 again", p => p, []);
run("Bold on half the word", p => {
  const second = structuredClone(p[3]);
  p[3].text = "sp";
  second.text = "ec";
  second.marks.push({ type: "bold" });
  p.splice(4, 0, second);
}, []);
run("One letter unlinked", p => {
  p[3].text = "spe";
  p[4].text = "c.";
}, ["MISSING [21, 25)", "ADDED [21, 24)"]);
const changed = structuredClone(tiptap);
changed.content[0].content[0].text = "Compare ";
assert.throws(() => check(slate, changed), /identical text/);
assert.throws(() => check([...slate, ...slate], tiptap), /Review/);
assert.throws(() => check([{ ...slate[0], ticket: "Q-57" }], tiptap), /Review/);
