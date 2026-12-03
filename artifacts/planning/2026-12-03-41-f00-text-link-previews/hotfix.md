## Overview

Extend MarkSpec's hover pane to show linked local text files such as JSON, YAML, and source files.

Target: `develop`

## Problem

MarkSpec checks the file extension before it reads a hover target. A link to a JSON configuration, YAML manifest, or extensionless text file cannot show its contents in place.

## Proposal

**Preview text in the existing pane.**
Read local regular files and display non-Markdown text with its original spacing and line breaks. Render Markdown through the existing reading view, including heading fragments. Binary files and directories do not open a pane. Large plain-text files show the beginning of the file.

**Apply theme syntax colours to configuration files.**
Use MarkSpec’s Prism themes for JSON, YAML, and TOML. Other text previews display as plain text.

## Acceptance Criteria

- [ ] **AC1.** Hovering over a link to a JSON or YAML file in reading and editing mode shows the file's literal text in the hover pane. Verify with the Electron hover-preview spec.
- [ ] **AC2.** Unrecognised and absent extensions can resolve to text, while binary files and directories are rejected. Verify with the link-preview resolver spec.
- [ ] **AC3.** Markdown sections, nested previews, missing-file feedback, and web cards remain available. Verify with the Electron hover-preview spec.
- [ ] **AC4.** JSON, YAML, and TOML previews use the active theme’s syntax colours and preserve literal text. Verify with the Electron hover-preview spec in light and dark themes.

## References

- **R1.** [MarkSpec link hover panes](https://github.com/m2ux/markspec/issues/33) describes the existing interaction.
