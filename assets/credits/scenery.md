# Scenery credits (rocks, nests, set dressing)

All external assets are 3D scans from **Poly Haven** (https://polyhaven.com), licence **CC0 1.0** (public domain). They are not in the
repository: `node tools/bake/scenery-fetch.mjs` downloads them (about 500 MB) and `tools/bake/scenery.mjs` renders them top-down into
the atlases in `assets/painted/`. Model page: `https://polyhaven.com/a/<id>`.

| Used for | Poly Haven ids |
| --- | --- |
| Boulders and outcrops | boulder_01, namaqualand_boulder_02, namaqualand_boulder_03, namaqualand_boulder_04, namaqualand_boulder_05, namaqualand_boulder_06, rock_07, rock_09, stone_01, rock_moss_set_01, rock_moss_set_02, moon_rock_02 to moon_rock_07 |
| Scree, satellite stones, stone scatters, ice chunks | namaqualand_stones_01, namaqualand_rocks_01, namaqualand_boulders_01, stone_01, rock_09, moon_rock_03, moon_rock_05, moon_rock_06 |
| Dead wood in the set dressing | dry_branches_medium_01, bark_debris_01, dead_tree_trunk, dead_tree_trunk_02 |
| Downloaded by the fetch script but not used in a shipped atlas | moon_rock_01, tree_stump_01, tree_stump_02, root_cluster_01, root_cluster_02, single_root, pine_roots, dead_quiver_branch_01, dead_quiver_branch_02, dead_quiver_trunk |

The nests (burrow mouths, tendril floor, spore sac) use no external assets: they are synthesised height fields (`tools/bake/nests.js`).
