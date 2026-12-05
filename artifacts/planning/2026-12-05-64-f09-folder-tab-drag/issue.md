## Overview

Drag a tab or an entire editor pane onto a folder rail icon to move it between folder views. A tab joins the destination’s last active pane. A dragged pane brings its full tab bar into the destination layout. Within a split view, the pane grip also rearranges panes.

Target: `develop`

## Problem

Tab dragging works within the current folder view. The folder rail switches views, and a file-backed tab follows its file’s containing folder. There is no way to put that open tab in another folder’s view. [Tab drag handling](https://github.com/m2ux/markspec/blob/e1b01154bec200ed07975d6c70c7a864999e25da/packages/desktop/src/renderer/src/components/useTabReorder.ts#L96-L134)

## Proposal

- **Accept tab drops on other ready folder icons.**
  Highlight the eligible icon during the drag. On drop, switch to its folder view and select the tab in that view’s last active pane. Use the sole pane in a single-pane layout and the first pane if a split view has no valid remembered focus.
- **Move the open tab and its live editor state.**
  Move the same document into the destination pane’s tab bar, preserving its unsaved edits and original file path. The file tree still reflects the file’s on-disk location. When the source pane’s selected tab moves, show its next tab or leave the pane empty.
- **Remember the placement.**
  Save the tab’s view assignment and destination pane with the window session. A drop on the current folder, an unavailable folder, or outside all drop targets leaves tab placement as it was.
- **Move a whole pane by its grip.**
  Transfer every tab in that pane and keep its selected tab. A single-pane destination grows to two panes. A two-pane destination grows to four panes. A four-pane destination uses an empty slot when one exists.
- **Restore displaced panes.**
  In a full four-pane destination, insert the incoming pane at index zero, shift the current panes one slot, and save the last pane with its tabs. When a pane leaves that view, restore its most recently hidden pane. Save hidden panes with the window session.
- **Rearrange panes within a view.**
  Dropping a pane into an empty slot moves it there. Dropping it onto an occupied slot swaps both panes. Each pane carries its tabs and selected document, and focus follows the currently editable document.
- **Restore pane slots when expanding a view.**
  A smaller layout keeps the editable pane visible and holds the other panes in their original slots. A larger layout restores those slots and tab groups. The window checkpoint retains the slot assignments while the view is reduced.

## Acceptance Criteria

- [x] **AC1.** Dropping a tab on another ready folder icon switches to that folder and selects the tab in its last active pane, even when a different pane is empty. Verify with an Electron pointer drag between two folder views in a split layout.
- [x] **AC2.** A drop into a single-pane view uses its sole pane, and a drop into a split view without valid remembered focus uses its first pane. Verify with focused pane-store tests.
- [x] **AC3.** A moved tab appears only in the destination view and retains its live buffer and file path. Verify with Electron drags of an edited file-backed tab and an untitled draft, then save the file-backed tab and check its original path.
- [x] **AC4.** Returning to the source view shows the next tab in the pane the moved tab vacated, or an empty pane when it had no other tab. Verify with focused pane-store tests.
- [x] **AC5.** Restoring the window with session restoration enabled opens the moved file-backed tab in its destination view and pane. Verify with an Electron restart test.
- [x] **AC6.** Dropping on the current folder, on an unavailable folder, or outside all drop targets leaves the tab in its original position. Verify with Electron pointer drags and rerun same-bar reorder and pane-to-pane drag coverage.
- [x] **AC7.** Dragging a pane by its grip to another folder carries its tabs and selects the same document in the receiving view. Verify with an Electron drag of a pane containing two tabs.
- [x] **AC8.** A pane drop grows a single-pane destination to two panes and grows a two-pane destination to four. Verify with Electron drags into both layouts.
- [x] **AC9.** Dropping a pane onto a full four-pane view places it first and saves the last pane with all its tabs. Verify with a four-pane Electron drag.
- [x] **AC10.** Dragging a visible pane out of a view with saved panes restores the most recently displaced pane and its selected tab, including after app restart. Verify with pane-store stack tests and an Electron restart.
- [x] **AC11.** Dragging a pane within its view moves it into a blank slot or swaps it with an occupied pane while preserving each tab bar, its selection, and the editable document. Verify with pane-store tests and Electron pointer drags.
- [x] **AC12.** After moving panes and reducing the view to one or two slots, expanding recovers the hidden panes, tab groups, and selections in their original slots. Verify with a pane-store layout cycle and an Electron restart while the view is reduced.

## References

- **R1.** The tab set derives membership from a document’s path or a stored folder assignment. [Folder membership](https://github.com/m2ux/markspec/blob/e1b01154bec200ed07975d6c70c7a864999e25da/packages/desktop/src/renderer/src/store/project.ts#L181-L233)
- **R2.** Switching folders saves and restores pane documents and focus. [Folder pane state](https://github.com/m2ux/markspec/blob/e1b01154bec200ed07975d6c70c7a864999e25da/packages/desktop/src/renderer/src/store/panes.ts#L153-L230)
- **R3.** The implementation plan describes drag routing, pane updates, and session restoration. [Planning record](https://github.com/m2ux/markspec/tree/engineering/artifacts/planning/2026-12-05-64-f09-folder-tab-drag)
