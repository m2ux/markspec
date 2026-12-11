# Section tree with content hashes — December 2026

> Task plan · Created 2026-12-11

## Executive Summary

Give Muya a headless section tree for one Markdown document: each heading section with its heading path, a hash of its own content and a hash of its whole subtree, built from parsed block state and exported from the package entry point.

Every folder-compare comparison is built on this tree. Section statuses, block pairing and the change tree all read its sections and hashes, and hashing parsed content keeps markup-only differences such as line wrapping, table padding and list markers from showing up as changes.

## Artifacts

| Artifact | What it holds |
| --- | --- |
| [W01 work item](w01.md) | The section tree's declared files, scope, design and required tests |

## Links

| Resource | Link |
| --- | --- |
| Epic | [I00:E00 Section Diff #38](https://github.com/m2ux/markspec/issues/38) |
| Initiative | [I00 Folder Compare #37](https://github.com/m2ux/markspec/issues/37) |
| Planned work item | [E00 W01](https://github.com/m2ux/markspec/blob/engineering/artifacts/planning/2026-12-02-37-i00-folder-compare/e00/w01.md) |
| Project board | [Markdown Management](https://github.com/users/m2ux/projects/20) |
