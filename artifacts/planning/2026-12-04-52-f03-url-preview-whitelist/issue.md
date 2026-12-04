## Overview

Preview selected web pages inside MarkSpec when the pointer rests on their links.

Target: `develop`

## Problem

All external links show a card. Readers must open even frequently used pages in a browser to inspect their content.

## Proposal

**Make web previews opt-in per URL.**
Add a URL preview whitelist in General preferences. It starts empty and accepts complete HTTP(S) addresses. Scheme, host, port, path and query determine the fetched page.

**Render the whitelisted page in the hover pane.**
Show read-only page content in the existing pane. Keep the existing card for links outside the whitelist and for pages that cannot be previewed. Fragments share a page entry. Fetch only the listed page, without session credentials or redirects.

## Acceptance Criteria

- [x] **AC1.** Hovering a listed URL shows readable page content in the link preview pane. Verify with the Electron hover-preview spec.
- [x] **AC2.** An empty list, a different URL on the same site, and an unavailable listed page all show the existing card. Verify with the Electron hover-preview spec and link HTML tests.
- [x] **AC3.** The preview request omits credentials and follows no redirects. Rendered content loads no page resources or scripts. Verify with link HTML tests and the Electron hover-preview spec.
- [x] **AC4.** Users can add and remove URLs in General preferences and the list persists. Verify with the Electron preferences-window spec.

## References

- **R1.** [Hotfix verification](https://github.com/m2ux/markspec/blob/engineering/artifacts/planning/2026-12-04-52-f03-url-preview-whitelist/verification.md)
