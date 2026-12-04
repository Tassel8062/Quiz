#!/bin/sh
# Updates Quiz Showdown on the NAS to the latest version from GitHub.
# Your own questions (app/data) and your docker-compose.yml are left alone.
# Usage:  sh /share/Docker_Config/quiz-showdown/update.sh
#
# Private repo? Put a GitHub access token (read-only "Contents" for this repo) in
#   /share/Docker_Config/quiz-showdown/.github-token
# and this script will use it. Public repos need no token.
# Everything is inside main() so the shell reads the whole script before running it.
# (That way the script can safely replace itself while it runs.)
main() {
  DIR="${QUIZ_DIR:-/share/Docker_Config/quiz-showdown}"
  REPO="Tassel8062/Quiz"
  TMP="/tmp/quiz-update.$$"
  mkdir -p "$TMP" || exit 1

  TOKEN=""
  [ -f "$DIR/.github-token" ] && TOKEN="$(tr -d ' \r\n' < "$DIR/.github-token")"
  gh() { # curl with the token if we have one
    if [ -n "$TOKEN" ]; then curl -fsSL -H "Authorization: Bearer $TOKEN" "$@"; else curl -fsSL "$@"; fi
  }

  echo "Downloading latest Quiz Showdown..."
  if ! gh -o "$TMP/q.tgz" "https://api.github.com/repos/$REPO/tarball/main"; then
    if [ -z "$TOKEN" ]; then echo "Download failed. If the repo is private, add a token to $DIR/.github-token"; else echo "Download failed. Check the token in $DIR/.github-token is valid and can read $REPO."; fi
    rm -rf "$TMP"; exit 1
  fi
  if ! (cd "$TMP" && tar xzf q.tgz); then
    echo "Couldn't unpack the download. Nothing changed."; rm -rf "$TMP"; exit 1
  fi
  SRC=""
  for d in "$TMP"/*/; do [ -f "${d}app/server.js" ] && SRC="${d%/}"; done
  if [ -z "$SRC" ]; then
    echo "Download looks wrong, nothing changed. Found:"; ls "$TMP"; rm -rf "$TMP"; exit 1
  fi
  cp -R "$SRC/app/." "$DIR/app/" || { echo "Copy failed."; rm -rf "$TMP"; exit 1; }
  cp "$SRC/update.sh" "$DIR/update.sh.new" && mv -f "$DIR/update.sh.new" "$DIR/update.sh"

  # Also keep a copy of the latest Shield app on the NAS: http://<NAS-IP>:8899/shield.apk
  ASSET="$(gh "https://api.github.com/repos/$REPO/releases/latest" 2>/dev/null | grep -o '"url": *"[^"]*/releases/assets/[0-9]*"' | head -n 1 | sed 's/.*"\(https[^"]*\)"/\1/')"
  if [ -n "$ASSET" ] && gh -H "Accept: application/octet-stream" -o "$TMP/shield.apk" "$ASSET" 2>/dev/null && [ -s "$TMP/shield.apk" ]; then
    cp "$TMP/shield.apk" "$DIR/app/public/shield.apk" && echo "Shield app saved: install it from http://<NAS-IP>:8899/shield.apk"
  fi

  rm -rf "$TMP"
  chgrp -R mediam "$DIR" 2>/dev/null
  chmod -R 775 "$DIR" 2>/dev/null
  [ -f "$DIR/.github-token" ] && chmod 600 "$DIR/.github-token" 2>/dev/null
  echo "Restarting container..."
  docker restart quiz-showdown >/dev/null && echo "Done! Refresh the TV and phones."
}
main "$@"
exit $?
