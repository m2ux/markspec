# Folder Compare — December 2026

> Initiative plan · Created 2026-12-02

## Executive Summary

This record plans the first initiative on the Markdown Management board: comparing two Markdown folders inside MarkSpec. Differences are located by folder, file and heading section, the view narrows to whatever is selected, unchanged content can be masked, and each changed section is shown rendered with the first folder's version beside the second's.

It matters because the only way to compare two versions of a Markdown folder today is a line diff of raw syntax outside the app, where one reworded sentence is a whole replaced line and nothing separates what changed from what did not. The plan splits the work into a section-diff epic in the editor package, a change-tree epic in the renderer, and a compare-view epic that draws the result.

## Artifacts

| Artifact | What it holds |
| --- | --- |
| [goal.md](goal.md) | The confirmed goal clauses, what is excluded, the lane map and each decision |
| [goal-trace.md](goal-trace.md) | The trace from clause to criteria to epics, and the review findings with their resolutions |
| [joins.md](joins.md) | Why rows sharing a file stay separate pull requests, the longest chains and the proposed epic priority |
| [mockup.svg](mockup.svg) | The compare view drawn over the documentation folder |
| [initiative.md](initiative.md) | Draft body of the initiative issue |
| [e00.md](e00.md) | Draft body of the Section Diff epic |
| [e01.md](e01.md) | Draft body of the Change Tree epic |
| [e02.md](e02.md) | Draft body of the Compare View epic |
| [e00/w01.md](e00/w01.md) | Work item: section tree with content hashes |
| [e00/w02.md](e00/w02.md) | Work item: section statuses between two documents |
| [e00/w03.md](e00/w03.md) | Work item: block pairing and changed word ranges |
| [e01/w01.md](e01/w01.md) | Work item: two folders scanned into one change tree |
| [e01/w02.md](e01/w02.md) | Work item: compare store with scope and mask |
| [e02/w01.md](e02/w01.md) | Work item: Compare Folders command opens the compare view |
| [e02/w02.md](e02/w02.md) | Work item: scope tree in the sidebar |
| [e02/w03.md](e02/w03.md) | Work item: changed sections rendered side by side |
| [e02/w04.md](e02/w04.md) | Work item: mask switch for the tree and the pane |
| [e02/w05.md](e02/w05.md) | Work item: word and block marks in the pane |
| [e02/w06.md](e02/w06.md) | Work item: user guide section for folder compare |

## Links

| Resource | Link |
| --- | --- |
| Board | [Markdown Management](https://github.com/users/m2ux/projects/20) |
| Initiative | [I00 Folder Compare](https://github.com/m2ux/markspec/issues/37) |
| Epic | [I00:E00 Section Diff](https://github.com/m2ux/markspec/issues/38) |
| Epic | [I00:E01 Change Tree](https://github.com/m2ux/markspec/issues/39) |
| Epic | [I00:E02 Compare View](https://github.com/m2ux/markspec/issues/40) |
