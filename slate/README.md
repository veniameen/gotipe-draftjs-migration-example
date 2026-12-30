# Check links after a Slate to Tiptap migration

“🚀 Compare spec with spec.” Both words look the same. In the [Slate sample](slate.json)
the first “spec” points to v1 and the second to v2. Copy the first address over the
second in the [Tiptap sample](tiptap.json) and a plain-text comparison will still pass.

[Watch the 27-second example](https://veniameen.github.io/gotipe-react-markdown-example/spec.mp4) · [English captions](https://veniameen.github.io/gotipe-react-markdown-example/spec.vtt) · [Transcript](transcript.md)

## Try the sample

[Download the offline checker](https://raw.githubusercontent.com/veniameen/gotipe-draftjs-migration-example/a4db2d7079e1d6c2d6a255e9633350fd990b8033/gotipe-slate-links.zip) and verify its [SHA-256 checksum](https://raw.githubusercontent.com/veniameen/gotipe-draftjs-migration-example/a4db2d7079e1d6c2d6a255e9633350fd990b8033/gotipe-slate-links.zip.sha256).
Extract the archive. From `gotipe-slate-links`, run `node demo.mjs` with Node.js 24.
You can disconnect before opening any documents. The ZIP includes the GoTipe runtime.

For a source checkout, start in the repository root instead.

```sh
npm ci --ignore-scripts --no-audit --no-fund
cd slate
node demo.mjs
```

The demo changes copies in memory. Removing the second link gives `MISSING [21, 25)`.
Pointing it to v1 gives `CHANGED [21, 25)`. Restore v2 and the links match, even
if bold formatting splits the second word into two text runs.

## Check your own paragraph

Start with two existing exports. Make local copies containing one corresponding
paragraph each. Keep your files outside the checkout. Use a Slate array with a
`paragraph` and inline `link` nodes, and a Tiptap `doc` containing a `paragraph`
with text nodes and link marks. See the samples for the exact shapes.

```sh
node check.mjs /path/to/slate.json /path/to/tiptap.json
```

| Exit | Result | Interpretation |
| --- | --- | --- |
| 0 | MATCH | Same imported text, link ranges and literal destinations. |
| 1 | CHANGED, MISSING or ADDED | At least one address or range differs. A shifted link appears as a missing range and an added range. |
| 2 | REVIEW | No comparison. Check the encoding, file shapes, text, source links and import warnings. |

Offsets start at zero and count UTF-16 code units. The rocket takes two.
`[21, 25)` covers positions 21 through 24. Adjacent runs with the same address
form one range. Both paragraphs must have identical text and the Slate paragraph
must contain at least one link.

Use small, trusted UTF-8 JSON files with unique keys. The [GoTipe importers](https://gotipe.com/docs/conversion/migration/#migrate-from-slate-and-tiptap)
read each export independently. This check compares only the imported text and
links. It cannot generate a Tiptap document or catch an address that was already
wrong in both files. It never follows a link or tests whether a URL is safe.

The command prints ranges and results only. If you share a result, tell us which
check failed and whether the correction worked. Keep filenames, text and URLs private.

Maintained by GoTipe. AI assisted with the example, video and documentation.
