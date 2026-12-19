---
name: herdr
description: Use when the user mentions Herdr, herdr-app or hc, or asks to change, inspect or fix their Herdr window - layouts, panels, mods, themes, keys, spaces, tabs, splits - or to start, read or message agents running in Herdr.
---

# Herdr

The user runs the **Herdr desktop app**: `herdr-app` controls the window, `hc` (herdr-core) runs terminals and agents. The similarly named `herdr` CLI (`herdr pane`, `herdr agent`, `HERDR_ENV`) is an older, separate terminal multiplexer. Do not use its commands here.

## Read the installed manuals first

They match the installed version, so trust them over memory and over this file.

| Task | Read |
|---|---|
| Tabs, spaces, splits, focus, screenshots | `herdr-app --skill`, `herdr-app commands` |
| Start, message, wait on or read agents and programs | `hc --skill` |
| Layouts, mods, themes, keys, settings | `~/.config/herdr-app/AGENTS.md`, and `AGENTS.local.md` if present |
| Mod API | `~/.config/herdr-app/herdr.d.ts`, `gpui-kit.d.ts` |

AGENTS.md is long: list headings with `grep -n '^#'`, then read the sections you need in full.

## Workflow

1. Inspect: `herdr-app ls`, `herdr-app status`.
2. Back up any layout or mod file before editing it. Never edit shipped ones; clone them.
3. Make the change. Edits apply live.
4. Verify: `herdr-app check <mod folder>`, `herdr-app status` (errors), then `herdr-app shot <file.png>` and look at the picture. A passing check does not prove the screen is right.
5. Test the real interaction, such as switching tabs back and forth, not just the first state.

**When troubleshooting, keep your view on the thing under test, not on the focus.** Herdr has one window focus, shared with the user, and it follows them. Anything that relies on focus acts on whatever they are looking at: `focused()`, `PaneInfo.focused`, commands with no pane/tab argument (e.g. `tabs-names.toggle-editor`), and `herdr-app shot`. So:
- Name the target explicitly: pass `pane`, `tab` or `id` arguments; in debug code filter `panes()` by the test tab's id, never by `focused`.
- Before trusting a screenshot or a focus-based command, check `herdr-app status` shows the test tab (`"tab"`). If it doesn't, the user has moved: wait, or retarget by id.
- Checked 2026-12-18: this is how Herdr works, not a bug (the debug read the user's own Claude pane because they had switched tabs mid-test).

The user may be typing in the window. Keep tab and layout switching to a minimum, close only tabs you created, and return to the tab they were on. Closing a terminal's tab ends its program.

## This setup

- Active layout: `herdr-ide`, a copy of `herdr-powertools` (github.com/stefanoginella/herdr-powertools, Apache-2.0, copied by hand without herdr-pkg and without spotify-mini). Since 2026-12-18: Files panel on the left (shown by default; the user wants it), **LazyVim** in a terminal pane in the middle, agent on the right, follow mode in the status bar. When changing the editor, move features over to it; never switch one off (hiding agent-follow on the LazyVim switch made the user lose follow mode). Keep the layout's `cloned_from` as its original object or the layout fails to apply.
- `mods/editor-left` (0 px block in `status-row`) swaps a newly opened `file-editor` pane left of its neighbour, because `pane.split` only takes "right" or "down". `mods/open-folder` (Cmd+Shift+O) opens a folder as a space via `pickFolder`.
- The user wants Neovim with **LazyVim** (`~/.config/nvim-lazyvim`; `~/.zshenv` exports `NVIM_APPNAME=nvim-lazyvim`, so plain `nvim` is LazyVim; AstroNvim stays in `~/.config/nvim`). Don't build more Vim features into Herdr mods. No Zed; old `zed-*` mods may still be installed locally: leave them out of anything published (that repo has no license).
- Editor key: Cmd+Shift+E (and the tab bar's Editor button) runs `tabs-names.toggle-editor`, patched to open LazyVim (`sh -c 'cd <space folder>; exec env NVIM_APPNAME=nvim-lazyvim nvim'`) beside the focused pane, or jump between LazyVim and the other pane. It never closes Neovim. `mods/editor-left` then moves any new Neovim (program key `nvim`) or file-editor pane to the left. It also opens LazyVim automatically, once, in the first tab of each local project space (not home `~` spaces), skipping tabs that already have an editor or a split; opened tab ids are kept in its localStorage `lazyvim-opened`. Quitting with :q leaves it closed there.
- `pane.swap {direction}` only works on panes in the tab on screen (error "needs a pane in the shown tab"); `pane.swap {pane, target}` works on any tab.
- Mod key handlers cannot be tested by posting macOS key events (no Accessibility permission). Use a mod's scripted command, or ask the user to press the keys.
- Building a panel, pane, dialog or status item? Read `powertools-ui.md` (in this skill folder) first: where UIs live, shared-state requests, toolbar buttons, the look (sizes, theme tokens, icons, ui.js kits) and a new-panel recipe.

## Local changes to Power Tools mods (reapply after updating Power Tools)

- `mods/file-explorer/main.js` `location()`: Files always shows the active space's folder.
- `mods/tabs-names/main.js` `editorAction()`: opens LazyVim instead of the File Editor (see above); `syncPanel()`: a space opens with Files shown unless another panel was chosen there. Backup `main.js.bak-before-lazyvim`.
- `mods/file-explorer/main.js` `open()` → `openInLazyVim()`: a clicked file opens in the tab's LazyVim via `nvim --server /tmp/herdr-nvim-<tab>.sock --remote <file>` (each LazyVim is started with `--listen` on that socket), or in a new LazyVim pane if the tab has none. A LazyVim started before 2026-12-18 23:00 has no socket: Files shows "Couldn't open it in LazyVim"; :wq and Cmd+Shift+E fixes it. Backup `main.js.bak-before-lazyvim`.
- `lazyvim.js` (isNvim, lazyvimSocket, lazyvimArgv) is copied into editor-left, tabs-names and file-explorer: mods can't import from another mod's folder ("resolves outside the application directory"). Keep the copies identical.
- `mods/file-editor` (no longer the main editor; still opens from the Files panel): Vim keys. `vim.js` is our own engine (pure, tested in `vim.test.js` with `node --test`); `vimkeys.js` maps keys, the Space menu and `:` commands; hooks in `main.js` (`vimKey` in `typed()`, `vimEscape` in the escape command, `vimStatus` in `statusBar()`). Palette "Editor: Vim Keys On/Off". Test without a keyboard: `herdr-app do "file-editor.vim-open /path"` (send twice if the editor is new; a new editor pane takes ~8 s to start), then `herdr-app do "file-editor.vim-keys j d d : w enter"`.
- `mods/file-editor`: go to definition (`symbols.js`: text-based symbols + ripgrep `defPattern`; methods `definition`, `symbolList`, `jumpTo`, `jumpBack`). Keys: Vim `gd`, `Ctrl-O`, `Space s`; F12 / Shift+F12 in keys.json. The picker is `mods/code-symbols`.
- Each patched file has a `.bak-*` backup beside it locally.

## Our own mods

- `mods/agent-follow` (status-bar block): while the shown tab's agent is working, opens each file it changes in the tab's LazyVim at the changed line (`lazyvimOpenArgs(tab, file, line)` through `sh.js`, which keeps Herdr's focus on the agent), or starts LazyVim beside the agent with the file and refocuses the agent. Clicking into LazyVim pauses it. Backup `main.js.bak-before-lazyvim`. Helper tests: copy the .js files to a scratch folder with `{"type":"module"}` and run `node --test`.

## Layout pitfalls

- A terminal shown in two places appears doubled, and the copies can fight over its size and garble text. Show each terminal once.
- An `{ "agent": "focused" }` block jumps to the agent's own tab when focused through `pane.focus`, hiding the open file. Use `{ "terminal": "<address>" }` to keep the current tab.
- Changing the layout from a mod's `render()` can act on an old `layout()`. Use `cx.timer.after(1, ...)`, re-read `layout()`, then check again shortly after.

## OpenSpec board (mods/openspec-board, built 2026-12-17)

- Cmd+Shift+K or palette "OpenSpec: Board" (or click "N to archive" in the status bar; block `openspec-status` in `layouts/herdr-ide.json`).
- Files: `openspec.js` pure logic (tests: copy with `openspec.test.mjs` + `{"type":"module"}` package.json, `node --test`), `ops.js` CLI (finds `openspec` once via a login shell), `main.js` roles by `props.part`: status / board / confirm / propose. Local only (not in the repo): DESIGN.md, PLAN.md, progress.md.
- Folder: the active space's folder, unless a folder was picked for it (board empty state "Choose folder…" or header "Folder…", `pickFolder`; kept in the mod's localStorage `openspec-board.folders` {spaceFolder: dir}; `ops.root()` applies it for board and status). For repos with openspec/ in a subfolder, e.g. toska → `creative-agent`. Backups `main.js.bak-before-pick`, `ops.js.bak-before-pick`.
- Test commands (reach the status item): `openspec-board.open <folder>`, `.propose <folder>`. (ask/go/idea/start were removed after review: they could archive without a click.)
- Never test archiving on real projects: `cp -R <proj>/openspec <scratch>/x/` and `git init` there first.
- Gotchas: openspec 1.12 archive errors are `{status:[{severity:"error",message}]}`; `Input.new(state)` not `Input(state)`; `InputState.new({placeholder})`, event "submit"; closures assigned in render aren't visible to command handlers (use methods); `tab.new {focus:false}` keeps the user's tab; Claude asks "trust this folder?" in a new folder before taking the task.

## Backup repo (public): github.com/yak1234/herdr-config, at ~/Documents/herdr-config

- The live files are real folders in ~/.config/herdr-app and ~/.claude/skills/herdr. **Never symlink mods into the repo**: tried 2026-12-18 and reverted the same day. Herdr loaded the linked mods but edits to them stopped taking effect (no hot reload), so the app ran stale code.
- To back up: `cd ~/Documents/herdr-config && ./save.sh` (copies our 27 mods, keys, settings, layouts, themes and this skill into the repo and shows the diff), scan the diff for home paths and emails, then commit as yak1234 <73138225+yak1234@users.noreply.github.com> and push. `mods/*/DESIGN.md|PLAN.md|progress.md|mockup.html` are git-ignored (they name private projects).
- `./install.sh` on another computer copies everything in (dated backup first) and runs `layout.switch herdr-ide`.
- Never add `zed-*` mods (no license). Herdr's shipped mods (installed.json) aren't in the repo. A new mod of ours: also create `mods/<name>/` in the repo once, then save.sh keeps it in sync.

## LaTeX writing (2026-12-19)

- `~/.config/nvim-lazyvim/lua/herdr_latex.lua` + `lua/plugins/herdr-latex.lua` + `bin/herdr-tex-jump` (repo `nvim/`). Replaces AstroNvim's `latex_writer.lua`/`cmux_pdf.lua` (kept in `~/.config/nvim/lua`).
- `Space v w` (`:LatexWriter`/`:LatexWriterOff`): vimtex continuous compile; after the first good compile Bookokrat opens via `pane.split` + `pane.swap` (no pane.move exists): with [nvim | agent] it splits the agent down, swaps PDF↔nvim, then agent↔nvim → [PDF | nvim over agent]. Closing reverses with two swaps first, so off leaves [nvim | agent]. Pane ids are looked up again (by terminal, from `herdr-app ls` spaces[].tabs[].terminals[]) after every swap. Bookokrat starts with `sleep 1` so it measures its final pane.
- Bookokrat (0.3.14) facts: file watching starts off and isn't saved; with `zen_hide_border: true` the screen has no text, so the module shows the border (Space b), reads the title via `hc read` (`[SyncTeX: watching]`), presses Space w if needed, hides it. `terminal.send_key` takes ONE key per call. Fit width `Z` sent in the first ~10 s comes out too wide whatever the timing: it's the `Space v f` key (twice if needed). Forward search: `bookokrat --synctex-forward L:C:FILE PDF`. Inverse: config `synctex_editor` → herdr-tex-jump finds the LazyVim socket with the file and calls `herdr_latex.jump`.
- Herdr panes show Kitty graphics, so Bookokrat works in a plain pane. Test project: `~/Documents/herdr-testing/paper/paper.tex`.

## Agents seeing what you edit (2026-12-19)

- Claude Code: `claudecode.nvim` in LazyVim (`~/.config/nvim-lazyvim/lua/plugins/claudecode.lua`) starts an IDE server with Neovim (lock files in `~/.claude/ide/*.lock`, one per LazyVim, with its workspace folder). `autoConnectIde: true` is set in `~/.claude.json`, but Claude only auto-connects if LazyVim was already running when Claude started; otherwise type `/ide` in Claude. Connected, Claude sees the selection and open file, and its diffs open in LazyVim (`Space a a` accept, `Space a d` deny).
- Codex and Cursor have no Neovim IDE integration (their IDE extensions are VS Code family only). Follow mode works for them (any agent Herdr tracks). For selections: `~/.config/nvim-lazyvim/lua/plugins/herdr-agent.lua` (repo: `nvim/lua/plugins/`): `Space a x` (visual: selection with `@path:Lx-Ly`; normal: line ref), `Space a X` (file ref). It finds the agent terminal in the same Herdr tab via `hc get $HC_TERMINAL_ID` label `herdr.tab`, copies to the clipboard, `herdr-app do pane.focus {terminal}` + `terminal.paste` (no Enter; `hc send` always presses Enter), then restores the clipboard. A LazyVim started before this file existed needs a restart to get the keys.

## LazyVim and the Files panel: how opening works (rewritten 2026-12-18 after a bug)

- `lazyvim.js` (copied into editor-left, tabs-names, file-explorer; keep identical): `lazyvimArgv(folder, tab, file)` starts LazyVim with `--listen /tmp/herdr-nvim-<tab>.sock`; if a LazyVim already answers there it sends the file and starts nothing; it only removes a socket nothing answers on. `lazyvimOpenArgs(tab, file)` (for sh()) waits up to ~12 s for the socket, then opens the file with `--remote-expr "execute('drop ' . fnameescape(...))"`.
- Never use `nvim --remote`: when the socket doesn't answer it quietly starts a hidden Neovim that hangs (the "sh took longer than 5 s" toasts). And never `rm -f` a socket unconditionally: a second launch during startup deleted the first LazyVim's socket, leaving it unreachable.
- file-explorer `openInLazyVim()` treats a tab where it started LazyVim in the last 15 s as starting (no second launch) and shows at most one error notice per 10 s.
- Test these scripts outside the window: import lazyvim.js in node and run them against `nvim --clean --headless --listen <test socket>`.
