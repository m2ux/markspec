## Overview

Preview selected web pages inside MarkSpec and rearrange split panes from the title bar.

Target: `develop`

## Problem

All external links show a card. Readers must open even frequently used pages in a browser to inspect their content.

In a split window, users have to move tabs individually to rearrange the panes they are comparing.

## Proposal

**Make web previews opt-in by URL or path.**
The whitelist in General preferences starts empty. A full HTTP(S) address enables one page. A trailing `/*` includes the base page and descendant paths on the same scheme, host and port, with any query or fragment.
Click a saved entry to edit it in place. Enter saves a valid replacement, and Escape cancels the edit.

**Render the whitelisted page in the hover pane.**
Load whitelisted HTTP(S) links from any site and present supported content in the existing pane. Size web and local previews to their content within the visible editor area. Follow redirects only to whitelisted URLs. The card serves URLs outside the whitelist and pages that cannot be previewed.

**Sign in for protected content.**
On a whitelisted site’s card, open a separate sign-in window. Its session is scoped to the site for the current app run. Preview content is read-only and uses that session on the approved origin.

**Allow the existing GitHub CLI account for private issues and folders.**
Offer a GitHub CLI opt-in on whitelisted GitHub issue and commit-pinned folder cards. Use the signed-in account for a read-only issue lookup or folder listing when public HTML is unavailable. General preferences lets readers turn the connection off.

**Render GitHub issues and web Markdown in the local Markdown pane.**
Display issue bodies and Markdown files with the editor's read-only Markdown styling. Links in web pages, GitHub folders, and Markdown can open nested previews. Resolve relative links against their source URL, including repository-root links in GitHub files. Apply the whitelist to every destination.

**Rearrange split panes from the title bar.**
Rotate Panes swaps the two halves or advances each of four panes by one index, wrapping the fourth pane to the first. Each tab group moves with its pane, and focus follows the same document.

## Acceptance Criteria

- [x] **AC1.** Hovering a listed URL shows readable page content in the link preview pane. Verify with the Electron hover-preview spec.
- [x] **AC2.** An empty list, a URL outside the list’s exact addresses and wildcard paths, and an unavailable listed page all show the existing card. Verify with the Electron hover-preview spec and link HTML tests.
- [x] **AC3.** Public preview requests omit credentials and follow only whitelisted redirects. Previewed HTML loads no page resources or scripts. Verify with link HTML tests and the Electron hover-preview spec.
- [x] **AC4.** Users can add, edit, and remove exact URLs and path wildcards in General preferences. Valid edits persist, and cancelled or invalid edits retain the saved entry. Verify with the Electron preferences-window spec.
- [x] **AC5.** A wildcard covers its base page and subpaths on the same origin. Verify with the Electron hover-preview spec and link HTML tests.
- [x] **AC6.** The whitelist field, saved entries, and inline editor use the active Settings colours. Verify with the Electron preferences-window spec.
- [x] **AC7.** After opting in to the GitHub CLI account, a whitelisted private GitHub issue shows its title and body. Unlisted URLs and issues the account cannot read show cards. Verify with the Electron hover-preview spec and link HTML tests.
- [x] **AC8.** Short web previews fit their content. Wide web previews use the available editor width within either sidebar layout, and tall previews scroll inside the pane. Verify with the Electron hover-preview sizing test.
- [x] **AC9.** A whitelisted private GitHub folder link pinned to a commit lists that folder’s immediate entries. The preview uses the signed-in GitHub CLI account after opt-in. Verify with the Electron hover-preview spec and link HTML tests.
- [x] **AC10.** Whitelisted HTML, text and supported raster images preview independently of their site or URL structure. Test content reached through an approved redirect and ensure an unlisted redirect is blocked.
- [x] **AC11.** Signing in through the preview card opens an isolated browser window. Re-hovering a protected whitelisted URL uses that session and displays its content. Verify with the Electron site sign-in test.
- [x] **AC12.** Whitelisted GitHub issues and Markdown files render in the local Markdown pane. Web links and GitHub folder entries reach nested Markdown, and relative links reach other files and headings within the whitelist. Verify with the Electron hover-preview spec.
- [x] **AC13.** The title-bar button appears in split pane layouts. It swaps the two halves or advances each quarter by one index and wraps the fourth to the first. Verify with the Electron document-panes spec.
- [x] **AC14.** Tab groups, empty positions and focus rotate with the active folder’s panes. Pane assignments in other folders stay in place. Verify with the Electron and unit document-panes specs.

## References

- **R1.** [Hotfix verification](https://github.com/m2ux/markspec/blob/engineering/artifacts/planning/2026-12-04-52-f03-url-preview-whitelist/verification.md)
