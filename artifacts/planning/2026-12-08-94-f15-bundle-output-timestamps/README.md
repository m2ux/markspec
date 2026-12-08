# Bundle Output command timestamps — December 2026

> Hotfix plan · Created 2026-12-08

## Executive Summary

Show the local time before each `pf` command in Bundle Output as `15:33:29.310 › pf …`. Users can match a command or retry to a reported time even after its row collapses.

The plan targets the stable `release/v0.8.0` branch that ships Bundle Output in v0.8.1. Each command event carries the time the invocation started so delayed delivery displays the correct time.

## Artifacts

| Artifact | What it holds |
| --- | --- |
| [Hotfix issue body](issue.md) | Scope and acceptance criteria |
| [Implementation plan](implementation.md) | Source changes and verification |
| [Implementation review](agent-review.json) | Verified evidence for the pull request revision |

## Links

| Resource | Link |
| --- | --- |
| Hotfix issue | [MarkSpec #94](https://github.com/m2ux/markspec/issues/94) |
| Hotfix pull request | [MarkSpec #95](https://github.com/m2ux/markspec/pull/95) |
| Published release | [MarkSpec v0.8.2](https://github.com/m2ux/markspec/releases/tag/v0.8.2) |
| Project board | [Markdown Management](https://github.com/users/m2ux/projects/20) |
| Affected release | [MarkSpec v0.8.1](https://github.com/m2ux/markspec/releases/tag/v0.8.1) |
| Stable PR target | [release/v0.8.0](https://github.com/m2ux/markspec/tree/release/v0.8.0) |
