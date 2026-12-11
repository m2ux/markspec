# W01 Code Validation

Tested source [ca270b70c10490f39204f29bcc994df9ac8e6e9a](https://github.com/m2ux/prosiform-studio/commit/ca270b70c10490f39204f29bcc994df9ac8e6e9a) against epic base [7cb276e95ddec3ce1adc452d54b85a06e2de58b8](https://github.com/m2ux/prosiform-studio/commit/7cb276e95ddec3ce1adc452d54b85a06e2de58b8).

## Release Links

- `DOWNLOAD.releases` is the website's one release link. Every former `DOWNLOAD.availableReleases` caller reads it: the layout's structured data, Nav, Footer, Hero, Download and DownloadButton, and the download listing test.
- The README, installation guide and Linux guide link `https://github.com/m2ux/prosiform-studio/releases/latest`.
- A grep of the task head for `m2ux/markspec` finds only the historical entries in `packages/website/content/docs/CHANGELOG.md`.

## Local Website Checks

| Check | Result |
| --- | --- |
| Download listing tests | 9 passed |
| Project info tests | 4 passed |
| Markdown rendering tests | 4 passed |
| ESLint, zero warnings | Passed |
| TypeScript | Passed |
| Documentation index | Regenerated 36 pages; `docs-index.json` unchanged, since link targets are not indexed |
| Prettier on the changed files | The changed lines are already in Prettier's form. Five of the files carry earlier formatting drift on lines this change leaves alone. |

The Next.js build fetches Google Fonts, which the offline sandbox refuses, so the production build, OpenNext build and Worker smoke run in the hosted website validation.

## Hosted Checks

The pull request's checks are the first CI runs under the new slug. Their names, conclusions and run URLs are recorded in the cutover record's [AC2 readback result](../2026-12-07-77-i01-prosiform-studio-rebrand/cutover-verification.md#ac2-readback-result).
