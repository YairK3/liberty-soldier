# Ground: external assets

All from Poly Haven (https://polyhaven.com), licence CC0 1.0. The 2k maps (diffuse, displacement, normal, AO/rough/metal)
are downloaded by `tools/bake/ground_fetch.py` into a scratch folder (not committed) and relit, re-tiled and graded by
`tools/bake/ground2.py` into `assets/painted/gm-*.webp` and `crater2-*.webp`.

| Set | URL | Used for |
| --- | --- | --- |
| dry_ground_01 | https://polyhaven.com/a/dry_ground_01 | Hive base: cracked dry clay |
| red_laterite_soil_stones | https://polyhaven.com/a/red_laterite_soil_stones | Hive red-brown soil |
| rock_ground | https://polyhaven.com/a/rock_ground | Hive scree, Ash cinders, Frost dark rock, all craters |
| brown_mud_03 | https://polyhaven.com/a/brown_mud_03 | Hive damp soil, wet mud (Hive, Ash), pond bed |
| rock_ground_02 | https://polyhaven.com/a/rock_ground_02 | Ash volcanic grit, Frost frozen gravel |
| aerial_beach_01 | https://polyhaven.com/a/aerial_beach_01 | Ash drifts (wind ripples), Frost wind-packed snow |
| dry_riverbed_rock | https://polyhaven.com/a/dry_riverbed_rock | Ash basalt slabs |
| snow_02, snow_03 | https://polyhaven.com/a/snow_02 , https://polyhaven.com/a/snow_03 | inputs of the procedural ice and powder snow (tone only) |

`ground_fetch.py` also downloads a few sets that were tried and are not used by the current recipe.
