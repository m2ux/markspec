## Overview

Rearrange document panes from the MarkSpec title bar.

Target: `develop`

## Problem

Moving tabs individually makes it cumbersome to rearrange a split window, particularly when panes contain multiple tabs.

## Proposal

**Rotate panes from the title bar.**
In halves, swap the two panes. In quarters, move every pane one index forward and wrap the fourth pane to the first. Keep each pane's tabs together and keep focus on the same document.

## Acceptance Criteria

- [x] **AC1.** Rotate Panes appears in the title bar when the window has two or four document panes. Each click swaps the halves or advances the quarters by one index. Four clicks restore the original quarter order. Verify with the Electron document-panes spec.
- [x] **AC2.** Tab groups, empty positions and focus follow the active folder's pane rotation. Other folders retain their pane assignments. Verify with the Electron and unit document-panes specs.

## References

- **R1.** [Hotfix verification](https://github.com/m2ux/markspec/blob/engineering/artifacts/planning/2026-12-04-56-f05-pane-rotation/verification.md)
