#!/bin/sh
# Copies the live setup from ~/.config/herdr-app (our mods, keys, settings, layouts, themes) and
# the Claude skill into this repo, and shows what changed. Then commit and push.
# Only mods already in the repo are copied (Herdr's own mods and zed-* never are).
set -eu
src="$HOME/.config/herdr-app"
repo=$(cd "$(dirname "$0")" && pwd)
cp "$src/keys.json" "$src/settings.json" "$repo/"
for f in "$repo"/layouts/*.json; do cp "$src/layouts/$(basename "$f")" "$f"; done
for f in "$repo"/themes/*.json; do cp "$src/themes/$(basename "$f")" "$f"; done
for m in "$repo"/mods/*/; do
  name=$(basename "$m")
  [ -d "$src/mods/$name" ] && rsync -a --delete --exclude '*.bak*' --exclude '.DS_Store' \
    --exclude DESIGN.md --exclude PLAN.md --exclude progress.md --exclude mockup.html "$src/mods/$name/" "$m"
done
rsync -a --delete --exclude '*.bak*' "$HOME/.claude/skills/herdr/" "$repo/claude-skill/herdr/"
mkdir -p "$repo/nvim/lua/plugins" "$repo/nvim/bin"
for f in lua/plugins/herdr-agent.lua lua/plugins/herdr-latex.lua lua/herdr_latex.lua bin/herdr-tex-jump; do
  [ -f "$HOME/.config/nvim-lazyvim/$f" ] && cp "$HOME/.config/nvim-lazyvim/$f" "$repo/nvim/$f"
done
cd "$repo" && git status --short
