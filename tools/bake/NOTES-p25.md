# 2.5D bakes for the player side (`p25`)

`node tools/bake/p25-run.mjs <set> [only=name,name] [ppu=0.5] [preview=1] [pick=0,4,9] [out=dir]` bakes `tools/bake/p25/<set>.js`
into `assets/painted/p25/` and merges the layouts into `<set>.json`. `preview=1` writes `/tmp/p25/prev-<atlas>.png`.

- `p25.js` is the renderer: a signed-distance-field model DSL (`P25Model`), materials, the tilted camera, atlas packing. Header
  comments document every call.
- `p25/_common.js` holds the shared material library (`mat25`), the soldier's rig (`RIG25`) and `p25bakeAll(specs, opts)`.
- Each cell is one yaw of a real 3D model. Camera and sun are fixed in the world, so sprites are never rotated at runtime.
- Drafts: `ppu=0.5 out=/tmp/p25/out`. Full-density bakes take a machine-wide lock, so they queue.
- Layers: `''` colour, `-n` world normal, `-h` height / zmax, `-g` glow, `-t` trim on neutral paint, `-s` ground shadow (quarter density).
- Layout: `cells[i] = [x, y, w, h, ox, oy]`; draw the cell with its (ox, oy) on the projected ground point. `scells` likewise at `sppu`.
- Everything: `sh tools/bake/p25-all.sh [set ...]`, four bakes at a time, logs in `/tmp/p25/log/` (`all.log` lists ok / FAILED). About three hours on 4 cores.
- After a bake run `python3 tools/bake/p25-fit.py [set ...]` (`p25-all.sh` does): it brings new sheets down to the memory plan's sizes (colour 4.5 px per unit or less, normals and height half, glow a quarter, trim three quarters). Fitted layouts carry `"fit":1` and are skipped.
- `mech-wheel` is colour only: one turned wheel per cell, laid over the still body. No `preview=1` for it.
- `with=set` loads another set's models too (guns and kit are baked with the soldier's body in front of them cut out: `occ`).
- `python3 tools/bake/p25-compose.py <dir> <out.png> <yaws> <layers>` stacks baked atlases (body, gun, pack) into one check picture.
- `node tools/shots/sheet25.mjs cases.js out.png` shows them in the game.
- Options for any set (added for the Tithe): `tilt: i => [rx, ry, rz, up]` with `tiltAt` turns the whole model for a cell (wrecks, flips, rocket pitches);
  `small: 1` saves normals and height at half and glow at quarter size; `misc: { rust, char }` weathers it.
- `with=` sets are loaded before the main one, so it can use their materials and helpers (`tithe with=_tithe,_tihelp`).
- The Tithe's bases: set `tbase` (`with=_tithe` for the palette it shares with the troops), about 3 minutes. Normals, height and glow are stored at half size; `tb-pad` and `tb-deck` are flat colour seen from straight above (pitch 90) for the ground tiles.
