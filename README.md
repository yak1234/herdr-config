# herdr-config

My [Herdr](https://herdr.dev) desktop setup: an IDE-like layout (files on the left, editor in the
middle, agent on the right), Vim keys in the editor, and an OpenSpec kanban board.

Built on [Herdr Power Tools](https://github.com/stefanoginella/herdr-powertools). See NOTICE for
what came from where and what was changed.

## Install on another computer

```sh
git clone https://github.com/yak1234/herdr-config.git
cd herdr-config
./install.sh
```

The script copies `keys.json`, `settings.json`, `layouts/`, `themes/` and `mods/` into
`~/.config/herdr-app`, backing up anything it replaces to `~/.config/herdr-app.backup-<date>`.
Mods that ship with Herdr are not included; the app installs those itself.

It also installs `claude-skill/herdr/` into `~/.claude/skills/herdr`: a Claude Code skill that
knows this setup (how to change layouts and mods, the local Power Tools patches, how to test).
Open Claude Code anywhere and mention Herdr to use it.

## Update this repo from a computer

Copy changed files from `~/.config/herdr-app` (and `~/.claude/skills/herdr`) back here, then commit and push.

## What's here

| Mod | What it does |
|---|---|
| openspec-board | Cmd+Shift+K: OpenSpec changes as a kanban with each process step, drag to archive, "N to archive" in the status bar, New proposal in a fresh agent tab |
| file-editor | Power Tools editor plus Vim keys (`Space` menu, `:w`, `gd`, `Ctrl-O`), F12 go to definition, Shift+F12 symbols |
| code-symbols | The symbol / definition picker |
| agent-follow | The editor follows the file the agent is editing |
| editor-left, open-folder | Editor placement; Cmd+Shift+O opens a folder as a space |

Needs: `rg` (ripgrep) for go to definition, `openspec` for the board.
