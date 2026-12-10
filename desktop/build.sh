#!/bin/bash
# Builds "Liberty Soldier.app" and a .dmg from the game in the repository root.
# Needs only the Xcode Command Line Tools (swiftc, sips, iconutil, hdiutil, codesign).
# Usage: desktop/build.sh        (output in desktop/build/)
set -euo pipefail
cd "$(dirname "$0")"

NAME="Liberty Soldier"
GAME=".."
OUT="build"
APP="$OUT/$NAME.app"
VERSION="${VERSION:-1.0}"
# Game version = time of the latest commit (seconds), so newer pushes always count higher.
GAME_VERSION="${GAME_VERSION:-$(git log -1 --format=%ct 2>/dev/null || date +%s)}"
MIN_MACOS="12.0"

rm -rf "$APP" "$OUT/dmg" "$OUT/$NAME.dmg" "$OUT/bin" "$OUT/game.zip" "$OUT/game-version.txt"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources" "$OUT/bin"

echo "• Compiling (Apple Silicon + Intel)"
for arch in arm64 x86_64; do
  swiftc -O -target "$arch-apple-macos$MIN_MACOS" src/main.swift -o "$OUT/bin/LibertySoldier-$arch"
done
lipo -create "$OUT"/bin/LibertySoldier-* -output "$APP/Contents/MacOS/LibertySoldier"

echo "• Copying the game"
rsync -a --delete \
  --exclude 'CLAUDE.md' --exclude 'CHANGELOG.md' --exclude 'README.md' --exclude 'desktop' --exclude 'tests' --exclude 'node_modules' --exclude '.*' \
  "$GAME/" "$APP/Contents/Resources/game/"

# Offline font: if desktop/fonts/ holds the Barlow Condensed files and fonts.css,
# bundle them and point the page at them instead of Google Fonts.
if [ -f fonts/fonts.css ]; then
  echo "• Bundling the font"
  cp -R fonts "$APP/Contents/Resources/game/fonts"
  sed -i '' \
    -e '/fonts.googleapis.com/d' \
    -e 's#<link rel="stylesheet" href="style.css#<link rel="stylesheet" href="fonts/fonts.css">\n<link rel="stylesheet" href="style.css#' \
    "$APP/Contents/Resources/game/index.html"
fi

echo "$GAME_VERSION" > "$APP/Contents/Resources/game/version.txt"
echo "$GAME_VERSION" > "$OUT/game-version.txt"
# game.zip: just the game files, for the app's own updater
(cd "$APP/Contents/Resources/game" && ditto -c -k --norsrc . "../../../../game.zip")

echo "• Making the icon"
cp src/icon_1024.png "$OUT/icon_1024.png" # the Liberty Command emblem on a dark tile (same art as #emblem in the game's index.html)
ICONSET="$OUT/AppIcon.iconset"
rm -rf "$ICONSET"; mkdir -p "$ICONSET"
for s in 16 32 128 256 512; do
  sips -z $s $s "$OUT/icon_1024.png" --out "$ICONSET/icon_${s}x${s}.png" >/dev/null
  d=$((s * 2))
  sips -z $d $d "$OUT/icon_1024.png" --out "$ICONSET/icon_${s}x${s}@2x.png" >/dev/null
done
iconutil -c icns "$ICONSET" -o "$APP/Contents/Resources/AppIcon.icns"

cat > "$APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>$NAME</string>
  <key>CFBundleDisplayName</key><string>$NAME</string>
  <key>CFBundleIdentifier</key><string>io.github.yairk3.libertysoldier</string>
  <key>CFBundleExecutable</key><string>LibertySoldier</string>
  <key>CFBundleIconFile</key><string>AppIcon</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>$VERSION</string>
  <key>CFBundleVersion</key><string>$VERSION</string>
  <key>LSMinimumSystemVersion</key><string>$MIN_MACOS</string>
  <key>LSApplicationCategoryType</key><string>public.app-category.action-games</string>
  <key>NSHighResolutionCapable</key><true/>
  <key>NSHumanReadableCopyright</key><string>Liberty Soldier by Yair Segal. Sounds by Kenney (CC0).</string>
</dict>
</plist>
PLIST

echo "• Signing (ad-hoc)"
codesign --force --deep --sign - "$APP"

echo "• Making the disk image"
mkdir -p "$OUT/dmg"
cp -R "$APP" "$OUT/dmg/"
ln -s /Applications "$OUT/dmg/Applications"
hdiutil create -quiet -volname "$NAME" -srcfolder "$OUT/dmg" -format UDZO -ov "$OUT/$NAME.dmg"
rm -rf "$OUT/dmg" "$OUT/bin" "$ICONSET"

echo "Done:"
du -sh "$APP" "$OUT/$NAME.dmg" "$OUT/game.zip"
echo "game version $GAME_VERSION"
