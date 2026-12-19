#!/bin/sh
# Sets up Herdr from this repo. Mods and the Claude skill are symlinked to the repo (edit them in
# place, commit, push); keys, settings, layouts and themes are copied, because Herdr writes them.
# Whatever this replaces is moved to ~/.config/herdr-app.backup-<date>.
set -eu
src=$(cd "$(dirname "$0")" && pwd)
dst="$HOME/.config/herdr-app"
backup="$HOME/.config/herdr-app.backup-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$dst/mods" "$dst/layouts" "$dst/themes" "$backup/mods" "$backup/layouts" "$backup/themes"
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
  if [ -L "$dst/mods/$name" ]; then rm "$dst/mods/$name"
  elif [ -e "$dst/mods/$name" ]; then mv "$dst/mods/$name" "$backup/mods/"; fi
  ln -s "$src/mods/$name" "$dst/mods/$name"
done
skill="$HOME/.claude/skills/herdr"
mkdir -p "$HOME/.claude/skills"
if [ -L "$skill" ]; then rm "$skill"
elif [ -e "$skill" ]; then mkdir -p "$backup/claude-skill"; mv "$skill" "$backup/claude-skill/"; fi
ln -s "$src/claude-skill/herdr" "$skill"
echo "Linked mods and the Claude skill to $src; copied keys, settings, layouts and themes into $dst."
echo "Old files are in $backup."
if command -v herdr-app >/dev/null 2>&1; then
  herdr-app do layout.switch '{"name":"herdr-ide"}' >/dev/null 2>&1 && echo "Switched to the herdr-ide layout." || echo "Open Herdr and pick the herdr-ide layout."
else
  echo "Open Herdr and pick the herdr-ide layout."
fi
