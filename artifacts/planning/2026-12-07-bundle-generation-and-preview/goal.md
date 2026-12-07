# Goal and Design

## Scope

- Put **Generate Bundle** on the context menu for links MarkSpec recognizes in the editor, Reading Mode, and rendered preview panes, including supported Mermaid links and links in generated bundles. Preserve the clicked link's destination, fragment, and title or tooltip. On links that `pf` cannot use as entries, such as web links, the action explains which inputs are supported.
- Run the user's installed `pf` from the Electron main process with explicit arguments. Resolve relative targets from the document that owns the clicked link, including in split panes. Resolve a same-document fragment to its saved file and section. Show that a source needs saving when it has no disk path.
- Configure the bundle output root in Settings as a plain absolute folder or a template. Select one alternative for each group opened by the link and keep all selections in the same generation request.
- Add the actual published run folder to the folder rail as an ordinary folder, preserving the current Home and other folders.
- Open all generated bundles as tabs in the next preview pane of the same view. Expand single to dual or dual to quad when the clicked pane has no higher visible index.

## Proposed Defaults

- **Preview placement.** Use the clicked pane's index, including when the link sits in an unfocused pane. Append all bundle tabs to the destination pane and show the entry first. Preserve the originating pane and existing tabs. At the last pane in a quad layout, reuse the existing wrap to the first pane. Adding the rail folder keeps the source view active, and generated tabs are assigned explicitly to that view.
- **Template.** Use literal path text with named placeholders. For example, `/tmp/{sourceFolder}/{link}/{dateTime}` is one layout. Proposed values include `{project}` for the source document's folder-rail root name, `{sourceFolder}` for its parent folder, `{filename}` for the target filename stem, `{link}` for the visible label or diagram node label, and `{date}` and `{dateTime}` for local run time. Use the source folder as the project name when there is no owning rail root and the filename when the link has no label.
- **Path validation.** Give settings a folder picker and an example expansion. Unknown placeholders and invalid paths receive a setting error. Expanded values are single filesystem-safe segments. Take the timestamp once per request, including choice retries. Use a writable per-user default and give each generation a distinct publication location when a target can collide, so concurrent or repeated runs and existing files stay intact.
- **Choices.** Show each unresolved group's name and alternatives with their choice text. Gather groups reported together in the same dialog. Keep the original link and accepted answers when `pf` reports a further open group. A cancelled choice closes the request before publication.

## Verified CLI Contract

- **Input and runtime.** `pf 0.40.2 (prosiform-markdown)` accepts one local Markdown entry as a path or published Markdown or Mermaid link. Titles and tooltips carry presets and choice selectors. The released CLI documents Linux and macOS support. Packaged desktop tests need to verify executable discovery and show a clear message where a compatible binary is unavailable. [Invocation](https://github.com/m2ux/prosiform/blob/492bbe24b2c6481eaeb23406546f2bb8a61f5ecf/invocation.md)
- **Choices.** On the released harness/profile example, installed `pf -d json -c` returned exit 2 with both missing groups in one diagnostic. After `--pick claude` it reported only profile. With `--pick claude --pick production`, generation returned exit 0. The same error code also reports choices that must be fixed in the title. The JSON envelope in 0.40.2 puts alternatives and remedies in text fields, and `--presets` prints an informational text listing. Validate a version-scoped adapter against the released grammar before relying on it. If the requested groups and alternatives cannot be identified unambiguously, define the structured diagnostic needed from Prosiform before completing choice support. [Fixture](https://github.com/m2ux/prosiform/tree/492bbe24b2c6481eaeb23406546f2bb8a61f5ecf/example/local-choice-groups/harness-profiles) · [Diagnostics](https://github.com/m2ux/prosiform/blob/492bbe24b2c6481eaeb23406546f2bb8a61f5ecf/docs/running/diagnostics.md)
- **Publication.** `-o` names the parent of the generated `.bundles` folder. `pf` can replace a prior run set at its derived path. The installed CLI produced `workflow-claude+production.bundles` and a ledger with an explicit `role: entry` record. A second run on the released dispatch example recorded both `entry` and `dispatched` bundle roles. Validate that each ledger path stays inside the published run folder and open each bundle in place so relative links resolve as published. [Bundles](https://github.com/m2ux/prosiform/blob/492bbe24b2c6481eaeb23406546f2bb8a61f5ecf/docs/running/bundles.md) · [Ledger](https://github.com/m2ux/prosiform/blob/492bbe24b2c6481eaeb23406546f2bb8a61f5ecf/docs/running/ledger.md)

## MarkSpec Integration Points

| Area | Existing Entry |
| --- | --- |
| Link resolution | [Muya link hit testing](https://github.com/m2ux/markspec/blob/24cedf7c29e6f1b4a83b257177e73d77665d50ab/packages/muya/src/editor/linkHover.ts) and [rendered pane context](https://github.com/m2ux/markspec/blob/24cedf7c29e6f1b4a83b257177e73d77665d50ab/packages/desktop/src/renderer/src/components/editorWithTabs/panePreview.vue) |
| Preferences | [Shared preferences schema](https://github.com/m2ux/markspec/blob/24cedf7c29e6f1b4a83b257177e73d77665d50ab/packages/desktop/src/shared/preferences/schema.json) |
| Executable discovery | [GUI path initialization](https://github.com/m2ux/markspec/blob/24cedf7c29e6f1b4a83b257177e73d77665d50ab/packages/desktop/src/main/app/envPath.ts) |
| Folder navigation | [Folder rail](https://github.com/m2ux/markspec/blob/24cedf7c29e6f1b4a83b257177e73d77665d50ab/packages/desktop/src/renderer/src/components/sideBar/folderRail.vue) and [folder view store](https://github.com/m2ux/markspec/blob/24cedf7c29e6f1b4a83b257177e73d77665d50ab/packages/desktop/src/renderer/src/store/project.ts) |
| Preview placement | [Pane sizing and indexing](https://github.com/m2ux/markspec/blob/24cedf7c29e6f1b4a83b257177e73d77665d50ab/packages/desktop/src/renderer/src/store/panes.ts) |
