# Which “spec” points to v2?

**00–04 s** · The Slate sample reads “🚀 Compare spec with spec.” Both words are links.
The first opens `https://example.org/v1` and the second opens `https://example.org/v2`.

**04–08 s** · We copy the first address onto the second link in a Tiptap sample.
The paragraph still reads exactly the same.

**08–13 s** · The GoTipe example reports `CHANGED [21, 25)`. Counting from zero,
the second “spec” occupies UTF-16 offsets 21 through 24. The rocket takes two units.

**13–17 s** · Restoring the second address gives `MATCH`.

**17–22 s** · Applying bold to “ec” splits the word into two text runs. Both
retain the same destination. The example joins those adjacent link ranges
and still reports `MATCH`.

**22–27 s** · From a source checkout, install the pinned packages at the repository root with
`npm ci --ignore-scripts --no-fund --no-audit`. Enter the `slate` folder. Run `node demo.mjs` for the
samples. In Node 24, use `node check.mjs slate.json tiptap.json` for two
local exports. Supply one paragraph in each with identical visible text
and at least one source link.

The example compares link ranges and literal destinations after both imports.
It does not convert Slate into Tiptap, visit the links or verify all formatting.
Keep the original files private.

AI-assisted illustration of local checks on synthetic examples. The changed
destination was introduced deliberately in a copy of the Tiptap sample.
