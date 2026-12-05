# Verification

The checks ran on `0ff6cc1fadb8b3b2aaf7a9b33cfe911e55d645e9` against `e1b01154bec200ed07975d6c70c7a864999e25da`. Electron ran the production build on a private Linux Xvfb display.

## Electron interaction and recovery

On the final head, all 20 Electron scenarios in the folder rail, document panes, tab reorder, and Split View suites passed, including restarts for moved tabs and panes. The broader 48-scenario run at `cf05d00eb` also covered single- and multi-window recovery.

| Criterion | Observation |
| --- | --- |
| AC1 | A pointer drop moves the edited tab into the destination’s second pane while its first pane is empty. |
| AC2 | A pointer drop moves an untitled draft into the destination’s single pane. |
| AC3 | The file-backed tab keeps unsaved text and saves to its original path. The draft keeps its unsaved text. |
| AC5 | A full restart restores the moved tab in its destination folder and pane. |
| AC6 | Drops on the current folder, an unavailable folder, and the Add Folder control preserve tab placement. Same-bar reorder and cross-pane dragging pass. |
| AC7 | A pane grip carries both tabs and selects the same document at the destination. |
| AC8 | Two successive pane drops expand a single pane to two and then four, leaving the fourth slot empty. |
| AC9 | A drop onto a full four-pane view places the incoming pane first and saves the former fourth pane’s two tabs. |
| AC10 | After Electron restarts, dragging a visible pane out restores the displaced pane with both tabs and its previous selection. |
| AC11 | A pane grip swaps occupied slots and moves into a blank slot in a window with no folder open. Both tab bars keep their selections and the editable document stays focused. |

## Desktop unit tests

The complete desktop suite passed 1,841 tests with two skipped. The pane-store tests cover fallback focus, the source pane’s successor or empty state (AC4), whole-pane transfer, layout growth, restoring multiple displaced panes in reverse order, and preserving pane view keys and editing focus when rearranging slots.

## Build and static checks

The unpacked production build, locale validation, typecheck, and Git whitespace checks passed. ESLint reported zero errors and 155 existing warnings.
