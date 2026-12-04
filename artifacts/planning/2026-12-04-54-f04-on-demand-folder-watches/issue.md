## Overview

Limit file-tree watches to folders visible in the selected workspace root so large workspaces can open and switch folders within Linux’s inotify limit.

Target: `develop`

## Problem

MarkSpec recursively watches every workspace root, including unselected roots and collapsed directories. Those watches compete with the rest of the desktop for the same inotify budget.

## Proposal

**Watch the visible tree.**
Watch the selected root and its expanded directories one level at a time. Release watches when an ancestor collapses or another root is selected. Reconcile a directory with disk when its watch starts.

**Keep document and search coverage.**
Keep the existing external-change protection for open documents. Include accessible inactive roots in on-demand search and restore expanded branches when a root is selected again.

## Acceptance Criteria

- [x] **AC1.** Only the selected root and expanded, visible descendants hold directory watches. Verify by counting requests and watching for external additions in Electron.
- [x] **AC2.** Reopening a branch or selecting another root reflects additions and deletions while it was unwatched, with no stale events from retired watches. Verify with project watcher and Electron sidebar tests.
- [x] **AC3.** Open-file external changes, cross-root search, and reveal of nested documents work when other folders are inactive or collapsed. Verify with desktop watcher, session, and sidebar tests.
