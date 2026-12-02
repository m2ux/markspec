<h1 align="center">MarkSpec</h1>

<p align="center">
  <strong>A Markdown editor for writing the specs, skills and instructions that AI agents work from.</strong><br>
  <sub>Linux · macOS · Windows</sub>
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT license"></a>
  <a href="https://github.com/marktext/marktext"><img src="https://img.shields.io/badge/fork%20of-MarkText-555.svg" alt="Fork of MarkText"></a>
</p>

> [!NOTE]
> MarkSpec is an independent fork of [MarkText](https://github.com/marktext/marktext). It is not affiliated with or endorsed by the MarkText project.

![MarkSpec showing a folder rail, an agent skill in source and preview, and GitHub alerts](docs/assets/markspec.png)

## Why MarkSpec

Agentic development runs on Markdown: agent guides, skills, rules, specs, prompts and procedures. These files are read by people and by models, live in folders beside the code, and have to fit in a model's context. MarkSpec keeps MarkText's fast, clean editor and adapts it to that work.

## What's different from MarkText

**Working with agent files**

- **Token estimates.** The document statistics show approximate language-model tokens for the document and for each folder from the current selection up to the workspace folder.
- **Source and preview side by side.** A live, read-only preview beside the source, rendered exactly as the editor renders it.
- **Reading Mode by default.** Existing files open for reading, so a file you open to check is not changed by accident.
- **GitHub alerts everywhere.** `[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]` and `[!CAUTION]` render with their usual icons and colours, including inside list items, where procedures usually put them.

**Workspace**

- **Folder rail.** One icon per open folder, each with its own file list and tab set. Switch between repositories without mixing their tabs.
- **Tab bar on by default**, with a title-bar toggle. The separate Opened Files list is gone.
- **Collapsible file pane and contents pane**, each on the left or right.
- **Title bar controls** for the sidebar, tab bar, back and forward, Reading Mode, source mode and split view, with the document statistics beside them.
- **Halves and Quarters panes** that show documents side by side; a link opens in the pane after the one it is in, so you can follow a chain of links across the panes.

**Reading and source editing**

- Front matter shown as tables in Reading Mode, with collapsible keys.
- Page width presets, and source mode that uses the full width with smaller margins.
- Zoom in Reading Mode and source mode.
- The Cadmium Prism theme, with colour-graded headings.

The full list, with the reasoning behind each change, is in the [issue tracker](https://github.com/m2ux/markspec/issues?q=is%3Aissue).

## Everything from MarkText

MarkSpec keeps MarkText's features, including:

- Realtime preview (WYSIWYG) editing in a distraction-free interface.
- [CommonMark](https://spec.commonmark.org) and [GitHub Flavored Markdown](https://github.github.com/gfm/), with selective [Pandoc Markdown](https://pandoc.org/MANUAL.html#pandocs-markdown) support.
- Math (KaTeX), Mermaid and PlantUML diagrams, front matter and emoji.
- Export to HTML and PDF.
- Many themes, plus source code, typewriter and focus modes.
- Pasting images directly from the clipboard.

## Install

Download the installer for your platform from the [latest release](https://github.com/m2ux/markspec/releases/latest):

| Platform | Files                                                                                                                               |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Linux    | `markspec-linux-*.AppImage`, `.rpm`, `.snap` or `.tar.gz`, or `markspec_*_amd64.deb` / `markspec_*_arm64.deb` for Ubuntu and Debian |
| macOS    | `markspec-mac-arm64-*.dmg` (Apple silicon) or `markspec-mac-x64-*.dmg`                                                              |
| Windows  | `markspec-win-x64-*-setup.exe` or `markspec-win-arm64-*-setup.exe`                                                                  |

Each release lists the SHA-256 of every file in `SHA256SUMS.txt`. MarkSpec checks this repository's releases for updates.

On first start, MarkSpec copies an existing MarkText profile, so your preferences, sessions and keybindings carry over. MarkText itself is left untouched and can stay installed alongside.

> [!WARNING]
> macOS builds are not signed. After moving MarkSpec to Applications, clear the quarantine flag once with `xattr -d com.apple.quarantine /Applications/MarkSpec.app`.
>
> Packages from Homebrew, Chocolatey, Winget, Snap and other stores install MarkText, not MarkSpec.

To build from source instead:

```bash
git clone https://github.com/m2ux/markspec.git
cd markspec
pnpm install
pnpm run dev          # run in development mode
pnpm run build:linux  # or build:mac / build:win to package an installer
```

You need Node.js 22.12 or later and pnpm 10. Platform prerequisites are in the [build guide](packages/website/content/docs/dev/BUILD.md).

## Documentation

- [User documentation](packages/website/content/docs/end-user/)
- [Developer documentation](packages/website/content/docs/dev/)
- [Contributor guide for AI agents](AGENTS.md)

## Contributing

Issues and pull requests are welcome in [this repository](https://github.com/m2ux/markspec). Please run `pnpm run lint`, `pnpm run typecheck` and `pnpm run test` before opening a pull request.

## Acknowledgements

MarkSpec exists because of MarkText and the people who built it.

- MarkText was created by [Luo Ran (Jocs)](https://github.com/Jocs).
- It is developed by the [MarkText contributors](https://github.com/marktext/marktext/graphs/contributors), whose work makes up most of this codebase.
- The editor engine, [Muya](https://github.com/marktext/muya), comes from the same community.

MarkSpec keeps MarkText's full commit history, so each contributor's work stays attributed to them. Please support the upstream project at [github.com/marktext/marktext](https://github.com/marktext/marktext).

## License

MarkSpec is released under the [MIT License](LICENSE). The original copyright notices for Luo Ran and the MarkText contributors are kept unchanged, as the license requires. Third-party components keep their own licenses.
