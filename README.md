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

The repo is the real home of the setup, so keep the clone where it is (moving it breaks the links).
`install.sh` symlinks `mods/*` into `~/.config/herdr-app/mods/` and `claude-skill/herdr` into
`~/.claude/skills/herdr`, and copies `keys.json`, `settings.json`, `layouts/` and `themes/` (Herdr
writes those itself, so they can't be links). Anything it replaces goes to
`~/.config/herdr-app.backup-<date>`. Mods that ship with Herdr are not included; the app installs
those itself.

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
3. Run ./install.sh. It links the mods and the Claude skill to the clone (so keep the clone at
   ~/Documents/herdr-config), copies keys, settings, layouts and themes, and backs up whatever
   it replaces to ~/.config/herdr-app.backup-<date>.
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

Edits to mods and the skill already happen inside this repo. For keys, settings, layouts and
themes, run `./save.sh` first (it copies them in and shows what changed). Then:

```sh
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
| code-symbols | The symbol / definition picker |
| agent-follow | The editor follows the file the agent is editing |
| editor-left, open-folder | Opens LazyVim in the first tab of each project space and keeps editors on the left; Cmd+Shift+O opens a folder as a space |

Needs: Neovim with a LazyVim config in `~/.config/nvim-lazyvim` (the editor key starts it with
`NVIM_APPNAME=nvim-lazyvim`), `rg` (ripgrep) for go to definition, `openspec` for the board.
