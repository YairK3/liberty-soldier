# Objectives painted art (part 2) - notes
Baker: tools/bake/objectives.js (`node tools/bake/run.mjs objectives only=uplink,pad,heron,relay,bug,small,evac,poi`; all in ~90 s).
Output: assets/painted/obj/*.webp + obj/objectives.json. Partial runs write obj/objectives-<parts>.json: delete those (the full run writes the real manifest).
Runtime: js/07h-paint-objectives.js (POBJ layouts must match the MAN entries in the baker: [cell, cols, world, angles]).
## Done
- All objects baked; uplink/pad/heron/relay at 8-9 px/unit; shelter/vault/wreck/lifter 16-angle atlases at 5-6 px/unit; battery gun 32 angles 4.4 px/unit.
- Runtime hooks for every object in scope, glow pass, CLAUDE.md paragraph, screenshots (/tmp/objectives/shots.mjs).
## Could still improve
- Colonists at 4 px/unit (fine at their size); egg sprite looks odd; mast lattice is faint; heron is the size of the old procedural one.
