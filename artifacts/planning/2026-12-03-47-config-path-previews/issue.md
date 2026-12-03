## Overview

Follow file references from a JSON, YAML, or TOML hover preview.

## Problem

Config previews show highlighted text. Following a filename in a config value requires locating it manually.

## Proposal

**Preview existing text files referenced by config values.**
On a sustained hover, resolve a path relative to the config file’s folder and open the result in the next hover pane. Preserve original formatting and syntax colours. Keep missing paths, directory names, and ordinary values in the current pane.

## Acceptance Criteria

- [ ] **AC1.** Hovering over a JSON, YAML, or TOML path value opens the referenced text file in a nested pane. Verify with the Electron hover-preview spec.
- [ ] **AC2.** Relative paths follow the containing config file and preserve spaces and filename characters. Keys, missing files, and unsupported targets leave the current pane in place. Verify with the resolver unit spec and Electron hover-preview spec.

## References

- **R1.** [MarkSpec text link previews](https://github.com/m2ux/markspec/issues/41)
