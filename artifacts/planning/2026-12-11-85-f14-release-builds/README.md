# Release builds without automatic Apple silicon jobs — December 2026

> Hotfix plan · Created 2026-12-11

## Executive Summary

Run the five required installer builds automatically: Linux x64 and arm64, Windows x64 and arm64, and Intel macOS. Publish a release as soon as those five pass. Native Apple silicon packaging stays available on demand.

Release v0.8.0 waited on a queued Apple silicon runner although that build is optional, because the publish job depends on the whole build matrix. Pull request installer builds queue the same job. Removing it from both automatic matrices lets releases publish on time, and the release guide directs Apple silicon users to the Intel installer under Rosetta 2.

## Artifacts

| Artifact | What it holds |
| --- | --- |
| [F14 work item](f14.md) | Declared files, design and checks for the release build change |
| [Verification](verification.md) | Test results for the pull request head |
| [Implementation review](agent-review.json) | Agent review evidence for the pull request revision |

## Links

| Resource | Link |
| --- | --- |
| Hotfix issue | [MarkSpec #85](https://github.com/m2ux/markspec/issues/85) |
| Hotfix pull request | [MarkSpec #96](https://github.com/m2ux/markspec/pull/96) |
| Project board | [Markdown Management](https://github.com/users/m2ux/projects/20) |
| Delayed release run | [Release v0.8.0 workflow](https://github.com/m2ux/markspec/actions/runs/47849587119) |
| Pull request installer run | [PR #83 installer build](https://github.com/m2ux/markspec/actions/runs/47842150650) |
