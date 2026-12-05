# Workspace Files (F08)

> Hotfix · Created 2026-12-05

## Executive Summary

MarkSpec users can save different setups for the same folders as `.workspace` files and reopen them from the Workspace menu. A workspace restores the window's layout, folders, file-backed tabs, and built-in editor and appearance settings.

Each `.workspace` file contains one versioned JSON snapshot. **Workspace → Save** updates the current file. Opening a workspace creates a new window so the source window keeps its drafts.

## Artifacts

| Artifact | What it holds |
| --- | --- |
| [Issue body](issue.md) | Scope and acceptance criteria |
| [Implementation plan](implementation.md) | Capture, restore and verification steps |
| [Verification](verification.md) | Results for the PR revision |

## Links

| Resource | Link |
| --- | --- |
| Hotfix issue | [MarkSpec #63](https://github.com/m2ux/markspec/issues/63) |
| Hotfix pull request | [MarkSpec #65](https://github.com/m2ux/markspec/pull/65) |
| Project board | [Markdown Management](https://github.com/users/m2ux/projects/20) |
