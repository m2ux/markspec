# Verification

Tested revision `320a35dffffce4c48883c3aa09b37e6c89396bd9` against `develop`.

## T1 Electron hover previews and settings

All 22 tests passed in the hover-preview, preferences-window, and pasted-link title suites. A listed page rendered headings and text in the preview pane. Unlisted URLs, redirects, and unsuccessful responses showed the existing card. The loopback server received no page-content request for the unlisted URL and no request for the redirect destination or markup image. General preferences rejected an invalid address and persisted an added URL and its removal across settings windows.

## T2 Desktop unit tests and locale validation

All 108 tests passed in the link HTML, link-preview, and locale-validation specs. They checked the empty whitelist, exact matching of the address, credential-free fetches, redirect rejection, and the existing clipboard title transport.

The full desktop unit run reached 1,818 passes, five skips, and one failure. The same file-watcher assertion failed on unchanged `develop` with `ENOSPC` when starting an image-folder watch. On the final revision, the run excluding that spec passed 1,815 tests with two skips.

## T3 Build and static checks

The unpacked desktop build, typecheck, lint, and Git whitespace checks passed. The build validated all 14 locales.
