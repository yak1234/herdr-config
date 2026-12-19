#!/bin/sh
# Copies this setup into ~/.config/herdr-app. Whatever it replaces is backed up first.
set -eu
src=$(cd "$(dirname "$0")" && pwd)
dst="$HOME/.config/herdr-app"
backup="$HOME/.config/herdr-app.backup-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$dst/mods" "$dst/layouts" "$dst/themes"
mkdir -p "$backup/mods" "$backup/layouts" "$backup/themes"
for f in keys.json settings.json; do
  [ -e "$dst/$f" ] && cp "$dst/$f" "$backup/"
  cp "$src/$f" "$dst/"
done
for dir in layouts themes; do
  for f in "$src/$dir"/*; do
    name=$(basename "$f")
    [ -e "$dst/$dir/$name" ] && cp "$dst/$dir/$name" "$backup/$dir/"
    cp "$f" "$dst/$dir/"
  done
done
for m in "$src"/mods/*/; do
  name=$(basename "$m")
  [ -e "$dst/mods/$name" ] && cp -R "$dst/mods/$name" "$backup/mods/"
  rm -rf "$dst/mods/$name"
  cp -R "$m" "$dst/mods/$name"
done
# The Claude Code skill that knows this setup.
skill="$HOME/.claude/skills/herdr"
if [ -d "$skill" ]; then mkdir -p "$backup/claude-skill"; cp -R "$skill" "$backup/claude-skill/"; fi
mkdir -p "$skill"
cp "$src"/claude-skill/herdr/* "$skill/"
# LazyVim helpers (only if a LazyVim config exists): send a selection to the agent beside it,
# and LaTeX writing with a Bookokrat PDF pane.
nv="$HOME/.config/nvim-lazyvim"
if [ -d "$nv/lua/plugins" ]; then
  mkdir -p "$backup/nvim" "$nv/bin"
  for f in lua/plugins/herdr-agent.lua lua/plugins/herdr-latex.lua lua/herdr_latex.lua bin/herdr-tex-jump; do
    [ -e "$nv/$f" ] && cp "$nv/$f" "$backup/nvim/"
    cp "$src/nvim/$f" "$nv/$f"
  done
  chmod +x "$nv/bin/herdr-tex-jump"
  # Bookokrat's Ctrl+click jumps back to the source through herdr-tex-jump, unless one is set.
  bk="$HOME/.config/bookokrat/config.yaml"
  if [ -f "$bk" ] && grep -q '^synctex_editor: null' "$bk"; then
    cp "$bk" "$backup/bookokrat-config.yaml"
    sed -i.tmp "s|^synctex_editor: null|synctex_editor: \"$nv/bin/herdr-tex-jump {file} {line}\"|" "$bk" && rm -f "$bk.tmp"
  fi
fi
echo "Installed into $dst and $skill (old files backed up in $backup)."
if command -v herdr-app >/dev/null 2>&1; then
  herdr-app do layout.switch '{"name":"herdr-ide"}' >/dev/null 2>&1 && echo "Switched to the herdr-ide layout." || echo "Open Herdr and pick the herdr-ide layout."
else
  echo "Open Herdr and pick the herdr-ide layout."
fi
