# Heading Fragment Hotfix Review

> Delivery record · Created 2026-12-08

## Executive Summary

This review checks how MarkSpec assigns fragment IDs to repeated headings and how hover previews, navigation, copied links, and HTML export use those IDs.

The review found that nested headings could shift the intended section and that generated IDs could collide with explicit HTML anchors. The hotfix accounts for both when assigning IDs.

## Artifacts

| Artifact | What it holds |
| --- | --- |
| [Review rounds](review-rounds.md) | Findings, fixes, and validation |
| [Agent review](agent-review.json) | Reviewed revisions and dispositions |

## Links

| Resource | Link |
| --- | --- |
| Issue | [Repeated heading hover previews](https://github.com/m2ux/markspec/issues/92) |
| Pull request | [Heading fragment hotfix](https://github.com/m2ux/markspec/pull/93) |
