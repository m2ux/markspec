# Folder View Drag (F09)

> Hotfix · Created 2026-12-05

## Executive Summary

Dropping an open tab onto another folder’s rail icon moves it into that folder view’s last active pane and shows it there. The tab keeps its unsaved edits and original file path.

Dragging a pane grip transfers the whole tab bar and grows the receiving layout as needed. A full four-pane view hides its last pane and restores the most recently hidden pane when another pane leaves.

Within a view, use the grip to move a pane into an empty slot or swap it with an occupied pane.

Reducing the layout keeps the focused pane visible and remembers the slots and tabs of the hidden panes. Expanding the layout restores them to their saved slots.

## Artifacts

| Artifact | What it holds |
| --- | --- |
| [Issue body](issue.md) | Scope and acceptance criteria |
| [Implementation plan](implementation.md) | Drag routing, tab placement, and verification |
| [Verification](verification.md) | Results for the pull request revision |
| [Agent review](agent-review.json) | Reviewed revision and resolved findings |

## Links

| Resource | Link |
| --- | --- |
| Hotfix issue | [MarkSpec #64](https://github.com/m2ux/markspec/issues/64) |
| Hotfix pull request | [MarkSpec #66](https://github.com/m2ux/markspec/pull/66) |
| Project board | [Markdown Management](https://github.com/users/m2ux/projects/20) |
