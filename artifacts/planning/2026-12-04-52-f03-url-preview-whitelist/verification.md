# Verification

The worktree revision `a0619f01f94ff311b3c3f4cc92cf2e9c3fb31f3f` was verified against `develop` at `fa67bcf3`, which includes [on-demand folder watches](https://github.com/m2ux/markspec/pull/55). Seven Electron tests covered whitelist previews, editing and colours, folder switching, and sidebar refresh. All 71 focused unit tests passed. The unpacked build, typecheck, lint, whitespace checks, and isolated dev startup passed.

Tested theme revision `5a07340abb28d74e850861a5ee88dc1f62ae2e73` against `develop`.

Tested edit revision `46f5111283719defe14edcbbb4a7bb15de9122f8`, wildcard revision `44483add3d8e4fcc6a15a982ccf6d26577449160`, and initial revision `320a35dffffce4c48883c3aa09b37e6c89396bd9` against `develop`.

## T1 Electron hover previews and settings

The theme revision passed the two whitelist Settings tests. The field background and border, input text, and saved tags matched the file-tree rule field in Light and Dracula. The inline editor retained the dark tag’s text colour and transparent background.

The edit revision passed the full Settings and hover-preview suites. Clicking a saved wildcard focused its existing value. An invalid replacement showed a validation error, and Escape retained the saved wildcard. Enter persisted a valid replacement in the same position and kept the other URL. Reopening Settings showed the replacement, and removing it kept the other URL.

Two focused tests passed on the wildcard revision. A matching nested page with a query rendered in the pane, and a sibling path showed its card. The test server saw requests only for pages allowed by exact addresses or path wildcards. General preferences rejected a host wildcard, saved an exact URL and a path wildcard, and preserved the exact URL when the wildcard was removed.

All 22 tests passed on the initial revision in the hover-preview, preferences-window, and pasted-link title suites. Unlisted URLs, redirects, and unsuccessful responses showed the existing card. The loopback server received no request for the redirect destination or markup image.

## T2 Desktop unit tests and locale validation

All 109 tests passed on the wildcard and edit revisions. The link HTML test covered the base page, descendant paths, and the site root. It excluded sibling paths, parent traversal, and changes to scheme, host, or port. The focused suite also checked exact addresses, credential-free fetches, redirect rejection, clipboard title transport, and locale validation.

The initial revision’s full desktop unit run reached 1,818 passes, five skips, and one failure. The same file-watcher assertion failed on unchanged `develop` with `ENOSPC` when starting an image-folder watch. The run excluding that spec passed 1,815 tests with two skips.

## T3 Build and static checks

The unpacked desktop build, typecheck, lint, and Git whitespace checks passed on the wildcard, edit, and theme revisions. The builds validated all 14 locales.

## T4 Private GitHub issue previews

Revision `49a39ce7775dc0ae88f12d1d30f4fd1ffa3d5184` passed four Electron tests covering public previews, private issue opt-in, and whitelist editing and colours. The private issue fixture confirmed the CLI runs only after opt-in, the pane treats returned text literally, and an unlisted issue produces no CLI call. Focused unit checks covered unavailable accounts, canonical URL matching, and the fixed read-only command.

A live Electron smoke test using the existing GitHub CLI account rendered the reported private issue’s title and body from an isolated MarkSpec profile.

## T5 Web preview sizing

Revision `c98e463e6380c88a4d9d51ace274600ba97ede2e` passed the Electron sizing regression. Short local and web previews stayed compact. Wide previews reached the shared editor width limit without overlapping either dock arrangement. Tall web content scrolled inside the pane. Local preview resizing, the public whitelist preview, and private GitHub opt-in passed on the same build.

## T6 GitHub folder previews

Revision `f36d9e444784d06fd249a25b2b78e83fa5f560d5` passed three Electron tests and 35 focused unit tests. The tests verify the whitelist and CLI opt-in, path encoding, rejection of a different response commit, immediate folder entries, and preview sizing. A live Electron check rendered all 10 entries of the reported private folder at its pinned commit and continued to render the linked issue.

## T7 General web preview eligibility and sign-in

Revision `d3b466f9fd3efcf18c1ca388736e05ef55298344` passed all nine hover-preview Electron tests and 1,828 desktop unit tests. The Electron fixtures cover public HTML, a direct raster image, text reached through an approved redirect, blocked unlisted redirects, and a protected page reopened after signing in through an isolated window. The sign-in cookie is absent from the main editor session. The reported private GitHub issue and folder still previewed in a live check. The desktop build, typecheck, lint and whitespace checks passed.

## T8 Remote Markdown previews

The nine-scenario Electron regression passed with remote Markdown rendering and GitHub repository-root link coverage. The final app build from `eda1b7803d23ef87c517680e93df04c3239e142f` passed the three web and GitHub scenarios. The tests cover direct Markdown, nested links from HTML and Markdown, heading fragments, private issue formatting, and links from a commit-pinned folder. Embedded image sources stay inert in remote Markdown.

A live check rendered the reported private issue and a Markdown file reached from the reported private folder. The desktop suite passed 1,829 tests, the Muya suite passed 4,991 tests, and lint, typecheck, and whitespace checks passed.

## T9 Folder link styling

Revision `77dbe975f4607178e1b8bac23eefa64c01f4065f` passed the private GitHub and local folder Electron tests. The GitHub file link inherits the folder row colour, uses plain text decoration, and still opens its Markdown preview on hover. The isolated build, lint, typecheck, and whitespace checks passed.

## T10 Pane rotation and preview integration

The combined build at `662f01c03280bf9774467ae19c3c66145d9302ba` includes the preview updates and title-bar pane rotation. The rotation check exercised the two-pane swap and a complete four-click cycle through the quarters. The unit test verified that empty positions, tab groups, and focus follow the rotation in the active folder and that other folders keep their assignments. The desktop unit suite passed 1,830 tests. The build, validation of 14 locales, typecheck, lint, and whitespace checks passed.

All 22 Electron scenarios passed on the combined build, covering hover previews, local and GitHub folder links, Markdown navigation, sign-in, split layouts, title-bar modes, and the whitelist settings.
