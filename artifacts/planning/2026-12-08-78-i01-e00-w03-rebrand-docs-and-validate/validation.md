# W03 Documentation and Website Validation

Tested source [4a6655a5834baf2fb4c787e3ea13ec058d5a3754](https://github.com/m2ux/markspec/commit/4a6655a5834baf2fb4c787e3ea13ec058d5a3754) against epic base [a4f27cb0f73f0620750dbde1fe1dacaae564e6ff](https://github.com/m2ux/markspec/commit/a4f27cb0f73f0620750dbde1fe1dacaae564e6ff).

## Links and Installer Listings

- Verified the public Releases destination on the current repository. The latest public release was v0.8.1 before cutover. The preview points its download button to that release index when no branded installer is available, and its initial HTML contains no individual download links. [Public releases](https://github.com/m2ux/markspec/releases)
- Compared the download fixture with the v0.9.0-dev package manifest. All 15 installer names map to the matching platform, architecture and format, including the stable Debian package name and distinct Linux architecture spellings. The fixture covers optional Apple Silicon artifacts, variant detection, and exclusion of blockmaps, metadata, and mismatched legacy names. [Candidate package manifest](https://github.com/m2ux/markspec/actions/runs/48037170429/artifacts/16157467539)
- Checked 116 relative Markdown links and images across 33 edited documents. Chromium verified the release fallback, the GitHub canonical link on the landing page, and the source-document canonical link on the installation page. The canonical repository slug is staged for E01. [Installer guide at the tested revision](https://github.com/m2ux/markspec/blob/4a6655a5834baf2fb4c787e3ea13ec058d5a3754/packages/website/content/docs/end-user/INSTALLATION.md)
- Compared the documented installer commands with the candidate filenames and the stable installed identifiers. The CLI binary, Debian package and macOS bundle still use their installed names. The Snap instructions identify the installed package before removal.

## Artwork and Documentation

- The repository README and website use the pinned desktop Prosiform SVG. Verified the website SVG and attribution file byte-for-byte against their desktop sources, and the website PNG and favicon byte-for-byte against the desktop PNG. [Desktop artwork](https://github.com/m2ux/markspec/blob/4a6655a5834baf2fb4c787e3ea13ec058d5a3754/packages/desktop/static/icon.svg) · [Website artwork](https://github.com/m2ux/markspec/blob/4a6655a5834baf2fb4c787e3ea13ec058d5a3754/packages/website/public/assets/logo.svg)
- Chromium rendered the pinned mark on the landing and installation pages. Verified the landing mark color at RGB 9, 105, 218 in light mode and RGB 88, 166, 255 in dark mode.
- Reviewed the retained names in current prose. MarkSpec appears where it identifies the current GitHub repository or stable install and configuration paths. Upstream MarkText sponsorship and attribution are explicit. Historical release notes and feature screenshots retain their original content.

## Website Validation

| Check | Result |
| --- | --- |
| Frozen workspace dependencies | Offline install passed with lifecycle scripts skipped for local website validation |
| ESLint and TypeScript | Passed |
| Download, project info and Markdown tests | 17 passed across the three suites |
| Documentation index | Regenerated 36 pages |
| Next.js production build | Passed with 44 static entries |
| OpenNext build and local cache preparation | Passed |
| Local Worker requests | Passed for `/`, `/docs`, `/docs/dev/architecture`, `/robots.txt`, `/sitemap.xml`, `/assets/logo.svg`, `/docs-index.json` and `/favicon.png` |
| Git whitespace check | Passed |

The website workflow has one read-only validation job, including the download tests, both builds, and the local Worker smoke. The checked-in Worker configuration has no Cloudflare custom domain or preview route. The robots file disallows indexing while the sitemap and canonical metadata use GitHub. [Website workflow](https://github.com/m2ux/markspec/blob/4a6655a5834baf2fb4c787e3ea13ec058d5a3754/.github/workflows/website-deploy.yml)

The hosted website validation passed at `4a6655a5`, including the release download fixtures, both builds and the local Worker runtime smoke. The job logs show validation steps only. [Hosted website validation](https://github.com/m2ux/markspec/actions/runs/48044428563/job/147401782695)

The shared desktop suite finished with 781 passed and six skipped, and all five packaging jobs and the updater manifest passed. PR #90 merged as `25c26320`, whose tree matches the tested task head. [Desktop E2E](https://github.com/m2ux/markspec/actions/runs/48044428587/job/147401782263) · [Candidate packaging](https://github.com/m2ux/markspec/actions/runs/48044428757)
