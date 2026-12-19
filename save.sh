#!/bin/sh
# Mods and the Claude skill are symlinked into this repo, so their changes are already here.
# Herdr writes keys.json, settings.json and the layouts itself, so those stay real files in
# ~/.config/herdr-app: this copies them in and shows what changed. Then commit and push.
set -eu
src="$HOME/.config/herdr-app"
repo=$(cd "$(dirname "$0")" && pwd)
cp "$src/keys.json" "$src/settings.json" "$repo/"
for f in "$repo"/layouts/*.json; do cp "$src/layouts/$(basename "$f")" "$f"; done
for f in "$repo"/themes/*.json; do cp "$src/themes/$(basename "$f")" "$f"; done
cd "$repo" && git status --short
