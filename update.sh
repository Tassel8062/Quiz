#!/bin/sh
# Updates Quiz Showdown on the NAS to the latest version from GitHub.
# Your own questions (app/data) and your docker-compose.yml are left alone.
# Usage:  sh /share/Docker_Config/quiz-showdown/update.sh
set -e
DIR="${QUIZ_DIR:-/share/Docker_Config/quiz-showdown}"
TMP="$(mktemp -d)"
echo "Downloading latest Quiz Showdown..."
curl -fsSL https://github.com/Tassel8062/quiz/archive/refs/heads/main.tar.gz | tar xz -C "$TMP"
SRC="$(find "$TMP" -mindepth 1 -maxdepth 1 -type d | head -n 1)"
[ -f "$SRC/app/server.js" ] || { echo "Download looks wrong, nothing changed."; rm -rf "$TMP"; exit 1; }
cp -R "$SRC/app/." "$DIR/app/"
cp "$SRC/update.sh" "$DIR/update.sh"
rm -rf "$TMP"
chgrp -R mediam "$DIR" 2>/dev/null || true
chmod -R 775 "$DIR" 2>/dev/null || true
echo "Restarting container..."
docker restart quiz-showdown >/dev/null
echo "Done! Refresh the TV and phones."
