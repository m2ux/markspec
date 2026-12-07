## Overview

Generate a Prosiform bundle from a link in MarkSpec and preview the published Markdown alongside the user's other folders.

## Problem

- **Generation breaks the reading flow.**
  The link's source document, target fragment, and title determine what the installed CLI bundles. Users have to carry that context to the terminal and find the output afterward.
- **Output locations vary by project.**
  Users need a persistent location setting that also supports paths built from the link and its source.
- **A link can open several choices.**
  Each choice group needs its own answer before the command can finish.

## Proposal

- **Generate Bundle on links.**
  Use the selected link as the entry for the installed `pf`. Let users choose a plain output root or a template with filesystem-safe placeholders.
- **Preview the published bundle set.**
  Add the generated run folder to the folder rail and open all generated bundles as tabs in the next preview pane of the current view. Expand the layout when that pane is missing.
- **Resolve choices in the app.**
  Show alternatives by group when `pf` requests them and submit the selected alternative for each group as part of the same request.

## Work Breakdown

| Epic | Description | Coverage | Depends on | Done |
| --- | --- | --- | --- | --- |
| [E00](https://github.com/m2ux/markspec/issues/81) | Bundle Generation | AC1, AC2, AC3, AC5, AC6 | | |
| [E01](https://github.com/m2ux/markspec/issues/82) | Bundle Choices | AC4 | [E00](https://github.com/m2ux/markspec/issues/81) | |

## Acceptance Criteria

- [ ] **AC1.** The link context menu runs the installed `pf` with the clicked link's destination, fragment, and preset selectors, as verified in editor, reading, and preview fixtures.
- [ ] **AC2.** Settings accepts a literal output root or a path template that expands from link, project, and run metadata, as verified by generation into distinct configured paths.
- [ ] **AC3.** The actual `.bundles` run folder appears in the folder rail after successful generation, as verified by a published run with an entry and a dispatched bundle.
- [ ] **AC4.** The user can answer every choice group opened for one generation request, as verified by an installed-CLI fixture requiring multiple `--pick` values.
- [ ] **AC5.** Every generated bundle opens as a tab in the next preview pane of the current view, as verified with an entry and dispatched bundles across single, dual, and quad layouts.
- [ ] **AC6.** MarkSpec explains why a request could not generate a bundle, as verified with unsupported links, an unavailable CLI, and a failed publication.

## Non-Goals

- Bundling remote URLs requires an entry type supported by Prosiform.
- Installation and upgrades of `pf` remain with the user.

## References

- **R1.** [Planning Record](https://github.com/m2ux/markspec/blob/engineering/artifacts/planning/2026-12-07-bundle-generation-and-preview/README.md) — Scope and delivery evidence.
- **R2.** **Source.** [Goal and Design](https://github.com/m2ux/markspec/blob/engineering/artifacts/planning/2026-12-07-bundle-generation-and-preview/goal.md) — User requirements and verified CLI behavior.
