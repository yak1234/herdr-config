# How Power Tools builds its panels (study notes, 2026-12-17)

Source: the powertools mods copied into `~/.config/herdr-app/mods/`. Read before building a new panel, pane or dialog, and copy these patterns so it looks native.

## 1. Four places a UI can live

| Place | How | Examples |
|---|---|---|
| **Side panel** (left column) | A child of the `panel-body` stack in the layout. Shown with `layout.select {stack:"panel-body", child}` + `layout.show {id:"panel"}` | Files, Changes/Git, Search, Databases |
| **Pane in the tab** (beside the terminals) | `pane.split {pane, direction:"right", mod, props:{tab}}`, one per tab. It is fed through a shared request | file-editor, git-diff, database viewer |
| **Overlay** | `openOverlay({mod, kind, props})`. `popup` is used for menus (opens at the pointer), `dialog` for forms and pickers (centred), `window` for floating tools | go-to-file, quick-actions, git-panel menu/confirm |
| **Status-bar item** | A block in `status-row`, often the same mod with `props.part:"status"` | quick-actions, back-and-forward, agent-follow |

Two more tricks:
- **Headless mods:** a 0 px block with `headless:true` that only collects data and publishes it with `setShared`, for example `machine-stats`.
- **Key-only mods:** a 0 px block that only handles keys, for example `search-keys`.

## 2. Panels and panes talk through shared state, not imports

The pattern is a request object carrying `at: Date.now()` and `tab`. The receiver takes it in `render()` if it is fresh (under about 10 s) and not yet seen (`seen.open !== at`), then clears it.

| Key | Request |
|---|---|
| `file-editor.open` | `{tab, path, on, at, select:{line,start,end}, keep, temporary, aside}` |
| `git-diff.open` | `{tab, root, on, source:{kind:"work"\|"commit"\|"compare"\|"branch"\|"stash"\|"history",…}, path, group, at}` |
| `project-search.toggle-ask` | `{query?, at}` |
| `workspace.panels` | Which toolbar panels are switched on |

If no pane exists yet, the sender splits one beside the clicked pane, then the request is picked up. The editor's tab bar (tabs-names) remembers the panel per space in localStorage `panels`.

**Pitfall:** a request a mod sends *to itself* waits for the next redraw. Call the function directly instead; see `jumpTo` in file-editor.

## 3. Toolbar buttons

`mods/tabs-names/panels.js` has a hard-coded `definitions` list: `{id, mod, label, icon, width, open?, workspace?, variant?}`. A button appears only if the layout's `panel-body` has a visible child with that id and mod.

**A new panel needs both:** an entry in `definitions` and a child in `layouts/herdr-ide.json` → `panel-body`.

## 4. The look

From the comment in `database-explorer/ui.js`: "24 px controls with 6 px corners, 11 to 12.5 px text, theme colours only."

**Sizes:**
- Panel header: 42 px. Bars: 32 px. Rows: 28 to 30 px. Headings: 24 px, 11 px uppercase, `t.dim`.
- Side padding: 12 to 14 px. Gaps: 4 to 8 px. Status items: 11 px.

**Colours (`theme()` only, never hex):**

| Use | Token |
|---|---|
| Page background | `background` |
| Text | `foreground` |
| Raised bars | `surface` |
| Overlays | `popover` |
| Window frame | `chrome` |
| Lines | `border` |
| Pointer over | `hover` |
| Selected row | `selection` |
| Focus and primary actions | `accent` |
| Secondary text, then quieter | `muted`, then `dim` |
| Errors | `blocked` |
| Syntax | `ansi1..7` |

- See-through tints: `tint(color, "26")`.
- Code font: `settings().font_family`.
- Code syntax map: keyword `ansi5`, string `ansi2`, comment `dim`, function `ansi4`, type `ansi3`, number `ansi1`, constant `ansi6`.

**Icons:** 1-stroke SVGs tinted like text (`svg(path).size(13..15).text_color(...)`). Shared set in `mods/workspace-chrome/`:
- search, branch, git-branch, git-compare, files, folder, folder-plus, file-text
- check, circle-check, clock, x, plus, minus, pin, pin-off, settings
- terminal, server, monitor, layers, archive, square, square-pen
- panel-left, panel-right, panel-bottom, sidebar, chevron-left, chevron-right, chevron-down
- spinner (`.spin(900)`)

Each mod keeps its own icons as `mods/<mod>/<name>.svg`.

**Ready-made components (copy them, don't import across mods):**
- `database-explorer/ui.js`:
  - `button(id, label, action, {kind:"primary"|"danger", on, icon, tip, off, still})`
  - `icon(id, path, tip, action)`, `segmented(id, items, current, pick)`, `field(state)`, `finder(id, state)`
  - `working(text, stop)` (spinner + Cancel), `bar(id)`, `heading(label)`
  - `empty(title, lines, {icon, start, actions})`: centred glyph + title + what to do
- `quick-actions/ui.js`: the same set, plus `toggle`, `formRow(label, hint, control, {error})`, `errorLine`, `token`, `closeX`.
- Press behaviour (`press()` in `database-explorer/ui.js`): `cursor_pointer`, `.hover()` + `.active()`, `cx.stop_propagation()` on click; disabled controls at `opacity(0.4)`.

## 5. Behaviour conventions

- **Every control has a tooltip, with its shortcut** read from `keys()` (`keyOf(action)` → `formatShortcut`). Labels say what happens: "Unsaved · close".
- **Empty, loading and error states are always drawn** (`empty`, `working`, `errorLine`), in plain words that say what to do next.
- **Menus:** right-click opens a `popup` mod with `props.menu = {kind, …}`. ↑↓ moves, Enter runs, Esc closes. The menu never runs anything itself: it leaves a request for the panel, or opens a `confirm` dialog for destructive acts.
- **Lists:** keyboard cursor + hover + selection colour. Use `ScrollHandle.scroll_to_item`, or `v_virtual_list` for long lists. Load the next page near the end.
- **Text fields:** `InputState.new({placeholder})` with `on("change"/"submit")`. ↑↓ inside a field come from keys.json `"mod:<mod> > Input"` → `<mod>.up/down`, received with `nextCommand()` (see `fieldkeys.js`).
- **Refresh by need:**
  - `watchFolder` for local files.
  - A cheap "stamp" check before an expensive re-read (git-panel `stamp`).
  - Polls slow down while the window is inactive.
  - Remote machines go through `exec(..., {on})` (`sh.js` sets PATH).
- **Preferences:** `localStorage` holds per-mod settings, `setShared` holds state shared between mods, and `settings()` holds the app's own settings.
- **Every side effect is guarded** with `checking()`, so `herdr-app check` stays inert. Read props in `init` with `props() ?? {}`.
- **Pure logic goes in separate files with `*.test.mjs` tests:** git.js, refs.js, history.js, search.js and others.
- **Big mods are split by job:** `ops.js` runs commands, `menu.js`/`confirm.js` are overlays, `ui.js` holds the look, `main.js` holds the view.

## 6. Recipe: a new side panel (e.g. Outline or Problems)

1. `mods/<name>/` containing `mod.json` (`{"place":"none","title":…}`), `main.js` (View), `ui.js` (copied kit), pure `logic.js` with tests, and icons.
2. Follow the panel being looked at: `focused()` pane/tab → the project root (space folder), or the file shown in the editor (shared `file-editor.shown[tab]`).
3. Layout: add `{"id":"<name>","type":"block","content":{"mod":"<name>"}}` to `panel-body`.
4. Toolbar: add an entry to `tabs-names/panels.js` `definitions` (this is a patch to a powertools file; note it).
5. Actions open things through the shared requests (section 2). Keys go in keys.json `mod:<name>`. Palette entries go in mod.json.
6. Verify with `herdr-app check`, status, screenshots in a scratch tab, then return the user to their tab.
