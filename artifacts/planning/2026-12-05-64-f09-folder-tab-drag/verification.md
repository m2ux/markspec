# Verification

The final checks ran on `3f51ce2109eb509a8e258ecac9022e218d9a6578` against `e1b01154bec200ed07975d6c70c7a864999e25da`. Electron ran the production build on a private Linux Xvfb display.

## Electron interaction and recovery

All 18 scenarios in the folder rail, document panes, tab reorder, and Split View suites passed on the final head. The broader run passed 47 scenarios, including single-window and multi-window recovery, at `de662a20e`. The final commit checks the assignment’s presence before reading its explicit flag. The branch that reads the flag already requires a validated assignment key.

| Criterion | Observation |
| --- | --- |
| AC1 | A real pointer drop moves the dirty file-backed tab into the destination’s second pane while its first pane is empty. |
| AC2 | A real pointer drop moves a draft from the single tab bar into the destination’s sole pane. |
| AC3 | The file-backed tab keeps unsaved text and saves to its original path. The draft keeps its unsaved text. The source file remains visible in its original tree. |
| AC5 | A full Electron restart restores the moved tab in the destination folder and pane. Switching to its source folder shows the file in the tree. The tab belongs to the receiving view. |
| AC6 | Drops on the current folder, an unavailable folder, and the Add Folder control preserve tab placement. Tab-bar reorder and cross-pane dragging pass. |

## Desktop unit tests

The complete desktop suite passed 1,838 tests with two skipped. The pane tests cover first-pane selection for missing or invalid focus, the source pane’s successor or empty state, and transfers during Source and Preview. The folder tab set tests cover explicit assignments, session restore, and path-based placement after a root is removed.

## Build and static checks

The unpacked production build, typecheck, and Git whitespace checks passed. ESLint reported zero errors and 155 existing warnings.
