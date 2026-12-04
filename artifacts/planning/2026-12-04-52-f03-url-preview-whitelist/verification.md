# Verification

Tested wildcard revision `44483add3d8e4fcc6a15a982ccf6d26577449160` and initial revision `320a35dffffce4c48883c3aa09b37e6c89396bd9` against `develop`.

## T1 Electron hover previews and settings

Two focused tests passed on the wildcard revision. A matching nested page with a query rendered in the pane, and a sibling path showed its card. The test server saw requests only for pages allowed by exact addresses or path wildcards. General preferences rejected a host wildcard, saved an exact URL and a path wildcard, and preserved the exact URL when the wildcard was removed.

All 22 tests passed on the initial revision in the hover-preview, preferences-window, and pasted-link title suites. Unlisted URLs, redirects, and unsuccessful responses showed the existing card. The loopback server received no request for the redirect destination or markup image.

## T2 Desktop unit tests and locale validation

All 109 tests passed on the wildcard revision. The link HTML test covered the base page, descendant paths, and the site root. It excluded sibling paths, parent traversal, and changes to scheme, host, or port. The focused suite also checked exact addresses, credential-free fetches, redirect rejection, clipboard title transport, and locale validation.

The initial revision’s full desktop unit run reached 1,818 passes, five skips, and one failure. The same file-watcher assertion failed on unchanged `develop` with `ENOSPC` when starting an image-folder watch. The run excluding that spec passed 1,815 tests with two skips.

## T3 Build and static checks

The unpacked desktop build, typecheck, lint, and Git whitespace checks passed on the wildcard revision. The build validated all 14 locales.
