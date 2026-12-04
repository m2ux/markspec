## Overview

Keep Markdown previews and split panes in context while readers follow links, scroll a document, or rearrange the window.

Target: `develop`

## Problem

- Clicking a rendered Mermaid chart in Reading Mode opens the viewer, and oversized linked charts can appear too small in hover previews.
- Hover previews can open as the reader clicks a link. Scrolling the document dismisses an open preview.
- Rotate Panes resets scroll positions in moved previews.
- URLs in JSON, YAML, and TOML previews lack the same hover behavior as Markdown links.

## Proposal

**Keep Mermaid charts in context.**
Plain chart clicks stay inline. Large chart previews use the available editor width and allow vertical scrolling.

**Keep link previews attached to their source.**
Wait one second before opening. Cancel pending previews when the pointer presses a link. Move open previews with their links when the document scrolls.

**Carry scroll position through rotation.**
Each file keeps its scroll position in its destination pane.

**Preview config URLs through the web preview.**
Values in JSON, YAML, and TOML use the same web preview, whitelist, and link card as Markdown URLs.

## Acceptance Criteria

- [ ] **AC1.** In Reading Mode, ordinary Mermaid chart clicks keep the chart inline and linked nodes still follow their targets. Verify with the Electron reading-mode and hover-preview specs and the Muya diagram-preview spec.
- [ ] **AC2.** Hover previews use a one-second delay, and pressing a link cancels its pending preview while allowing the link to open on release. Verify with the renderer preview unit tests and Electron hover-preview spec.
- [ ] **AC3.** An oversized Mermaid chart uses the available hover-preview width, and tall charts can be scrolled vertically. Verify with the Electron hover-preview spec.
- [ ] **AC4.** Scrolling the document moves an open preview with its link and preserves the preview's internal scroll position. Verify with the Electron hover-preview spec.
- [ ] **AC5.** Rotate Panes preserves each file's scroll position in both two-pane and four-pane layouts. Verify with the Electron document-panes spec.
- [ ] **AC6.** Hovering over an HTTP or HTTPS value in a JSON, YAML, or TOML preview uses the Markdown web-preview whitelist and link card. Verify with the Electron hover-preview spec.

## References

- **R1.** [Hotfix verification](https://github.com/m2ux/markspec/blob/engineering/artifacts/planning/2026-12-04-58-f06-preview-and-pane-interactions/verification.md)
