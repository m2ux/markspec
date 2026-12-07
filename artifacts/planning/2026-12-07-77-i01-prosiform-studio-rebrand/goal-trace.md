# Goal Trace and Delivery Review

| Goal | Initiative | Epic Criteria | Evidence |
| --- | --- | --- | --- |
| Existing GitHub repository gets the new name | AC1 | E01 AC1 | Same node ID, old URLs, remotes, open issues and board readback |
| App identity and installer release | AC2, AC4 | E00 AC1–AC3, E01 AC3 | Candidate install and isolated upgrade; required release matrix, checksums and metadata |
| Shared Prosiform mark | AC6 | E00 AC6, E01 AC3 | Pinned Prosiform SVG and matching icons from each platform's packaged build |
| Docs and live cross-project recommendation | AC3 | E00 AC4, E01 AC4 | Links, asset names, install commands and Prosiform README readback |
| CI and publishing pause | AC4, AC5 | E00 AC3, AC5, E01 AC2 | Preflight artifact checks; Actions runs on the renamed repo and website validation without deploy |

## Delivery Order

- Join E00 W01 and W02. Desktop product metadata and release validation share the same package configuration and need to land together.
- E00 W03 consumes the candidate artifact conventions. E01 W01 consumes the integrated candidate, including the updated docs and site checks. E01 W02 needs the renamed repository and its CI readback. E01 W03 uses the live release identity.
- The two epics run in sequence. The approved priorities are Rebrand Preparation 2 and Repository Cutover 1. Lane cells are empty by user decision.
- The dependency checker reports one longest chain of five steps, from the joined desktop and packaging work through docs, rename, release, and the Prosiform recommendation. It reports no unresolved joins or component contention.

## Cutover Review

| Risk | Plan Coverage |
| --- | --- |
| Changing Electron's displayed name can select an empty profile | Pin the established profile path when needed and test upgrade with seeded preferences, sessions, keybindings, and workspace data. |
| Runtime and installer bundles can use different icon files | Trace the Prosiform mark to each platform asset and inspect the app, installer, documentation, and website branding. |
| Installer and checksum consumers can disagree after a filename change | Compare the candidate manifest, updater metadata, and download links against real build outputs and the existing required matrix. |
| Website can display upstream assets or try publishing to upstream | Verify the fork-only GitHub source and fallback snapshot. Keep validation active and keep publishing disabled until the new site is created. |
| GitHub redirects can hide old integration URLs | Inspect direct repo and CI references. Verify the original node ID and redirect targets after the rename. Check Pages and external `uses:` only where the inventory finds them. |
| Open worktrees and in-flight changes can interfere with the release | Coordinate the cutover on a confirmed merged revision and update only the applicable remote URLs. Keep existing worktrees and branches available. |
| The Prosiform README sits in its own repository | Link a companion documentation pull request and verify the live default-branch link after the first branded release. |
