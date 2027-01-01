# Check links after a Draft.js to Tiptap migration

All three examples say “🧭 See route A before Friday.” Only one still points to route A.

This Node.js example checks a Draft.js raw export against a Tiptap JSON file you already have. Then it imports the Tiptap file with [GoTipe](https://gotipe.com/compare/tiptap/?utm_source=github&utm_medium=referral&utm_campaign=draftjs_migration#check-links-after-a-draftjs-to-tiptap-migration) and checks what the headless editor reads back. It cannot generate the Tiptap file for you.

If the address was already wrong in Draft.js, both files can agree. You can also [check one link against an address you trust](#check-one-link-against-an-address-you-trust).

Have only Tiptap JSON? [Check the link across a line break](#does-a-link-survive-shiftenter) offline with one file. If it contains headings or lists, [pick a paragraph by block number](#check-one-paragraph-below-a-heading).

Starting with Slate? [Compare two links with the same label](slate/README.md) using one paragraph from each export. This separate check uses UTF-16 offsets.

## Try the three cases

[Watch the 30-second link check](https://veniameen.github.io/gotipe-react-markdown-example/route-a.mp4) · [English captions](https://veniameen.github.io/gotipe-react-markdown-example/route-a.vtt)

The map follows the saved address behind “route A” in each sample. The checker never opens those URLs.
Both the missing link and the changed address are already in the Tiptap files. The animation was made with AI assistance.

[Download the offline link checker](https://raw.githubusercontent.com/veniameen/gotipe-draftjs-migration-example/0ea0715d75f4873907841310f2ee863a568b7558/gotipe-link-check.zip) and verify its
[SHA-256 checksum](https://raw.githubusercontent.com/veniameen/gotipe-draftjs-migration-example/0ea0715d75f4873907841310f2ee863a568b7558/gotipe-link-check.zip.sha256). Extract it and open a terminal in
`gotipe-link-check`. With Node.js 24 you can disconnect and run `node demo.mjs`.
The ZIP bundles GoTipe migration 0.1.2 and works without npm.

`kept`, `lost` and `changed` are the samples. To check your own copies,
run `node check.mjs draft.json tiptap.json` with the paths to both files.
For a broader report on Tiptap attributes and unsupported nodes, use the [separate import audit](https://raw.githubusercontent.com/veniameen/gotipe-draftjs-migration-example/0ea0715d75f4873907841310f2ee863a568b7558/gotipe-tiptap-audit.zip)
([SHA-256](https://raw.githubusercontent.com/veniameen/gotipe-draftjs-migration-example/0ea0715d75f4873907841310f2ee863a568b7558/gotipe-tiptap-audit.zip.sha256)). In that folder, run `node audit.mjs tiptap.json`.
Keep the output local. It includes the file path.

To run the tests too, use Node.js 24 and npm in a checkout of this repository.

```sh
npm ci --ignore-scripts
npm test
npm run demo
```

| Tiptap file | What happened to “route A” | Expected result |
| --- | --- | --- |
| [kept.json](fixtures/kept.json) | Targets route A | MATCH |
| [lost.json](fixtures/lost.json) | Plain text | REVIEW, missing link |
| [changed.json](fixtures/changed.json) | Targets route B | REVIEW, different target |

Each Tiptap file passes GoTipe validation without an import warning. Once the link has gone missing, a valid paragraph of plain text gives the importer no reason to complain. The [original Draft.js export](fixtures/draft.json) supplies the missing evidence.

## Does a link survive Shift+Enter?

A link on “North” and a link on “Pier” can share an address while the break between them has no link. To find out where that happened, compare the saved Tiptap marks with a GoTipe headless editor's readback.

[Download the Tiptap break checker](https://raw.githubusercontent.com/veniameen/gotipe-draftjs-migration-example/0c030a11b36b4e445725d0bcfcc9b25a9083268a/gotipe-tiptap-breaks.zip) and verify its [SHA-256 checksum](https://raw.githubusercontent.com/veniameen/gotipe-draftjs-migration-example/0c030a11b36b4e445725d0bcfcc9b25a9083268a/gotipe-tiptap-breaks.zip.sha256). Extract it, open a terminal in `gotipe-tiptap-breaks` and use Node.js 24. The ZIP runs offline without npm. In this repository the same commands work after `npm ci --ignore-scripts`.

```sh
node check-breaks.mjs fixtures/tiptap-lines.json
node check-breaks.mjs fixtures/tiptap-gap.json
node check-breaks.mjs fixtures/tiptap-unlinked.json
```

All three files have the same words. The first returns `MATCH` at offset 11. The second reports `gap between matching links` in the **source**. The third has no links at all. Both return `REVIEW` and exit with 1 on purpose. In each sample `imported: unchanged` means GoTipe read back what the file supplied.

Save the output of Tiptap's `editor.getJSON()` as a UTF-8 JSON file outside the repository. No Draft.js export is needed.

- **Only paragraphs?** Run `node check-breaks.mjs ../tiptap.json` to check the whole document.
- **Headings or lists too?** Run `node check-breaks.mjs ../tiptap.json --list`. Pick a listed block number and replace `--list` with `--block N`, substituting that number for `N`. This checks only that top-level paragraph. Nested paragraphs are skipped.

Run `node check-breaks.mjs --help` to see the commands without opening a file. The checker reads the file locally, never follows the links and prints positions and fixed labels. It omits paths, text and URLs even on errors. Keep your file and report private.

- **0 · MATCH** means at least one link spans a break, the paragraph text and every link range and exact `href` survived, and no suspicious break was found. `crossing` counts breaks with the same link on both sides and on the break itself.
- **1 · REVIEW** also covers a link on a break without matching neighbors, or changes anywhere in the links. `lost`, `added` or `different target` under `imported` indicates a change at the break during import and readback. A gap in the input can be intentional.
- **2 · Cannot check** means setup, input, import or validation failed, or changed text made exact comparison impossible. No migration verdict is available.

Paragraphs start at 1. Offsets count Unicode code points from 0 within a paragraph. A break and the compass emoji each count as one. Use one standard Tiptap document up to 1 MiB with unique JSON keys, flat paragraphs, text and at least one explicit `hardBreak` or `hard_break` between text nodes. No leading, trailing or consecutive breaks, embedded newlines, block attributes or custom fields. The supported marks are `bold`, `italic` and `link` with a nonblank `href` and optional `target`, `rel`, `class` and `title`. Only text and link ranges and destinations are compared. Check styling, other attributes and the intended destination separately.

### Check one paragraph below a heading

The two paragraphs in `fixtures/tiptap-article.json` look alike. A heading takes the first slot. Which link spans the break between “North” and “Pier”?

```sh
node check-breaks.mjs fixtures/tiptap-article.json --list
node check-breaks.mjs fixtures/tiptap-article.json --block 2
node check-breaks.mjs fixtures/tiptap-article.json --block 3
```

The list shows blocks 2 and 3. Block 2 gives `MATCH`. Block 3 gives `REVIEW` and exits with 1. Its source already has a gap. Both reports show the break at offset 11.

Replace the sample path with a copy of your own Tiptap export. Count from 1 in the document’s top-level `content` array, including headings and lists. `--list` shows paragraphs that contain a direct break and how many such breaks each has. It skips nested paragraphs. A successful listing only locates candidates.

`--block N` imports the selected paragraph in isolation. The report gives the original block number and the total block count under `scope`. The usual paragraph and mark restrictions apply to the selected block. Other blocks are outside the comparison. A match for one paragraph tells you nothing about the rest of the document. Omit both flags to check an entire flat document.

[Report a result or ask for help](https://github.com/veniameen/gotipe/issues/new?template=integration_help.yml) on GitHub. If you choose to reply, say whether you checked a sample or your own export, one paragraph or the whole file, and whether the link survived or where it first differed. Issues are public. Keep exports, paths, URLs and text private.

## Check two files locally

Used Shift+Enter? [Check the link across both lines](#when-a-link-crosses-a-line-break)
with the offline link checker. Older copies can stop at a hard break.

Have headings or lists around a link? [Check only the two corresponding paragraphs](#when-a-heading-comes-before-the-link).

Keep private exports outside the repository. Pass the original first, followed by the corresponding Tiptap export. Try the commands below with the sample files first.

```sh
node check.mjs fixtures/draft.json fixtures/kept.json
node check.mjs fixtures/draft.json fixtures/lost.json
```

The second command exits with 1 on purpose. In paragraph 1, the missing link spans `[6, 13)`. Draft.js serialized the starting position as six Unicode code points. JavaScript's `indexOf("route A")` returns seven because the compass takes two UTF-16 code units. The end position is exclusive.

- **0 · MATCH** means paragraph text, link coverage and the exact destination strings agree at both steps. No import warnings or unmapped fields were reported.
- **1 · REVIEW** identifies differences by step and paragraph, or counts fields and warnings that need review. A change to the text prevents an exact range comparison in that paragraph.
- **2 · Cannot compare** means a read, format, import or validation failure. Use regular UTF-8 JSON files, each at most 1 MiB, including the optional reference.

In a source checkout, install dependencies before going offline. The ZIP is ready to run. The check reads local files, never opens a destination, and prints counts, stages and positions. It leaves out document text, URLs and input paths. Keep originals and review the [full Tiptap import report](https://gotipe.com/docs/guides/audit-tiptap-json-before-migration/) before replacing saved documents.

## Did a particular link survive?

Pick a link you remember from the original document. Create a `copies` folder next to this project. Save a copy of the Draft.js export there as `draft.json` and the Tiptap export as `tiptap.json`. From the project directory, run

```sh
node check.mjs ../copies/draft.json ../copies/tiptap.json
```

Check `links` first. It counts link ranges across the Draft.js export. A `MATCH` with `"links": 0` means both files have no links to compare. If you expected one, check the original paragraph’s `entityRanges` and the corresponding entry in `entityMap`.

If the `Draft.js to Tiptap` step reports `different target`, open the reported paragraph in both files. In [changed.json](fixtures/changed.json), the words still say “route A” but `attrs.href` ends in `/b`. The Draft.js entity points to `/a`. Check which address you intended, correct the mapping if needed, then export again and rerun the comparison.

[Share the outcome in one comment](https://github.com/veniameen/gotipe/issues/2) or
[ask for help with the comparison](https://github.com/veniameen/gotipe/issues/new?template=integration_help.yml&title=Draft.js%20link%20check).
Was this a sample or your own export? Which step first differed? If you corrected the mapping, what happened on the next run?
One sentence is enough. Issues are public. Leave out the files, link labels, URLs, names and paths.

## Check one link against an address you trust

Suppose a link should end in `?slot=4&day=Tu`. Both files store the literal string `?slot=4&amp;day=Tu`. Comparing the exports alone gives `MATCH`. An independent address lets you catch that mistake.

Try the [sample reference](fixtures/expected.json) in either version.

```sh
node check.mjs fixtures/draft.json fixtures/kept.json --expect-link fixtures/expected.json
```

To see a shared mistake, make a local copy of `expected.json`, change the address to end in `/b` and pass that copy instead. Both exports still point to A. You should see `REVIEW` with three `different target` results even though `differences` is empty.

For your own files, save the following as `../copies/expected.json`. Replace the values with the paragraph number, the full clickable text and the destination from a trusted source such as an approved routing table. Copying the URL from either export can repeat the very error you want to detect. Keep this file local too.

```json
{
  "paragraph": 1,
  "label": "route A",
  "href": "https://example.org/routes/a"
}
```

```sh
node check.mjs ../copies/draft.json ../copies/tiptap.json --expect-link ../copies/expected.json
```

Read `expectedLink` in order. The three fields cover Draft.js, Tiptap and the document read back from GoTipe.

| draft | tiptap | gotipe | Where to look |
| --- | --- | --- | --- |
| match | different target | different target | Inspect the conversion to Tiptap. |
| different target | different target | different target | Verify the reference and the original export first. |
| match | match | match | This link passed. Check the overall status for other changes. |

Count paragraphs from 1. The label must cover exactly one linked range. Adjacent runs with the same destination count as one link. The checker compares literal strings and never visits the URL. If the label occurs twice, add `"start": 6` to the sample reference to select the occurrence at code point 6. Count from 0, including spaces. The compass emoji counts as one code point. Without a position, repeated text gives `ambiguous label` and exit code 1.

If a file is missing, too large or invalid JSON, the checker names its role
(Draft.js, Tiptap or reference) and exits with code 2. Check the path relative
to the folder where you ran the command. Keep file names and paths private.

A malformed reference also gives exit code 2. Run `node check.mjs --help` for the field names. Keep the address inside the JSON file so it stays out of your command history.

## When a link crosses a line break

In [the Draft.js example](fixtures/draft-lines.json), the link starts at
“North” and ends after “Pier” on the next line. One Draft.js entity spans both
words and the newline. [Tiptap](fixtures/tiptap-lines.json) stores a link mark
on each word and on the `hardBreak` between them.

In the [offline checker](#try-the-three-cases), run the command below.
If your copy lacks `draft-lines.json`, download the linked ZIP first.

```sh
node check.mjs fixtures/draft-lines.json fixtures/tiptap-lines.json
```

Expect `MATCH` and exit 0. The words and the newline stay linked after the
import. Version 0.1.1 of `@gotipe/migration` dropped the mark on the newline.
This example uses [the fix](https://github.com/veniameen/gotipe/commit/96f4c76882e1b5688d89cca59ee0c252a862edf6)
in version 0.1.2.

To see an interrupted link, make a copy of `tiptap-lines.json` and remove
only the `marks` array from the `hardBreak` in that copy. Run the same check
with the copy as the second file. Expect `REVIEW` and exit 1. The report
shows `Draft.js to Tiptap` and `link interrupted at line break` at
`[11, 12)`. Both words still point to the right address.

A single link can span several lines, such as a three-line street address.
When the words still point to the same URL, the checker reports each
gap separately. Two consecutive unlinked newlines form one gap. Positions
count Unicode code points from zero. The end position is exclusive.
If a word lost its link or the last line points elsewhere, inspect the full
list of missing and extra ranges.

For your own exports, replace both sample paths in that command. If the
report names `Draft.js to Tiptap`, look at the link mark on the break in the
exported JSON before changing the importer. If you intended two separate links,
leave the break unmarked. Keep the files private.

## When a heading comes before the link

A heading stops the whole-file check. You can still compare one paragraph in place. Suppose the Draft.js file starts with a heading and the paragraph you need. The Tiptap file has the same heading, an empty paragraph and then your paragraph.

```sh
node check.mjs ../copies/draft.json ../copies/tiptap.json --blocks 2 3
```

Count from 1 in Draft.js `blocks` and Tiptap `content`. Count every top-level entry, including headings and blank paragraphs. Pick an unstyled paragraph at depth zero in Draft.js and a paragraph in Tiptap. The checker uses the original entity map. You can leave both exports intact.

- `BLOCK_MATCH` (exit 0) covers this pair only. Check `links` before assuming either paragraph contains a link.
- `BLOCK_REVIEW` (exit 1) flags a difference or import concern in the selected pair. A changed destination appears under `differences`.
- Exit 2 means the check could not run. Verify both positions and the types of the selected blocks.

For an independent check, append `--expect-link ../copies/expected.json` and set `paragraph` to the Draft.js block number, here `2`. A different number stops the check. The tool never checks the other blocks in this mode. Omit `--blocks` for the whole-file comparison of two flat exports.

## Supported input

Use flat Draft.js `unstyled` blocks at depth zero with `entityRanges` referencing `LINK` entries in `entityMap`. The app's destination must be in `data.url` or `data.href`. The Tiptap document must contain paragraphs with text, optional marks and optional line breaks (`hardBreak` or `hard_break` with no fields beyond the type and marks). Each break counts as one newline. A link needs `attrs.href`. Adjacent runs with the same destination count as one link even when bold splits the label. Different destinations remain separate.

The comparison ignores styles, IDs, unused entities and custom metadata in the source. It does not check URL safety, follow redirects, or certify the entire migration. Nested lists, images, mentions and custom inline nodes need a separate mapping. Use plain JSON with unique keys.

The fixtures came from [Draft.js 0.11.7 convertToRaw](https://draftjs.org/docs/api-reference-data-conversion/) and [Tiptap 3.35.2 getJSON](https://tiptap.dev/docs/editor/api/editor) with the [Link extension](https://tiptap.dev/docs/editor/extensions/marks/link). The [Draft.js range encoder](https://github.com/facebookarchive/draft-js/blob/main/src/model/encoding/encodeEntityRanges.js) explains the offset calculation. The checker uses the MIT packages `@gotipe/migration@0.1.2` and `@gotipe/core@0.1.7`.

## Ask for help or share a result

[Open a public GitHub issue about the link check](https://github.com/veniameen/gotipe/issues/new?template=integration_help.yml&title=Draft.js%20link%20check). You can ask before installing. One sentence about your task is enough.

If you already [reported it in this example](https://github.com/veniameen/gotipe-draftjs-migration-example/issues), follow up in the same thread.
For `--blocks`, mention that you checked one pair of paragraphs. For `--expect-link`, say whether the original matched the reference.
Keep documents, link labels, URLs, file names and paths private.

[MIT license](LICENSE-MIT). Maintained by the GoTipe project. AI assisted with the example and documentation.
