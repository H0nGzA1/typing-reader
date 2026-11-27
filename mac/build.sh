#!/bin/bash
# Builds "Typing Reader.app" into build/ and installs it to ~/Applications.
#   bash mac/build.sh                 full library (downloads the books on first run)
#   OPEN_ONLY=1 bash mac/build.sh     only the CC/MIT licensed books (what releases ship)
#   NO_INSTALL=1 bash mac/build.sh    build only, don't copy to ~/Applications
set -euo pipefail
cd "$(dirname "$0")/.."

APP="build/Typing Reader.app"
rm -rf "$APP"
mkdir -p build
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources/web"

# 0. the book library (generated, not in git)
if [ ! -f library/index.js ] || [ -n "${OPEN_ONLY:-}" ]; then
  python3 -I tools/build_library.py ${OPEN_ONLY:+--open-only}
fi

# 1. native wrapper
swiftc -O -swift-version 5 mac/main.swift -o "$APP/Contents/MacOS/TypingReader"
cp mac/Info.plist "$APP/Contents/"

# 2. the web app and the books
cp -R index.html style.css app.js settings.js passages.js library "$APP/Contents/Resources/web/"

# 3. icon (drawn once, then reused)
if [ ! -f build/AppIcon.icns ]; then
  swift mac/icon.swift build/icon-1024.png
  ICONSET=build/AppIcon.iconset
  mkdir -p "$ICONSET"
  for s in 16 32 128 256 512; do
    sips -z $s $s build/icon-1024.png --out "$ICONSET/icon_${s}x${s}.png" >/dev/null
    sips -z $((s * 2)) $((s * 2)) build/icon-1024.png --out "$ICONSET/icon_${s}x${s}@2x.png" >/dev/null
  done
  iconutil -c icns "$ICONSET" -o build/AppIcon.icns
fi
cp build/AppIcon.icns "$APP/Contents/Resources/"

# 4. ad-hoc signature so macOS lets it run locally, then install
codesign --force --deep --sign - "$APP"
[ -n "${NO_INSTALL:-}" ] && { echo "Built: $APP"; exit 0; }
mkdir -p "$HOME/Applications"
rm -rf "$HOME/Applications/Typing Reader.app"
ditto "$APP" "$HOME/Applications/Typing Reader.app"
echo "Installed: $HOME/Applications/Typing Reader.app"
