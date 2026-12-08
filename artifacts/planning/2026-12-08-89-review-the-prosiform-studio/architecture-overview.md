# Architecture Overview — Prosiform Studio Rebrand

> architecture-overview · [m2ux/markspec#89](https://github.com/m2ux/markspec/pull/89) · 2026-12-08

## Summary

Prosiform Studio uses one name and mark in the desktop app, installer packages, current documentation, and website. Existing installations keep their profile and package identity. The website validates its output locally and offers installers based on the published release manifest.

## Structure

The desktop bootstrap selects the profile and initializes its storage. Packaging validates the files and metadata emitted by the platform jobs. The site reads GitHub release data and builds its download list with the same naming contract.

```mermaid
flowchart LR
  subgraph Desktop [Desktop bootstrap]
    Env[AppEnvironment] -->|constructs| Paths[AppPaths]
  end
  subgraph Release [Release manifest]
    Merger[merge_artifacts] -->|loads platform channels| Manifests[load_manifests]
  end
  subgraph Website [Website release data]
    Project[getProjectInfo] -->|reads release| ReleaseInfo[getRelease]
    ReleaseInfo -->|validates candidates| Downloads[getReleaseDownloads]
    Downloads -->|formats expected name| Name[installerName]
  end
  style Paths fill:#c8e6c9,stroke:#2e7d32
  style Manifests fill:#c8e6c9,stroke:#2e7d32
  style ReleaseInfo fill:#c8e6c9,stroke:#2e7d32
  style Downloads fill:#c8e6c9,stroke:#2e7d32
  style Name fill:#c8e6c9,stroke:#2e7d32
```

- **Desktop bootstrap.** The installed profile resides under the existing MarkSpec directory. An explicit profile path takes precedence. [Profile selection](https://github.com/m2ux/markspec/blob/f90ff817636eb350a12e96f7c0bc7f37a9591b80/packages/desktop/src/main/app/paths.ts#L13)
- **Release manifest.** Each platform channel must name the update payload from its architecture build. The merger verifies file sizes and digests and retains the x64 fallback for shared channels. [Artifact validation](https://github.com/m2ux/markspec/blob/f90ff817636eb350a12e96f7c0bc7f37a9591b80/scripts/merge-release-artifacts.py#L10)
- **Website release data.** A release contributes its version and assets when at least one name matches a supported installer. [GitHub release parsing](https://github.com/m2ux/markspec/blob/f90ff817636eb350a12e96f7c0bc7f37a9591b80/packages/website/scripts/fetch-project-info.ts#L40)

## Behaviour

### Profile initialization

Desktop startup resolves the profile, prepares its directories, and then starts the local crash reporter.

```mermaid
sequenceDiagram
  participant Env as setupEnvironment
  participant Paths as ensureAppDirectoriesSync
  participant FS as ensureDirSync
  Env->>Paths: Prepare selected profile directories
  Paths->>FS: Ensure profile and log paths exist
  FS-->>Paths: Directories ready
  Paths-->>Env: Bootstrap continues
```

[Startup order](https://github.com/m2ux/markspec/blob/f90ff817636eb350a12e96f7c0bc7f37a9591b80/packages/desktop/src/main/index.ts#L23)

### Candidate manifest

The package matrix supplies the files that the shared merger validates and collects.

```mermaid
sequenceDiagram
  participant Merger as merge_artifacts
  participant Manifests as load_manifests
  Merger->>Manifests: Check package outputs and channel metadata for each build
  Manifests-->>Merger: Return validated architecture manifests by channel
  Merger->>Merger: Verify updater sizes and digests and write merged manifests
```

[Manifest assembly](https://github.com/m2ux/markspec/blob/f90ff817636eb350a12e96f7c0bc7f37a9591b80/scripts/merge-release-artifacts.py#L67)

### Installer selection

The website build queries GitHub and accepts installer names for the release tag shown on the download page.

```mermaid
sequenceDiagram
  participant Info as getProjectInfo
  participant Release as getRelease
  participant Downloads as getReleaseDownloads
  participant Name as installerName
  Info->>Release: Read latest GitHub release
  Release->>Downloads: Check tag and asset names
  loop Supported formats
    Downloads->>Name: Generate platform and architecture filename
    Name-->>Downloads: Expected name
  end
  Downloads-->>Release: Matching installers
  Release-->>Info: Verified metadata or unavailable result
```

When no branded installer is available, the download button leads to the public Releases page. [Download matching](https://github.com/m2ux/markspec/blob/f90ff817636eb350a12e96f7c0bc7f37a9591b80/packages/website/src/lib/downloads.ts#L81)

## What Changed

- **Desktop and artwork.** The pinned SVG supplies the About dialog, platform icons and website mark. The repository and package assets include their source attribution.
- **Packaging.** Required platform jobs share the release artifact validator. The installed Debian package and macOS bundle paths remain usable for upgrades.
- **Docs and website.** Active guides, preview branding and canonical metadata identify Prosiform Studio. Website CI runs both builds, the download fixture and the local Worker smoke.

## Reading Order

1. **Desktop bootstrap.** Follow profile selection and crash reporting. [Main entry](https://github.com/m2ux/markspec/blob/f90ff817636eb350a12e96f7c0bc7f37a9591b80/packages/desktop/src/main/index.ts#L21)
2. **Release packaging.** Check the installer names against the workflow and manifest. [Builder configuration](https://github.com/m2ux/markspec/blob/f90ff817636eb350a12e96f7c0bc7f37a9591b80/packages/desktop/electron-builder.yml#L125)
3. **Installer listings.** Read GitHub metadata parsing and the installer mapping it calls. [Project info fetcher](https://github.com/m2ux/markspec/blob/f90ff817636eb350a12e96f7c0bc7f37a9591b80/packages/website/scripts/fetch-project-info.ts#L40)
4. **Site validation.** Follow the fixture, production and Worker checks. [Website workflow](https://github.com/m2ux/markspec/blob/f90ff817636eb350a12e96f7c0bc7f37a9591b80/.github/workflows/website-deploy.yml)

## References

- **R1.** [Desktop and packaging validation](https://github.com/m2ux/markspec/blob/engineering/artifacts/planning/2026-12-07-78-i01-e00-w01-rebrand-desktop-icon-and/validation.md#v090-development-integration)
- **R2.** [Documentation and website validation](https://github.com/m2ux/markspec/blob/engineering/artifacts/planning/2026-12-08-78-i01-e00-w03-rebrand-docs-and-validate/validation.md)
