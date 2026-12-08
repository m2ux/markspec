# Heading Fragment Review Rounds

## Pass 1

Reviewed the hotfix diff from the shipped v0.8.1 commit through the live heading index, HTML export, hover preview, fragment navigation, outline, and copied links. [Initial diff](https://github.com/m2ux/markspec/compare/f297794457e4bce7b4b9fa8b0a7bbb2c0df15938...4a70ae150959a2922f1880d2ee779f943c1648d8)

| Finding | Fix |
| --- | --- |
| A quoted or raw HTML heading with the same title as a Markdown heading changes the suffix sequence in export. The live index can then direct a numbered link to a different section. | The live index allocates IDs in rendered document order and returns the top-level headings for the outline. |
| An explicit HTML anchor such as `template-2` can be assigned again as a generated heading ID. A hover preview or click then selects the generated heading. | The allocator reserves explicit IDs before assigning generated IDs in the live editor and exporter. |
| The allocation loop starts at suffix 1 for every repeated heading. Large runs of identical titles repeatedly scan the same IDs. | The allocator retains the next available suffix to try for each title. |

[Fix diff](https://github.com/m2ux/markspec/compare/4a70ae150959a2922f1880d2ee779f943c1648d8...866c34784836da3f378ea9ff341634b43faf1160)

## Pass 2

Rechecked the fix commit against the three findings. Verified that top-level headings retain the order used by the outline and its DOM lookup. The mixed-heading regression checks exported and live IDs in a document with a quoted heading, an HTML heading, and an explicit anchor. Both hover regression cases select the third top-level section. No further in-scope defects surfaced. [Live and export regression](https://github.com/m2ux/markspec/blob/866c34784836da3f378ea9ff341634b43faf1160/packages/muya/src/__tests__/getTOC.spec.ts#L240) · [Hover regression](https://github.com/m2ux/markspec/blob/866c34784836da3f378ea9ff341634b43faf1160/packages/desktop/test/e2e/link-hover-preview.spec.ts#L739)

| Check | Result |
| --- | --- |
| Muya unit tests | 4,998 passed and 76 skipped |
| Markdown conformance | 1,347 passed |
| Desktop anchor and preview unit tests | 53 passed |
| Electron hover and copy-anchor tests | 17 passed |
| Original Prosiform bundle | Hovering `decisions.json` opened the Decision Record section |
| Allocator comparison | 10,006 IDs matched a reference allocator with the same reserved IDs. One run took 6 ms with cached suffixes and 2,962 ms with repeated scans. |
| Static checks | Muya typecheck, changed-file lint, whitespace check, and desktop build passed |

The earlier macOS ARM64 job ended before assigning a runner. The revised head has its own hosted checks. [Earlier job](https://github.com/m2ux/markspec/actions/runs/48076128424/job/147511508891) · [Pull request checks](https://github.com/m2ux/markspec/pull/93/checks)
