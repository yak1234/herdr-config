# herdr-config

My [Herdr](https://herdr.dev) desktop setup: an IDE-like layout: Files on the left, [LazyVim](https://www.lazyvim.org) in the
middle (clicked files open in it), the agent on the right, and an OpenSpec kanban board.

Built on [Herdr Power Tools](https://github.com/stefanoginella/herdr-powertools). See NOTICE for
what came from where and what was changed.

## Install on another computer

```sh
git clone https://github.com/yak1234/herdr-config.git
cd herdr-config
./install.sh
```

The script copies `keys.json`, `settings.json`, `layouts/`, `themes/` and `mods/` into
`~/.config/herdr-app` and the skill into `~/.claude/skills/herdr`, backing up anything it replaces
to `~/.config/herdr-app.backup-<date>`. Mods that ship with Herdr are not included; the app
installs those itself.

`claude-skill/herdr/` is a Claude Code skill that
knows this setup (how to change layouts and mods, the local Power Tools patches, how to test).
Open Claude Code anywhere and mention Herdr to use it.

## Or let an agent do it

Paste this into Claude Code (or any coding agent) on the new computer:

```text
Set up my Herdr desktop app from https://github.com/yak1234/herdr-config.

1. Clone it to ~/Documents/herdr-config (or `git pull` if it is already there) and read README.md,
   NOTICE and install.sh before running anything.
2. Check Herdr is installed: `herdr-app status`. If it is not, stop and tell me to install it
   from https://herdr.dev and open it once.
3. Run ./install.sh. It backs up whatever it replaces to ~/.config/herdr-app.backup-<date>.
4. Check every mod loads: run `herdr-app check ~/.config/herdr-app/mods/<name>` for each folder in
   the repo's mods/, then `herdr-app status` and confirm "errors" is empty. If a mod fails because
   this Herdr version differs, read ~/.config/herdr-app/AGENTS.md and herdr.d.ts and fix only that
   mod, keeping a backup.
5. Make sure herdr-ide is the active layout: `herdr-app do layout.switch '{"name":"herdr-ide"}'`.
   Take a screenshot with `herdr-app shot` and check the Files panel is on the left, the editor in
   the middle and the status bar at the bottom.
6. Check the tools the mods use: `rg` (ripgrep, for go to definition) and `openspec` (for the
   OpenSpec board). Tell me which are missing and the install command for this computer; don't
   install them without asking.
7. Report: what was installed, what was backed up and where, any errors, and anything you skipped.

Don't push to the repo, don't delete the backup, and don't touch Herdr's own mods.
```

## Save changes

```sh
./save.sh            # copies the live mods, keys, settings, layouts, themes and the skill in
git add -A && git commit -m "what changed" && git push
```

Local working notes (`DESIGN.md`, `PLAN.md`, `progress.md`, `mockup.html` in mod folders) are
ignored by git.

## What's here

| Mod | What it does |
|---|---|
| openspec-board | Cmd+Shift+K: OpenSpec changes as a kanban with each process step, drag to archive, "N to archive" in the status bar, New proposal in a fresh agent tab |
| tabs-names | Power Tools tab bar; Cmd+Shift+E / the Editor button open LazyVim beside the agent (or jump between them) |
| file-editor | Power Tools editor plus Vim keys (`Space` menu, `:w`, `gd`, `Ctrl-O`), F12 go to definition, Shift+F12 symbols |
| nvim/…/herdr-latex.lua, herdr_latex.lua, bin/herdr-tex-jump | LaTeX writing: `Space v w` in a `.tex` file compiles continuously (vimtex) and opens the PDF in Bookokrat on the left, with the agent moved under LazyVim (Files │ PDF │ LazyVim over agent). The PDF follows the cursor; Ctrl+click in it jumps to the source. `Space v f` fits the page width (press twice if still wide). Needs `bookokrat`, a TeX install with latexmk, and LazyVim's lang.tex extra |
| nvim/…/herdr-agent.lua | LazyVim: `Space a x` sends the selection (or line) to the agent beside it in Herdr (Codex, Claude, Pi), `Space a X` the file; pasted, not submitted |
| code-symbols | The symbol / definition picker |
| agent-follow | The editor follows the file the agent is editing |
| editor-left, open-folder | Opens LazyVim in the first tab of each project space and keeps editors on the left; Cmd+Shift+O opens a folder as a space |

Needs: Neovim with a LazyVim config in `~/.config/nvim-lazyvim` (the editor key starts it with
`NVIM_APPNAME=nvim-lazyvim`), `rg` (ripgrep) for go to definition, `openspec` for the board.
