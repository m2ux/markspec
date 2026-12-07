## Overview

Prosiform Studio is the Markdown editor for agent specs, skills, and instructions. Its existing GitHub repository, documentation, installed app, CI, and first branded release make that identity clear to users.

## Problem

The old name collides with another Markdown specification project.

- **Product identity is spread across the project.**
  [Desktop packaging](https://github.com/m2ux/markspec/blob/24cedf7c29e6f1b4a83b257177e73d77665d50ab/packages/desktop/electron-builder.yml) and [release CI](https://github.com/m2ux/markspec/blob/24cedf7c29e6f1b4a83b257177e73d77665d50ab/.github/workflows/release.yml) couple the shipped app name, artifact names, and package identities.
- **The app still carries the inherited MarkText icon.**
  The [packager](https://github.com/m2ux/markspec/blob/24cedf7c29e6f1b4a83b257177e73d77665d50ab/packages/desktop/electron-builder.yml) uses platform-specific copies of the current icon.
- **Current guidance can point users elsewhere.**
  The [website downloads](https://github.com/m2ux/markspec/blob/24cedf7c29e6f1b4a83b257177e73d77665d50ab/packages/website/src/lib/downloads.ts) point to upstream MarkText, and the [Prosiform README](https://github.com/m2ux/prosiform/blob/a66a6b55bf5236687b6fdde65ed783be0ea5a2a4/README.md#L43) still recommends MarkSpec.
- **Site validation and publishing share a workflow.**
  [Website CI](https://github.com/m2ux/markspec/blob/24cedf7c29e6f1b4a83b257177e73d77665d50ab/.github/workflows/website-deploy.yml) can deploy using [upstream Worker targets](https://github.com/m2ux/markspec/blob/24cedf7c29e6f1b4a83b257177e73d77665d50ab/packages/website/wrangler.toml).

## Proposal

- **One public identity.**
  Use the Prosiform Studio name and the Prosiform mark in the desktop app, current documentation, website, GitHub metadata, and first branded release. Preserve the installation identity and existing profile.
- **An in-place repository rename.**
  Keep issues, pull requests, releases, and board links on the same repository. Verify active workflows and canonical links at the new slug.
- **Website checks without publishing.**
  Run site validation while publishing is paused. Use the GitHub repository as the public entry point.

## Work Breakdown

| Epic | Description | Coverage | Depends on | Done |
| --- | --- | --- | --- | --- |
| [E00](https://github.com/m2ux/markspec/issues/78) | Rebrand Preparation | AC2, AC3, AC4, AC5, AC6 | | |
| [E01](https://github.com/m2ux/markspec/issues/79) | Repository Cutover | AC1, AC2, AC3, AC4, AC5, AC6 | [E00](https://github.com/m2ux/markspec/issues/78) | |

## Acceptance Criteria

- [ ] **AC1.** The existing repository is available under the `prosiform-studio` slug with its history and tracker links intact, as verified by the repository identity and redirect readback.
- [ ] **AC2.** The installed desktop app identifies as Prosiform Studio and opens an existing MarkSpec profile in place, as verified by the packaged upgrade smoke.
- [ ] **AC3.** Current docs describe Prosiform Studio and resolve to the correct repo, release, and support links, as verified by the public link and install-command checks.
- [ ] **AC4.** The release pipeline publishes a complete branded platform manifest at the new repository, as verified by the first tagged CI run and release readback.
- [ ] **AC5.** Website CI validates the project during the publishing pause, as verified by a successful workflow run on the renamed repository.
- [ ] **AC6.** The packaged desktop app and installers display the Prosiform mark on Windows, macOS, and Linux, as verified by inspection against the source SVG in R4.

## Non-Goals

- Prosiform bundle previews are a separate feature.
- New website hosting starts with the owner's new site.
- Historical releases and upstream attribution are retained as published.

## References

- **R1.** [Planning Record](https://github.com/m2ux/markspec/tree/engineering/artifacts/planning/2026-12-07-77-i01-prosiform-studio-rebrand) — Scope, reviewed work items, and evidence.
- **R2.** **Source.** [Confirmed Goal](https://github.com/m2ux/markspec/blob/engineering/artifacts/planning/2026-12-07-77-i01-prosiform-studio-rebrand/goal.md) — Requirements as agreed for the rebrand.
- **R3.** [Repository Rename Behavior](https://docs.github.com/en/repositories/creating-and-managing-repositories/renaming-a-repository) — Redirect behavior and exceptions.
- **R4.** **Source.** [Prosiform Mark](https://github.com/m2ux/prosiform/blob/a66a6b55bf5236687b6fdde65ed783be0ea5a2a4/docs/images/prosiform-mark.svg) — Canonical artwork for Prosiform Studio branding.
