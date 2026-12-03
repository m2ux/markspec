## Overview

Open MarkSpec’s link preview at the usual tooltip delay and show one surface per previewed link.

Target: `develop`

## Problem

The link preview waits a full second. An authored tooltip or a generated link-target tooltip can also appear over the preview.

## Proposal

**Open the preview after 500 ms.**
Use Chromium’s default tooltip delay for the hover pane and web card.

**Show the destination in the preview.**
Suppress the native tooltip while the host previews the link. Keep authored titles available for pane headers and restore the native tooltip when a target cannot be previewed.

## Acceptance Criteria

- [ ] **AC1.** A stationary pointer opens a preview after 500 ms, and passing over a link leaves the pane closed. Verify with the link-preview unit spec.
- [ ] **AC2.** A previewed Markdown, text, web, or Mermaid link has no native tooltip while hovered. Verify with Electron’s hover-preview spec.
- [ ] **AC3.** A link with an unsupported target can still show its native tooltip. Verify with Electron’s hover-preview and reading-mode specs.

## References

- **R1.** [Text link previews](https://github.com/m2ux/markspec/issues/41)
- **R2.** [Chromium tooltip controller](https://chromium.googlesource.com/chromium/src/+/refs/heads/main/ui/views/corewm/tooltip_controller.cc)
