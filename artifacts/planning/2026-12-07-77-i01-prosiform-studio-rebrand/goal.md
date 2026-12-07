# Rebrand Goal

## Confirmed Scope

- Rename the existing GitHub repository to `m2ux/prosiform-studio` and use **Prosiform Studio** as the editor's public name.
- Rebrand the desktop app, current docs, CI, and release artifacts. Publish the first Prosiform Studio release through the existing release pipeline.
- Use the existing Prosiform mark for Prosiform Studio branding across the desktop app, installers, current documentation, and website. [Source SVG](https://github.com/m2ux/prosiform/blob/a66a6b55bf5236687b6fdde65ed783be0ea5a2a4/docs/images/prosiform-mark.svg)
- Pause website publishing now until the owner creates a new Prosiform site. Continue validating the website in CI. [Website publishing pause](https://github.com/m2ux/markspec/pull/76)
- Deliver the work in sequence without lanes.

## Design Decisions

- Use the tagline **A Markdown editor for agent specs, skills, and instructions.** Treat Prosiform support as an integration. Bundle preview implementation is a separate feature.
- The pinned Prosiform SVG supplies platform icons and web artwork. Preserve its geometry and source colors, and record its provenance with the checked-in asset.
- Use `prosiform-studio` as the repo slug and artifact prefix. Keep installer and profile identifiers stable where an existing install depends on them. Treat the displayed name, filenames, and platform identifiers as separate values. Keep the current Debian/RPM package name where it is the upgrade key, and use a matching filename for Debian if required by release conventions. Document each retained identifier and verify an existing profile without adding a migration.
- Use GitHub for canonical public product links during the site publishing pause. Keep fork website lint, tests, build, and local Worker smoke. Reactivation belongs to the new site setup.
- Preserve MarkText attribution, licence, old published release artifacts, and historical wording. Update active copy, current commands, and hard-coded links to the old GitHub slug. Keep the old repository name available for GitHub redirects.

## Baseline

- [develop at 24cedf7](https://github.com/m2ux/markspec/tree/24cedf7c29e6f1b4a83b257177e73d77665d50ab) and [release v0.7.6](https://github.com/m2ux/markspec/releases/tag/v0.7.6).
- [Desktop packaging](https://github.com/m2ux/markspec/blob/24cedf7c29e6f1b4a83b257177e73d77665d50ab/packages/desktop/electron-builder.yml) owns app IDs, platform artifacts, repository publish target, and Linux package metadata. [App paths](https://github.com/m2ux/markspec/blob/24cedf7c29e6f1b4a83b257177e73d77665d50ab/packages/desktop/src/main/app/paths.ts) derive the default profile from Electron.
- The release builder selects platform icon files under `packages/desktop/static/`. The website and earlier build resources have their own icon copies.
- [Release workflow](https://github.com/m2ux/markspec/blob/24cedf7c29e6f1b4a83b257177e73d77665d50ab/.github/workflows/release.yml) owns the architecture checks, artifact collection, release notes, checksum manifest, and publish step.
- [Website workflow](https://github.com/m2ux/markspec/blob/24cedf7c29e6f1b4a83b257177e73d77665d50ab/.github/workflows/website-deploy.yml) builds and tests the site and includes Cloudflare production and PR publishing. The [latest production run](https://github.com/m2ux/markspec/actions/runs/47681633875) failed at deployment. [Worker config](https://github.com/m2ux/markspec/blob/24cedf7c29e6f1b4a83b257177e73d77665d50ab/packages/website/wrangler.toml) still names the upstream MarkText Worker and routes.
- The [website download resolver](https://github.com/m2ux/markspec/blob/24cedf7c29e6f1b4a83b257177e73d77665d50ab/packages/website/src/lib/downloads.ts) and [release fetcher](https://github.com/m2ux/markspec/blob/24cedf7c29e6f1b4a83b257177e73d77665d50ab/packages/website/scripts/fetch-project-info.ts) still refer to upstream MarkText.
- The [live Prosiform README](https://github.com/m2ux/prosiform/blob/a66a6b55bf5236687b6fdde65ed783be0ea5a2a4/README.md#L43) recommends MarkSpec. It needs a companion update after the cutover.
