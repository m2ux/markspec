## Overview

MarkSpec compares two Markdown folders in one view. Every difference is located by folder, file and heading section, the view narrows to whatever is selected, unchanged content can be masked, and each changed section is shown as rendered Markdown with the first folder's version beside the second's. The goal the reviews test against: a reader finds what changed between two folders, and where, without reading a line diff of raw Markdown.

## Problem

Comparing two versions of a Markdown folder means reading a line diff of raw syntax outside the app.

- **MarkSpec shows one folder's files at a time.**
  The [project store](https://github.com/m2ux/markspec/blob/e6b166ce5378a47da43beb2558c3e7c4d0a90438/packages/desktop/src/renderer/src/store/project.ts#L114-L119) resolves a single root's tree for the sidebar, and nothing pairs the files of two roots.
- **A prose edit appears as a whole replaced line.**
  [One reworded sentence](https://github.com/m2ux/markspec/commit/445956b571b2743344294ed64ae53797e6beba64) in the Markdown syntax guide is recorded as a 427-character line removed and a 445-character line added.
- **Sections exist only as view state.**
  [Folding](https://github.com/m2ux/markspec/blob/e6b166ce5378a47da43beb2558c3e7c4d0a90438/packages/muya/src/block/commonMark/atxHeading/foldSection.ts#L41-L61) and the [link reading pane](https://github.com/m2ux/markspec/blob/e6b166ce5378a47da43beb2558c3e7c4d0a90438/packages/desktop/src/renderer/src/components/linkPreview/linkPreviewPane.vue#L98-L125) each work out where a heading's section ends, and neither yields a section that can be compared.
- **Nothing separates what changed from what did not.**
  The documentation folder holds 36 Markdown files and 358 heading sections, so one edited paragraph leaves 357 sections a reader must pass over.

## Proposal

- **A section model.**
  Each document is read as a tree of heading sections, and each section is hashed from its parsed content, so differences in markup alone vanish.
- **One change tree.**
  Two folders are paired file by file and section by section into one tree, each node carrying a status and the count of changed sections beneath it.
- **Scope and mask.**
  Selecting a node narrows the view to it, and one switch replaces each run of unchanged siblings with a count that expands on request.
- **A rendered compare view.**
  The sidebar holds the change tree, and the document area shows each changed section rendered, the first folder beside the second, with changed words and blocks marked.
- **A documented feature.**
  The user guide gains a section on comparing folders.

## Work Breakdown

| Epic | Description | Coverage | Depends on | Done |
| --- | --- | --- | --- | --- |
| [E00](https://github.com/m2ux/markspec/issues/38) | Section Diff | AC2, AC9, AC10 | | |
| [E01](https://github.com/m2ux/markspec/issues/39) | Change Tree | AC1, AC2, AC3, AC4, AC5, AC6, AC7 | | |
| [E02](https://github.com/m2ux/markspec/issues/40) | Compare View | AC1, AC2, AC3, AC4, AC5, AC6, AC7, AC8, AC9, AC10, AC11 | [E01](https://github.com/m2ux/markspec/issues/39) | |

## Acceptance Criteria

- [ ] **AC1.** Choosing a pair of folders opens one compare view that, with nothing masked, lists each Markdown file found in either folder exactly once, as the folder-compare end-to-end specs show.
- [ ] **AC2.** Each difference between the compared folders is listed under its folder, file and heading section with a status of modified, added, removed or moved, as the folder-compare end-to-end specs show.
- [ ] **AC3.** Each folder and file in the compare view shows the number of changed sections it contains, as the folder-compare end-to-end specs show.
- [ ] **AC4.** Selecting a folder, file or section leaves only the changes inside the selection in the compare view, as the folder-compare end-to-end specs show.
- [ ] **AC5.** With unchanged content masked, the compare view shows no unchanged folder, file or section, as the folder-compare end-to-end specs show.
- [ ] **AC6.** Each masked run of unchanged siblings is replaced by one row stating how many items it hides, as the folder-compare end-to-end specs show.
- [ ] **AC7.** Choosing a masked run's row shows the items it hides, as the folder-compare end-to-end specs show.
- [ ] **AC8.** Each changed section in the selection is shown as rendered Markdown with the first folder's version beside the second's, as the folder-compare end-to-end specs show.
- [ ] **AC9.** Inside a modified section, the changed words are marked on both sides, as the folder-compare end-to-end specs show.
- [ ] **AC10.** Files that differ only in paragraph line wrapping or table cell padding compare as unchanged, as the folder-compare end-to-end specs show.
- [ ] **AC11.** The end-user documentation describes comparing folders, as the user guide shows.

## Non-Goals

- It sets no time bound on comparing large folders.
- It does not apply, merge or revert a change from the compare view.
- It does not compare a folder with a git revision.
- It does not compare files other than Markdown.
- It does not edit a document inside the compare view.

## References

- **R1.** [Planning record](https://github.com/m2ux/markspec/tree/engineering/artifacts/planning/2026-12-02-37-i00-folder-compare) — the confirmed goal, the goal trace, the review, the mock-up and each task's work item.
- **R2.** **Source.** [Goal](https://github.com/m2ux/markspec/blob/engineering/artifacts/planning/2026-12-02-37-i00-folder-compare/goal.md) — the six goal clauses the user confirmed, which the criteria answer to.
- **R3.** [Mock-up](https://github.com/m2ux/markspec/blob/engineering/artifacts/planning/2026-12-02-37-i00-folder-compare/mockup.svg) — the compare view drawn over the documentation folder.
