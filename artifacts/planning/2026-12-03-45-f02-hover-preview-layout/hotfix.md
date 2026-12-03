## Overview

Size MarkSpec’s hover pane to its content and keep its surface consistent during horizontal scrolling.

Target: `develop`

## Problem

The pane uses the source document’s page width even when the preview is much shorter or wider. Long lines require scrolling even when there is room between the side panes. Horizontal scrolling can expose a differently coloured area.

## Proposal

**Fit the rendered content within the document area.**
Let short previews contract and wide previews grow up to the visible document width between the file and outline panes.

**Keep one scroll surface.**
Keep horizontal scrolling inside the preview and paint its full content and scrollbar area with the pane background.

## Acceptance Criteria

- [ ] **AC1.** A short preview uses less than the source page width and a wide preview can use the available document width without covering docked side panes. Verify with the Electron hover-preview spec.
- [ ] **AC2.** Content wider than the available area is horizontally scrollable, with a consistent background through the scroll range. Verify with the Electron hover-preview spec.
- [ ] **AC3.** Markdown sections, nested previews, and syntax-highlighted text render in the resized pane. Verify with the Electron hover-preview spec.

## References

- **R1.** [Text link previews](https://github.com/m2ux/markspec/issues/41)
