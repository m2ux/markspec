## Overview

Save a named workspace from the active MarkSpec window and reopen it from the File menu. Restore the window layout, folders, file-backed tabs, and editor and appearance settings.

Target: `develop`

## Problem

MarkSpec remembers the last context for a set of folders. Users who alternate between different setups for the same folders have to reconstruct the layout, choose their tabs, and reset their editing preferences. [Recent workspace capture](https://github.com/m2ux/markspec/blob/e1b01154bec200ed07975d6c70c7a864999e25da/packages/desktop/src/shared/applicationState/workspaceRecents.ts#L75-L88)

## Proposal

- **Save and open named workspaces from the File menu.**
  Save Workspace captures the active window under a name. Saving under an existing name asks before replacing it. Open Workspace lists locally saved names across restarts.
- **Restore the active window setup in a new window.**
  Restore folder order and selection, tab order per folder and pane, the active tab, pane arrangement and focus, document modes, and sidebar, outline and tab bar settings.
- **Apply the saved editor and appearance settings.**
  Use the existing app-wide preference service for theme, zoom, fonts, layout preferences and editing behavior. Startup, preview permissions, integrations and other app settings keep their current values.
- **Keep named saves independent of live sessions.**
  Reopen the on-disk versions of file-backed tabs. Drafts and edited buffers remain in the source window and its recovery state. Report unavailable folders and files once and open the rest.

## Acceptance Criteria

- [ ] **AC1.** Two named workspaces saved from the same folders remain independently selectable after MarkSpec restarts. Verify with an Electron workspace spec.
- [ ] **AC2.** Replacing an existing named workspace requires confirmation, and canceling preserves the saved snapshot. Verify with an Electron workspace spec.
- [ ] **AC3.** Opening a named workspace restores its pane arrangement, focused pane, sidebar and outline visibility, sides and widths, and tab-bar visibility in a new window. Verify with an Electron workspace spec.
- [ ] **AC4.** Opening a named workspace restores the saved folder order and selection, file-backed tabs in their saved order and panes, active tab and document modes. Verify with an Electron workspace spec covering multiple folders and Split View.
- [ ] **AC5.** Opening a named workspace applies the saved editor and appearance settings through Preferences. Verify with an Electron workspace spec that changes theme, zoom and editor settings between save and load and checks that other preference keys retain their values.
- [ ] **AC6.** Loading a workspace while its source window contains dirty and untitled tabs preserves those live buffers and their recovery records. Verify with an Electron workspace spec.
- [ ] **AC7.** Loading a workspace with unavailable paths restores the available folders and tabs, with one message naming the unavailable items. Verify with an Electron workspace spec.
- [ ] **AC8.** Opening a workspace explicitly restores its saved layout and tabs with startup restoration of layout and editors disabled. Verify with an Electron workspace spec.
- [ ] **AC9.** A workspace can restore its layout and preferences when it has no folders or file-backed tabs. Verify with an Electron workspace spec.
- [ ] **AC10.** If persisting a named workspace fails, the saved list and any prior snapshot remain intact and the user sees the failure. Verify with a workspace storage unit test.

## References

- **R1.** [Window snapshot](https://github.com/m2ux/markspec/blob/e1b01154bec200ed07975d6c70c7a864999e25da/packages/desktop/src/shared/types/applicationState.ts#L127-L140) defines the persisted window and document layout.
- **R2.** [Workspace preparation](https://github.com/m2ux/markspec/blob/e1b01154bec200ed07975d6c70c7a864999e25da/packages/desktop/src/main/applicationState/sessionHost.ts#L367-L393) shows how folder contexts reopen their files.
- **R3.** [Preference update service](https://github.com/m2ux/markspec/blob/e1b01154bec200ed07975d6c70c7a864999e25da/packages/desktop/src/main/preferences/index.ts#L29-L39) persists validated preferences and broadcasts changes.
- **R4.** [Planning record](https://github.com/m2ux/markspec/tree/engineering/artifacts/planning/2026-12-05-63-f08-named-workspaces) records the agreed scope and implementation steps.
