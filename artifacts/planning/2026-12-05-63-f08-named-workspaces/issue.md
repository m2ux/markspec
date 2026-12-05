## Overview

Save the active MarkSpec window as a `.workspace` file and reopen it from the Workspace menu. Restore the window layout, folders, file-backed tabs, and built-in editor and appearance settings.

Target: `develop`

## Problem

MarkSpec's recent-folder context is tied to its local profile. Users who alternate between setups for the same folders or move a project have to reconstruct the layout, choose tabs, and reset editing preferences. [Recent workspace capture](https://github.com/m2ux/markspec/blob/e1b01154bec200ed07975d6c70c7a864999e25da/packages/desktop/src/shared/applicationState/workspaceRecents.ts#L75-L88)

## Proposal

- **Use a file for each workspace.**
  The Workspace menu contains Open Workspace, Save Workspace, and Save Workspace As. The window's associated `.workspace` file is the default save destination.
- **Move workspace files with their project folders.**
  Use versioned JSON and relative references for paths beneath the file's directory. References to locations elsewhere use absolute paths.
- **Restore the active window setup in a new window.**
  Restore folder order and selection, tab order per folder and pane, the active tab, pane arrangement and focus, document modes, and sidebar, outline and tab bar settings.
- **Apply the saved editor and appearance settings.**
  Use the existing app-wide preference service for theme, zoom, fonts, layout preferences and editing behavior. Keep custom CSS, startup settings, preview permissions and integrations in the app profile.
- **Keep workspace files independent of live sessions.**
  Reopen the on-disk versions of file-backed tabs. Drafts and edited buffers remain in the source window and its recovery state. Report unavailable folders and files once and open the rest.

## Acceptance Criteria

- [ ] **AC1.** Two `.workspace` files saved from the same folders can be reopened independently in a fresh MarkSpec profile. Verify with an Electron workspace-file spec.
- [ ] **AC2.** Save Workspace As creates a separately selectable file and preserves the original snapshot. Verify with an Electron workspace-file spec.
- [ ] **AC3.** Opening a workspace file restores its pane arrangement, focused pane, sidebar and outline visibility, sides and widths, and tab-bar visibility in a new window. Verify with an Electron workspace-file spec.
- [ ] **AC4.** Opening a workspace file restores the saved folder order and selection, file-backed tabs in their saved order and panes, active tab and document modes. Verify with an Electron workspace-file spec covering multiple folders and Split View.
- [ ] **AC5.** Opening a workspace file applies the saved built-in editor and appearance settings through Preferences. Verify with an Electron workspace-file spec that changes theme, zoom and editor settings between save and load and checks that app-level preferences retain their values.
- [ ] **AC6.** Loading a workspace while its source window contains dirty and untitled tabs preserves those live buffers and their recovery records. Verify with an Electron workspace spec.
- [ ] **AC7.** Loading a workspace with unavailable paths restores the available folders and tabs, with one message naming the unavailable items. Verify with an Electron workspace spec.
- [ ] **AC8.** Opening a workspace explicitly restores its saved layout and tabs with startup restoration of layout and editors disabled. Verify with an Electron workspace spec.
- [ ] **AC9.** A workspace can restore its layout and preferences when it has no folders or file-backed tabs. Verify with an Electron workspace spec.
- [ ] **AC10.** Opening an invalid or unsupported workspace file reports a failure and preserves the current windows and preferences. Verify with the workspace-file unit and Electron specs.
- [ ] **AC11.** Moving a workspace file along with the project folders beside it preserves the references to those folders and tabs. Verify with an Electron workspace-file spec.
- [ ] **AC12.** Save Workspace continues to update the associated file after a restart. Verify with an Electron workspace-file spec.
- [ ] **AC13.** The top-level Workspace menu contains Open Workspace, Save Workspace, and Save Workspace As. Verify with an Electron workspace-file spec.

## References

- **R1.** [Window snapshot](https://github.com/m2ux/markspec/blob/e1b01154bec200ed07975d6c70c7a864999e25da/packages/desktop/src/shared/types/applicationState.ts#L127-L140) defines the persisted window and document layout.
- **R2.** [Workspace preparation](https://github.com/m2ux/markspec/blob/e1b01154bec200ed07975d6c70c7a864999e25da/packages/desktop/src/main/applicationState/sessionHost.ts#L367-L393) shows how folder contexts reopen their files.
- **R3.** [Preference update service](https://github.com/m2ux/markspec/blob/e1b01154bec200ed07975d6c70c7a864999e25da/packages/desktop/src/main/preferences/index.ts#L29-L39) persists validated preferences and broadcasts changes.
- **R4.** [Planning record](https://github.com/m2ux/markspec/tree/engineering/artifacts/planning/2026-12-05-63-f08-named-workspaces) records the agreed scope and implementation steps.
