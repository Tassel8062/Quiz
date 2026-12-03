#!/bin/sh
# Updates Quiz Showdown on the NAS to the latest version from GitHub.
# Your own questions (app/data) and your docker-compose.yml are left alone.
# Usage:  sh /share/Docker_Config/quiz-showdown/update.sh
DIR="${QUIZ_DIR:-/share/Docker_Config/quiz-showdown}"
TMP="/tmp/quiz-update.$$"
mkdir -p "$TMP" || exit 1
echo "Downloading latest Quiz Showdown..."
if ! curl -fsSL -o "$TMP/q.tgz" https://github.com/Tassel8062/quiz/archive/refs/heads/main.tar.gz; then
  echo "Download failed (is the repo public?). Nothing changed."; rm -rf "$TMP"; exit 1
fi
if ! (cd "$TMP" && tar xzf q.tgz); then
  echo "Couldn't unpack the download. Nothing changed."; rm -rf "$TMP"; exit 1
fi
SRC=""
for d in "$TMP"/*/; do [ -f "${d}app/server.js" ] && SRC="${d%/}"; done
if [ -z "$SRC" ]; then
  echo "Download looks wrong, nothing changed. Found:"; ls "$TMP"; rm -rf "$TMP"; exit 1
fi
cp -R "$SRC/app/." "$DIR/app/" && cp "$SRC/update.sh" "$DIR/update.sh" || { echo "Copy failed."; rm -rf "$TMP"; exit 1; }
rm -rf "$TMP"
chgrp -R mediam "$DIR" 2>/dev/null
chmod -R 775 "$DIR" 2>/dev/null
echo "Restarting container..."
docker restart quiz-showdown >/dev/null && echo "Done! Refresh the TV and phones."
