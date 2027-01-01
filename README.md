# Check an editor migration offline

Use Node.js 24. Choose the archive for the files you have, verify the checksum and extract it. Each folder includes its runtime. You can disconnect before opening any documents.

| Input | Download | First check |
| --- | --- | --- |
| Draft.js raw and Tiptap JSON from the same document | [Link checker](gotipe-link-check.zip) · [SHA-256](gotipe-link-check.zip.sha256) | Inside `gotipe-link-check`, run `node check.mjs fixtures/draft-lines.json fixtures/tiptap-lines.json`. Expect `MATCH`. |
| One paragraph in Slate and Tiptap JSON | [Slate links](gotipe-slate-links.zip) · [SHA-256](gotipe-slate-links.zip.sha256) | Inside `gotipe-slate-links`, run `node demo.mjs`, then `node check.mjs slate.json tiptap.json`. |
| One Tiptap JSON file with a link across Shift+Enter | [Line break checker](gotipe-tiptap-breaks.zip) · [SHA-256](gotipe-tiptap-breaks.zip.sha256) | Inside `gotipe-tiptap-breaks`, run `node check-breaks.mjs fixtures/tiptap-lines.json`. Expect `MATCH`. Try `fixtures/tiptap-gap.json` for a gap already in the source. |
| Tiptap JSON | [Import audit](gotipe-tiptap-audit.zip) · [SHA-256](gotipe-tiptap-audit.zip.sha256) | Inside `gotipe-tiptap-audit`, run `node check.mjs`. Look for the heading owner in `unmapped`. |

To check a saved Tiptap file for links across line breaks, run `node check-breaks.mjs ../tiptap.json` inside `gotipe-tiptap-breaks`. Use flat paragraphs with explicit breaks between text nodes. The command keeps text, addresses and paths out of its report.

For a document with headings, run `node check-breaks.mjs ../article.json --list`. This lists top-level paragraphs containing a line break. Use a block number from the list in `node check-breaks.mjs ../article.json --block 2`. Only that paragraph is compared. Try `fixtures/tiptap-article.json` first. The break in block 2 has a link. Block 3 has a gap in its source.

For other checks, use `node check.mjs draft.json tiptap.json` in the link checker, or `node audit.mjs tiptap.json` in the import audit. The audit prints file paths. Keep files and output private.

All four archives bundle GoTipe core 0.1.7, Markdown 0.1.4 and migration 0.1.2 under MIT. This importer preserves marks on line breaks. The checker compares existing exports. It cannot generate a Tiptap export from Draft.js.

[Tiptap break checker source](https://github.com/veniameen/gotipe-draftjs-migration-example/blob/main/check-breaks.mjs) · [Slate source and tests](https://github.com/veniameen/gotipe-draftjs-migration-example/tree/main/slate) · [Draft.js checker source and tests](https://github.com/veniameen/gotipe-draftjs-migration-example/tree/dce5fc9b782d5b57cfd9fd7ca5f23a2e91fe5f1f) · [Audit source](https://github.com/veniameen/gotipe/blob/e11c96e0a29517949aac966b626ab21188b7c869/docs-site/guides/audit-tiptap-json-before-migration.md) · [Runtime](https://github.com/veniameen/gotipe/tree/v0.1.9/packages/migration)

Maintained by GoTipe. AI assisted with the examples and documentation.
