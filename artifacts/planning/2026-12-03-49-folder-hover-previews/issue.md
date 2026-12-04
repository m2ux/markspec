## Overview

Hover over a link to a local directory to inspect its contents in MarkSpec.

## Problem

The hover pane displays text files and web links. Directory links require leaving the document to check what is inside.

## Proposal

**List the immediate folder entries.**
Show up to 200 files and subfolders in the pane, with subfolders first. Show an empty-state message for an empty folder.

**Follow entries through nested previews.**
Hover over a listed text file or subfolder to open its preview. A path value in a config preview can also open the directory it names.

## Acceptance Criteria

- [x] **AC1.** Markdown links to folders show immediate contents, including a clear empty state. Verify with the Electron hover-preview spec.
- [x] **AC2.** Hovering a subfolder or a text file in the list opens its preview, and a config path can open a folder. Verify with the Electron hover-preview spec.
- [x] **AC3.** Folder reads are bounded, and filenames containing literal hashes resolve. Verify with the desktop link-preview unit spec.

## References

- **R1.** [Path values in config previews](https://github.com/m2ux/markspec/issues/47)

- **R2.** [Merged delivery PR #50](https://github.com/m2ux/markspec/pull/50)
- **R3.** [Verification at delivery](https://github.com/m2ux/markspec/blob/engineering/artifacts/planning/2026-12-03-49-folder-hover-previews/verification.md)
- **R4.** [Merged follow-up PR #51](https://github.com/m2ux/markspec/pull/51) — folder previews for relative links with spaces.
