# Liberty Soldier for Mac

A native macOS app around the browser game in the repository root.
It is a small Swift program that opens a window with Apple's built-in WebKit
and serves the bundled game files from inside the app, so it plays offline.
Nothing to install beyond the Xcode Command Line Tools.

## Build

```bash
desktop/build.sh
```

Output in `desktop/build/` (ignored by git):
- `Liberty Soldier.app` (runs on Apple Silicon and Intel, macOS 12+)
- `Liberty Soldier.dmg` (drag the app to Applications)

Rebuild after changing the game: the build copies the current game files.
`VERSION=1.1 desktop/build.sh` sets the version shown in About.

## Updates
Every push to `main` that changes the game (or `desktop/`) runs
`.github/workflows/mac-app.yml` on a GitHub macOS machine: it runs `build.sh`,
self-tests the app and puts `Liberty-Soldier.dmg`, `game.zip` and
`game-version.txt` on the **mac-latest** release.

The installed app checks `game-version.txt` on every launch. If it's newer, it
downloads `game.zip` into `~/Library/Application Support/Liberty Soldier/game`
and switches to it right away on the briefing screen (never mid-mission; then
it waits for the mission to end). Offline it plays the newest copy it has. The
version is the commit time in seconds. Changes to the Swift code itself only
reach an installed app through a new .dmg.

## In the app
- Ctrl+Cmd+F (or the green window button) toggles full screen.
- Cmd+R restarts the game, Cmd+Q quits.
- Saves (progress, medals, settings) are kept between launches, separately
  from the website's saves in the browser.

## Offline font
The page loads Barlow Condensed from Google Fonts. Offline it falls back to a
system font. To bundle it, put the font files and a `fonts.css` with the
`@font-face` rules in `desktop/fonts/`; the build then uses them instead.

## Sharing the .dmg
The app is signed ad hoc, not with an Apple Developer ID. It opens normally on
the Mac that built it. On another Mac, the first time: right-click the app,
choose Open, then Open again (or System Settings → Privacy & Security → Open Anyway).

## Testing
`LS_RELEASE_BASE=http://localhost:8765/` points the updater at a local folder
served with `python3 -m http.server 8765` instead of the GitHub release.

`LS_SELFTEST=...` below skips the update check unless `LS_RELEASE_BASE` is set.

## Self-test
`LS_SELFTEST=/tmp/shot.png "desktop/build/Liberty Soldier.app/Contents/MacOS/LibertySoldier"`
loads the game, checks that it booted, that a sound file loads and decodes and
that saves work, prints the result, saves a snapshot of the window and quits.

`desktop/` is excluded from the published site in `_config.yml`.
