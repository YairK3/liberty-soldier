# Liberty Soldier

A top-down alien-hive shooter inspired by Helldivers. Plain `<canvas>`, no libraries, no build step. PC only (keyboard and mouse).

**Play:** https://yairk3.github.io/liberty-soldier/

- `index.html`, `js/`, `style.css`, `sounds/`, `assets/` are the game.
- `tests/` holds the logic test and the headless-browser smoke test (`node tests/smoke.mjs`, see `CLAUDE.md`).
- `desktop/` builds the Mac app (`desktop/build.sh`); CI publishes it on the `mac-latest` release.
