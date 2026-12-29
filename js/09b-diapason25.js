/* The Diapason in 2.5D (contract: docs/25d.md). Only while is25d(); with the switch off nothing here runs, no file is asked for
   and 04i draws the old top-down worm.
   Drawing only: the gameplay worm (04i: B.s, B.state, the parts' x, y, h and hitboxes) is untouched. This file gives the surfaced
   worm a cinematic 3D spine built round those hitboxes, drawn as baked sprites (tools/bake/diapason25.mjs: head with shut and
   splayed jaws, three body plates, tail tip; 16 yaws x 5-7 pitches, turned by the few degrees left over).

   Where to shoot. 04i keeps its hitboxes on a low arch (a.x, a.gy - a.h), which on the tilted screen is the spot a.h·KY/KZ + 12 up
   (d25Hit). The pose is shaped around that:
   - rear, towering: the lower trunk leaves the hole along the segment hitboxes and only then climbs. Where the gameplay head sits
     the trunk carries a molten wound plate: that is the "mouth" while the real head is 1900 units up.
   - rear, looming (the last 1.6 s of the hold and while it sinks): the head comes down so its mouth is on the head hitbox.
   - arc: the arch is kept low enough that the hitboxes lie on its belly line, and the head is always over the hitbox.
   - d25Marks draws small brackets on what gameplay takes as weak right now (the mouth, joints with coloGlow > 0.55), always.
   Hits flash the plates next to the hitbox that was hit.

   Hooks: 04i drawColoGround → d25Ground (mound, cracks, shadow; queues the body in V25Q), drawColoAir → d25Air (loose rock, marks),
   coloLights → d25Lights, updateColossi → d25Tick (cosmetic only, own random stream), spawnColossus → d25Preload; 08-fx
   renderLighting → d25Glow. Each returns false when it can't draw (sheets still loading, painting off): the old art draws instead.
   d25Frame(B, out) is the framing hint for the director camera (09b-director). */
const D25L = /*D25L<*/{"v":1,"yaws":16,"parts":{"head":{"c":448,"span":5.7,"half":2.7,"pitches":[-78,-52,-26,0,30,65],"files":["d25-head-0","d25-head-1"],"at":[[3432,2632,2812,1264,232,296,104,56,0,348,268,312,92,52,552,964,268,304,96,64,1084,1264,264,300,92,72,2228,960,280,304,84,72,1348,1264,264,300,92,72,820,964,264,304,88,64,3100,652,260,312,96,52,3044,1264,232,296,112,56,2784,1560,268,280,88,64,880,1840,268,272,84,72,268,2112,264,264,92,76,284,1268,280,292,84,48,284,344,264,316,92,28,2256,328,264,328,96,24,2836,652,264,312,92,40,0,1268,284,292,80,52,0,964,276,304,80,56,1428,332,268,324,72,56,556,336,264,324,76,68,2860,0,280,328,84,72,820,336,264,324,108,68,1696,332,268,324,108,56,276,964,276,304,92,56,1924,1560,284,284,84,60,2740,2108,276,264,92,76,1180,1564,268,276,108,76,592,1844,264,268,108,84,2304,2372,280,252,84,88,2208,1560,264,284,76,68,3072,964,268,300,72,52,2536,1264,276,296,80,44,564,1268,328,288,68,52,2520,652,316,312,68,40,1976,0,308,328,56,44,868,0,280,336,64,56,3140,0,280,328,84,76,3132,328,280,324,104,68,0,660,308,304,84,68,564,1556,316,288,64,60,1148,2108,328,264,52,76,1800,2108,316,264,64,84,856,2372,308,260,84,96,2584,2372,280,252,104,104,1752,2372,280,260,84,100,2864,2372,280,252,64,104,2432,2108,308,264,56,92,3052,1560,316,276,68,72,2472,1840,324,268,84,76,1612,1264,324,296,68,44,556,0,312,336,56,24,0,0,284,348,60,24,1428,0,280,332,84,40,2508,964,284,300,104,72,2472,1560,312,280,80,76,1476,2108,324,264,56,76,532,2112,324,260,40,84,532,2372,324,260,56,108,0,1560,312,284,80,92,308,660,284,304,104,72,1084,336,280,320,84,60,592,660,284,304,60,72,1612,1560,312,284,56,92,0,1844,324,268,68,100,1148,1840,336,268,44,104,880,1564,300,276,72,72,2228,656,292,304,64,40,1400,656,288,308,60,32,2792,964,280,300,84,44,1464,2372,288,260,100,76,3052,1836,320,272,88,72,1484,1844,348,264,72,84,1832,1844,336,264,68,108,1432,964,300,300,76,92,2840,328,292,324,92,68,2284,0,288,328,100,52,1976,328,280,328,84,40,2572,0,288,328,60,52,2520,328,320,324,40,68,1084,964,348,300,28,92,1936,1264,300,296,44,96,324,1844,268,268,72,108,0,2112,268,264,72,92,3016,2108,272,264,72,92,3144,2372,280,232,84,108,2032,2372,272,260,104,96,1164,2372,300,260,108,96,2116,2108,316,264,104,112,2236,1264,300,296,104,96,1960,656,268,308,108,84,1708,0,268,332,108,76,284,0,272,344,104,72,1148,0,280,336,84,68,1688,656,272,308,72,72,1732,964,300,300,40,80,1084,656,316,308,28,84],[3992,3148,340,764,324,368,104,56,724,0,320,388,92,52,2584,760,296,372,88,64,1684,760,300,376,92,72,1076,760,304,376,72,72,1984,760,300,376,56,72,2880,760,292,372,64,64,1044,0,320,388,36,52,664,764,324,368,20,56,712,1848,320,348,36,64,1032,1848,296,348,64,72,1708,2192,300,336,56,76,2864,1848,304,344,72,48,2284,760,300,372,92,28,3056,380,292,380,92,24,2968,1492,320,356,92,40,1772,1848,368,344,80,52,1364,384,364,376,80,56,1364,0,348,384,72,56,908,1136,332,360,76,68,304,1132,304,364,72,72,1240,1136,332,360,40,68,1712,0,348,384,28,56,0,388,364,376,4,56,2140,1848,368,344,0,60,0,2524,364,324,4,76,3076,2836,348,308,28,76,3048,2524,332,312,40,56,1348,2840,304,308,72,44,964,2524,332,316,76,56,2744,2192,348,332,72,52,1408,1844,364,348,80,44,1328,2192,380,336,68,52,2284,1132,364,360,68,40,3348,380,384,376,56,44,2256,1492,356,356,64,56,2388,2524,304,316,72,76,2508,1848,356,344,28,68,3288,1492,384,352,8,68,688,1496,364,352,16,60,2008,2524,380,316,0,76,372,2848,364,296,16,72,2692,2836,384,308,8,48,0,1848,356,348,28,8,3684,1132,304,360,72,0,356,1848,356,348,64,8,964,2840,384,308,56,48,1652,2840,364,300,68,72,2376,2840,312,296,84,72,3288,1844,360,348,68,44,2060,0,384,380,56,24,364,388,356,376,60,24,1380,760,304,376,72,40,2648,1132,356,360,32,72,304,1496,384,352,8,76,0,2196,360,328,20,76,3424,2848,312,296,52,72,360,2196,360,328,20,40,1872,1136,384,356,8,20,720,388,356,376,32,0,2752,380,304,380,72,0,3348,756,356,376,60,0,1872,1492,384,356,56,20,720,2196,360,328,68,40,2008,2192,368,332,44,40,2016,2840,360,300,72,72,1052,1496,356,352,64,40,0,764,340,368,60,32,3672,1492,304,352,72,44,3092,2192,340,332,48,76,3432,2192,368,328,40,72,0,2848,372,296,48,76,2376,2192,368,332,36,40,3188,0,360,380,16,12,368,0,356,388,28,4,3004,1132,340,360,48,20,3432,2520,304,328,72,40,3344,1132,340,360,60,20,0,0,368,388,40,4,2444,0,372,380,28,12,3548,0,352,380,44,12,3648,1844,340,348,72,28,1296,2528,332,312,72,44,364,2524,300,324,72,32,1628,2528,304,312,72,28,664,2524,300,324,76,32,2692,2524,356,312,52,44,1408,1496,372,348,48,28,2060,380,352,380,52,12,2412,380,340,380,36,12,1728,384,332,376,44,32,608,1132,300,364,76,52,0,1132,304,368,72,36,1572,1136,300,360,72,20,2612,1492,356,356,40,24,2816,0,372,380,28,12]]},"seg":{"c":336,"span":3.3,"half":1.62,"pitches":[-78,-52,-26,0,26,52,78],"files":["d25-seg-0","d25-seg-1","d25-seg-2"],"at":[[3128,2136,1488,0,248,248,60,28,2056,1452,240,236,60,44,0,252,244,244,60,44,248,740,244,240,56,44,1768,496,256,240,40,44,2296,1452,240,236,36,44,2276,736,248,240,32,44,1468,740,240,240,32,44,1736,0,248,248,28,28,496,0,240,252,36,24,492,740,244,240,32,32,736,740,244,240,36,32,1536,1456,256,232,40,36,2112,492,240,244,60,28,2524,736,248,240,56,32,736,0,240,252,64,24,0,0,248,252,48,24,244,252,244,244,48,32,992,1692,244,228,52,44,0,1920,240,216,48,48,2232,1920,256,200,40,56,240,1920,240,216,48,48,2048,1688,244,232,40,44,488,252,244,244,44,32,248,0,248,252,40,24,980,740,244,240,44,32,1240,1220,244,236,40,32,2536,1452,240,236,48,32,2112,248,256,244,40,28,2776,1452,240,236,48,32,1812,1452,244,236,52,32,1224,740,244,240,48,32,700,496,216,244,48,28,1672,248,228,248,44,28,2536,1688,240,232,44,40,732,1920,248,212,36,48,2488,1920,256,196,40,60,1736,1920,240,212,60,48,2776,1688,240,232,52,40,976,248,232,248,60,28,916,496,216,244,72,28,472,496,228,244,64,32,1984,0,240,248,52,32,2772,736,248,240,52,40,976,0,256,248,40,36,1708,976,240,240,36,40,2224,0,240,248,44,32,468,980,228,240,44,32,1176,1456,180,236,72,36,1132,496,212,244,48,28,2188,976,236,240,40,36,0,1692,248,228,28,40,1236,1692,256,224,40,40,248,1692,248,228,60,40,2424,976,236,240,60,36,1344,496,212,244,76,28,1356,1456,180,236,84,36,1900,248,212,248,76,36,2832,492,236,244,60,44,2068,1216,248,236,60,56,1536,1688,256,232,40,60,2316,1216,248,236,28,56,0,496,236,244,40,44,1556,496,212,244,48,36,1380,980,216,240,44,40,948,1456,228,236,40,32,2564,1216,248,236,28,32,2368,248,252,244,24,28,1812,1216,256,236,40,36,2024,736,252,240,60,32,2812,1216,248,236,60,32,696,980,228,240,68,32,1596,1216,216,240,76,40,924,980,228,240,68,48,0,1220,248,236,60,56,480,1920,252,212,60,76,2744,1920,256,196,40,80,1236,1916,252,216,24,72,248,1220,248,236,28,56,1152,980,228,240,40,48,2660,976,236,240,36,48,2352,492,240,244,32,36,2620,248,248,244,28,32,496,1220,248,236,24,32,1768,736,256,240,40,28,744,1220,248,236,64,32,2868,248,248,244,60,32,2592,492,240,244,64,36,240,1456,236,236,64,48,0,1456,240,236,64,60,496,1692,248,228,60,68,980,1920,248,212,64,76,1976,1920,256,204,40,80,1488,1920,248,212,24,76,744,1692,248,228,28,68,1948,976,240,240,32,56,1208,248,232,248,32,52,2896,976,232,240,32,48,2464,0,236,248,32,36,732,252,244,244,28,36,1232,0,256,248,40,32,0,740,248,240,60,40,236,496,236,244,68,40,0,980,236,240,68,48,236,980,232,240,72,60,1440,248,232,248,72,60,476,1456,236,236,68,64,2292,1688,244,232,64,64,1792,1688,256,232,40,68,992,1220,248,236,28,64,712,1456,236,236,32,64,2700,0,236,248,32,60],[3616,2312,1552,556,252,272,60,4,2056,556,244,272,60,4,3032,1352,284,256,36,24,624,1856,304,240,12,44,0,1856,312,240,12,44,1524,1856,292,236,32,44,280,1356,268,256,32,24,488,564,240,272,32,4,1804,556,252,272,24,4,1604,1356,244,256,32,20,3316,1352,284,256,16,16,1288,284,304,272,20,0,728,564,312,268,12,0,492,292,292,272,12,0,3324,552,268,272,36,0,3372,0,240,276,64,0,3352,276,240,276,48,0,1540,828,240,268,48,8,2876,1608,272,248,20,24,1836,2092,296,216,4,48,584,2096,312,200,12,56,3012,2092,292,212,40,48,2600,1608,276,248,40,24,1296,828,244,268,44,8,2260,1092,240,264,48,12,2500,1092,240,264,48,16,1144,1612,272,244,44,24,0,1100,296,256,36,12,728,832,312,264,12,8,2740,1352,292,256,4,12,2000,828,276,264,20,4,1864,0,244,280,48,0,888,0,220,288,48,0,1828,280,224,276,44,0,2348,1356,264,252,12,20,3304,2092,292,212,0,48,896,2096,312,200,12,56,0,2096,292,212,44,48,1416,1612,268,244,56,28,1848,1356,232,256,60,20,1780,828,220,268,68,20,2052,280,224,276,68,24,816,1356,264,256,60,32,1232,1856,292,240,44,40,312,1856,312,240,12,44,2600,1856,292,236,0,44,548,1356,268,256,12,32,656,0,232,292,44,8,0,0,180,296,72,8,2276,280,212,276,48,0,2560,276,264,276,12,0,532,1096,292,260,0,8,2740,1092,312,260,12,4,824,1096,292,260,44,8,2080,1608,264,252,60,24,1664,1096,212,260,76,16,1108,284,180,276,84,28,2348,0,212,280,76,36,3348,1092,264,260,60,44,2892,1856,292,236,44,56,1816,1860,312,232,12,60,2128,1860,292,232,0,60,1080,1356,264,256,12,48,1380,0,212,284,48,32,180,0,240,292,20,28,420,0,236,292,32,4,1040,828,256,268,20,0,784,292,292,272,4,0,180,292,312,272,12,0,2488,552,292,272,40,0,2080,1356,268,252,60,16,0,564,244,272,68,24,2108,0,240,280,76,40,1592,280,236,276,68,52,2344,1608,256,252,60,60,2132,2092,292,216,40,72,1208,2096,312,196,12,80,292,2096,292,212,4,76,3148,1608,268,248,8,64,244,564,244,272,24,56,2560,0,272,276,0,56,1108,0,272,284,0,28,1408,1096,256,260,20,16,1116,1096,292,260,12,8,2300,824,312,268,12,0,3052,1092,296,260,32,8,592,1612,276,244,60,32,2832,0,272,276,64,36,1592,0,272,280,64,52,2780,552,272,272,64,60,1684,1612,256,244,60,68,2424,2092,292,216,32,76,1524,2092,312,220,12,80,2716,2092,296,212,8,76,868,1612,276,244,0,68,3052,552,272,272,0,60,2824,276,264,276,0,60,1288,556,264,272,0,52,1344,1356,260,256,20,40,3184,1856,292,236,20,44,0,1612,312,244,12,36,928,1856,304,240,24,40,0,1356,280,256,56,40,3104,0,268,276,68,48,3088,276,264,276,72,60,268,836,264,264,72,60,2000,1092,260,264,56,64,3228,824,292,268,24,64,2612,824,312,268,12,68,2924,824,304,268,8,64,312,1612,280,244,0,64,0,836,268,264,0,60],[3156,2112,952,0,236,248,60,28,2912,1200,244,232,60,44,1516,732,244,236,60,44,1760,732,244,236,56,44,0,252,256,240,40,44,2768,488,240,240,36,44,472,968,232,236,48,44,1168,968,228,236,44,44,1188,0,236,248,40,28,0,0,244,252,32,24,1736,1204,244,232,32,40,2332,964,244,236,36,36,2332,728,256,236,40,32,2344,244,240,244,60,28,704,968,232,236,56,36,724,0,228,252,64,24,244,0,240,252,48,24,2844,0,244,244,48,32,0,1668,240,228,52,44,1408,1892,240,220,48,48,240,1896,256,204,40,56,1900,1892,240,216,48,48,960,1668,232,228,52,44,2584,244,236,244,52,32,484,0,240,252,48,24,2280,488,244,240,44,32,1912,1668,240,224,44,44,1980,1204,240,232,48,36,2588,728,256,236,40,36,2656,1432,240,232,48,36,936,968,232,236,52,32,480,492,236,240,48,32,1408,248,224,244,48,28,1888,0,228,248,44,28,0,1436,236,232,44,40,2888,1892,240,212,36,48,752,1896,256,196,40,60,0,1896,240,212,60,48,236,1436,236,232,56,40,1424,0,232,248,60,28,1632,248,224,244,64,28,1176,1436,228,232,64,44,472,1436,236,232,56,48,240,1668,240,228,60,52,2844,728,256,236,40,48,0,492,240,240,36,40,2820,244,236,244,44,36,1660,492,232,240,44,32,2296,1200,180,236,72,36,1856,248,212,244,48,28,716,492,236,240,40,36,2300,1436,248,228,28,40,1408,1668,256,224,40,40,2300,1664,248,228,60,40,952,492,236,240,60,36,2068,248,212,244,76,28,2476,1200,180,236,84,36,2088,1436,212,232,76,52,2820,964,236,236,60,52,1020,732,248,236,60,56,0,732,256,236,40,56,512,252,248,240,28,52,1188,492,236,240,40,48,2120,728,212,240,48,40,2080,968,216,236,44,44,1396,968,228,236,40,32,1268,732,248,236,28,32,2344,0,252,244,24,28,256,252,256,240,40,32,768,732,252,236,60,36,1664,1668,248,224,60,44,1404,1436,228,232,68,40,1192,1668,216,228,76,52,1632,1436,228,232,68,56,0,1204,248,232,60,60,1648,1892,252,216,60,72,1008,1896,256,196,40,80,2140,1892,252,212,24,76,248,1204,248,232,28,60,1860,1436,228,232,40,56,2896,1432,240,232,32,56,1424,492,236,240,36,40,2596,0,248,244,28,32,496,1204,248,232,24,36,256,732,256,236,40,32,744,1204,248,232,64,36,992,1204,248,232,60,44,480,1668,240,228,64,52,720,1668,240,228,64,56,0,968,236,236,64,60,2548,1664,248,228,60,68,2392,1892,248,212,64,76,496,1896,256,204,40,80,2640,1892,248,212,24,76,2796,1664,248,228,28,68,240,492,240,240,32,56,952,248,228,244,36,56,1624,968,228,236,36,52,1180,248,228,244,40,40,2524,488,244,240,28,40,512,732,256,236,40,44,1240,1204,248,232,60,48,708,1436,236,232,68,52,944,1436,232,232,72,56,1892,492,228,240,72,60,2116,0,228,248,72,60,1852,968,228,236,68,64,2576,964,244,236,64,64,2656,1200,256,232,40,68,1488,1204,248,232,28,64,236,968,236,236,32,64,1656,0,232,248,32,60]]},"tail":{"c":176,"span":3.6,"half":1.8,"pitches":[-70,-35,0,35,70],"files":["d25-tail"],"at":[[1296,772,196,380,84,108,56,36,900,264,84,112,56,32,456,140,88,120,56,28,544,140,88,120,52,24,0,144,88,120,44,24,176,140,88,124,36,24,88,144,88,120,32,28,1212,264,84,112,36,32,524,380,84,108,36,36,608,380,84,108,36,32,108,376,88,112,32,28,1208,484,88,104,36,32,964,588,88,100,44,36,1176,376,88,108,52,32,352,376,88,112,56,28,440,376,84,112,56,32,716,376,120,108,24,32,1092,264,120,112,28,32,660,136,104,132,40,16,484,0,88,140,52,4,0,0,88,144,44,0,572,0,88,140,36,4,880,136,104,128,32,16,596,268,120,112,28,32,836,376,120,108,32,32,1088,484,120,104,28,28,136,592,104,92,32,32,588,680,88,84,36,36,676,688,88,84,44,36,864,688,88,80,52,40,240,592,104,92,40,32,0,488,120,104,28,28,676,588,144,100,0,28,108,264,136,112,8,28,352,260,124,116,24,28,760,0,96,136,44,12,952,0,88,136,44,8,856,0,96,136,36,12,476,260,120,116,32,28,764,264,136,112,32,28,820,588,144,100,32,28,344,592,136,88,32,32,964,484,124,104,28,32,264,140,96,120,36,28,264,260,88,120,44,32,360,140,96,120,44,28,120,488,120,104,24,32,480,592,136,88,8,32,452,680,136,84,8,36,1052,588,136,96,12,28,240,488,116,104,28,28,1072,376,104,108,36,32,0,380,88,108,44,32,572,488,104,104,36,32,956,376,116,108,32,28,0,592,136,96,28,28,136,684,136,84,32,36,692,484,136,104,28,32,764,136,116,128,32,28,176,0,104,140,36,32,88,0,88,144,44,32,280,0,104,140,36,32,984,136,116,124,28,32,828,484,136,104,12,32,356,488,108,104,32,32,344,680,108,88,32,36,1188,680,108,84,28,36,764,688,100,80,32,40,952,688,88,80,44,40,0,688,100,84,44,36,1052,684,108,84,40,36,1188,588,108,92,36,32,464,488,108,104,36,32,984,260,108,116,36,32,1128,0,108,132,40,28,660,0,100,136,44,32,1040,0,88,136,44,32,384,0,100,140,32,28,1128,132,108,132,28,28,0,264,108,116,32,32]]}}}/*>D25L*/;
const D25 = {
  ARC_H: 380, HEAD_U: 84, NECK: 62, BASE: 104, TAIL_U: 0.46, SP: 1.10, HOLE: 118, // world units: arch height, head unit, plate radius at the neck and at the ground, spacing in radii, hole radius
  files: ['d25-head-0', 'd25-head-1', 'd25-seg-0', 'd25-seg-1', 'd25-seg-2', 'd25-tail'],
  VAR: [0, 1, 0, 0, 1, 2, 0, 1, 0, 1, 0, 0, 2, 1, 0], // plate variants down the body, from the head
  // rear poses as spline points: [forward from the hole, height, lean toward the camera]
  TOWER: [[-10, -110, 0], [60, 60, 0], [160, 125, 0], [262, 215, 0], [335, 420, 20], [318, 780, 70], [238, 1240, 130], [225, 1660, 210], [290, 1980, 290], [410, 2080, 350]],
  LOOM: [[-10, -110, 0], [50, 75, 0], [125, 185, 0], [120, 390, 0], [28, 590, 10], [0, 800, 20], [66, 960, 30], [172, 860, 50], [196, 600, 60], [212, 330, 30]],
  N: [], C: { B: null, t: -1, s: 0, d: 0, st: '', f: 0, bb: [0, 0, 0, 0] }, DEB: [], CR: [], HL: [], rnd: mulberry32(0xd25), warm: 0, chunk: null, sil: new WeakMap(), occ: 0, asked: false
};
D25.SX = -V25.SUN[0] / V25.SUN[2]; D25.SY = -V25.SUN[1] / V25.SUN[2]; // ground offset of a shadow per unit of height
function d25Lit() { return typeof lit25Ctx === 'function' && typeof lit25Atlas === 'function' && typeof LIT25 !== 'undefined' && lit25Enabled(); }
(window.PAINT_SETS = window.PAINT_SETS || []).push({ name: 'diapason25', files: (b, w) => is25d() && w && w.colo && w.colo.kind === 'worm' ? D25.files.flatMap(f => d25Lit() ? [f, f + '-g', f + '-n', f + '-h'] : [f, f + '-g']) : [] }); // only for its own mission; d25Preload covers a worm spawned anywhere else
function d25Preload() { if (!is25d() || typeof pimg !== 'function' || !paintOn()) return; D25.asked = true; const lit = d25Lit(); for (const f of D25.files) { pimg(f); pimg(f + '-g'); if (lit) { pimg(f + '-n'); pimg(f + '-h'); } } }
function d25Ready() { if (!D25.asked || !is25d() || !paintOn()) return false; for (const f of D25.files) if (!pimg(f)) return false; return true; }

const d25Ease = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
/* the drawn height that puts a point on screen exactly where a hitbox lifted by h in 04i is aimed at */
const d25Hit = h => h * V25.KY / (V25.KZ || 1) + V25.AIM_Z;
const d25HitZ = a => groundZ(a.x, a.y) + d25Hit(a.h); // the same as an absolute height: a click there lands on the ground under the hitbox, which may lie higher or lower than the hole
const d25Rise = B => groundZ(B.ex + B.ux * B.d.lane, B.ey + B.uy * B.d.lane) - groundZ(B.ex, B.ey); // the two holes of an arc may lie at different heights
const d25SY = (y, h) => y * V25.KY - h * V25.KZ; // projected screen y in world units (compare two things on screen)

/* ---------- pose ---------- */
/* Every pose is a path in D25P, from the hole to the head: { x, y, h } relative to nothing (world x, y; height above the ground at the
   hole), of which the body covers the stretch [headA - len, headA]. d25Pose fills it for B.state, d25Spine puts plates on it.
   B.d25 = what the drawing remembers: cur (last path, resampled), from (the one it is easing away from), ex (going under). A pose that would
   jump (a new state, a stagger, a phase change) is blended from the last one, and a worm that gameplay has already put under the ground is
   still drawn pulling itself in for a moment. */
const D25M = 48, D25_CON = 1.15, D25_DROP = 1.3, D25_KEEP = 60; // samples in cur/from; death: seconds of convulsion, then of falling, how long the body stays
/* the state of a rear attack: k = how far out of the hole, l = 0 towering .. 1 looming, q = 1 when pulled down onto the low hitbox chain, j = jaw */
function d25Rear(B) {
  const top = B.d.lane * 0.36, sink = B.hold <= 0, rise = !sink && B.s < top, th = sink ? 3.6 : 3.6 - B.hold;
  const f = clamp(B.s / top, 0, 1), lt = clamp((th - 1.15) / 0.85, 0, 1);
  const l = rise ? 0 : d25Ease(lt * lt * 0.55 + lt * 0.45); // hangs, then drops
  const over = rise ? 0 : Math.exp(-3.2 * th) * Math.cos(th * 8) * 0.035; // the tower overshoots and settles
  const slam = th > 2 && !sink ? -Math.exp(-5 * (th - 2)) * Math.sin((th - 2) * 17) * 46 : 0;
  const roar = rise ? 0.9 : clamp(Math.min(th * 6, (1.2 - th) * 5), 0, 1), work = 0.5 + 0.5 * Math.sin(B.t * 7 + Math.sin(B.t * 2.3) * 2);
  return { th, l, over, slam, k: rise ? 1 - Math.pow(1 - f, 1.5) : 1, q: sink ? d25Ease((1 - f) / 0.4) : 0, j: rise ? 0.8 : l > 0.25 ? clamp(0.62 + 0.5 * work, 0, 1) : roar > 0.1 ? roar : 0.25 * work, roar: rise ? 0 : roar };
}
const D25P = []; // sampled path: { x, y, h, a (arc length) }
function d25Push(n, x, y, h) { let q = D25P[n]; if (!q) q = D25P[n] = { x: 0, y: 0, h: 0, a: 0 }; const p = n ? D25P[n - 1] : null; q.x = x; q.y = y; q.h = h; q.a = p ? p.a + Math.hypot(x - p.x, y - p.y, h - p.h) : 0; return n + 1; }
function d25At(np, a, o) { // the point at arc length a
  let j = Math.min(np - 1, o.j || 1); while (j > 1 && D25P[j - 1].a > a) j--; while (j < np - 1 && D25P[j].a < a) j++; o.j = j;
  const p0 = D25P[Math.max(0, j - 1)], p1 = D25P[j], f = clamp((a - p0.a) / (p1.a - p0.a || 1), 0, 1), l = Math.hypot(p1.x - p0.x, p1.y - p0.y, p1.h - p0.h) || 1;
  o.x = p0.x + (p1.x - p0.x) * f; o.y = p0.y + (p1.y - p0.y) * f; o.h = p0.h + (p1.h - p0.h) * f; o.tx = (p1.x - p0.x) / l; o.ty = (p1.y - p0.y) / l; o.tz = (p1.h - p0.h) / l; return o;
}
const D25O = { j: 1 };
function d25Mem(B) { return B.d25 || (B.d25 = { st: B.state, cur: new Float32Array((D25M + 1) * 3), from: new Float32Array((D25M + 1) * 3), ct: -9, vis: 0, bt: -9, bd: 0.4, ex: null, top: -1, br: {}, hx: 0, hy: 0, hh: 0 }); }
/* standing out of the hole (rear, song, the wind-up of a slam): R from d25Rear, hs = how tall, wind = how far the head is thrown back */
function d25Stand(B, R, hs, wind) {
  const T = D25.TOWER, Q = D25.LOOM, m = T.length, K = d25Stand.k || (d25Stand.k = T.map(() => [0, 0, 0])), ux = B.ux, uy = B.uy, L = B.d.lane, n = 9; let np = 0;
  for (let i = 0; i < m; i++) {
    const g = i / (m - 1), li = clamp(R.l * 1.25 - (1 - g) * 0.25, 0, 1), s = B.s * g, w = i > 2 ? g : 0; // the top falls first
    for (let c = 0; c < 3; c++) K[i][c] = T[i][c] + (Q[i][c] - T[i][c]) * li;
    K[i][2] *= 1 - 0.8 * Math.max(0, uy); // attacking toward the camera it already leans our way
    if (K[i][1] > 215) K[i][1] = 215 + (K[i][1] - 215) * lerp(hs, 1, li);
    K[i][1] *= 1 + R.over * w; K[i][1] += R.slam * Math.max(0, w - 0.5) * 2; K[i][0] += Math.sin(B.t * 1.1 + 1) * 26 * w * w - wind * 330 * w * w;
    if (R.q > 0) { K[i][0] += (s * 0.86 - K[i][0]) * R.q; K[i][1] += ((i ? d25Hit(B.d.H * Math.sin(Math.PI * s / L)) : -110) - K[i][1]) * R.q; K[i][2] *= 1 - R.q; }
  }
  for (let i = 0; i < m - 1; i++) { const a = K[Math.max(0, i - 1)], b = K[i], c1 = K[i + 1], e = K[Math.min(m - 1, i + 2)];
    for (let j = i ? 1 : 0; j <= n; j++) { const t = j / n, t2 = t * t, t3 = t2 * t; const S = o => 0.5 * (2 * b[o] + (c1[o] - a[o]) * t + (2 * a[o] - 5 * b[o] + 4 * c1[o] - e[o]) * t2 + (3 * b[o] - a[o] - 3 * c1[o] + e[o]) * t3);
      const f = S(0), h = S(1), so = S(2), g = (i + t) / (m - 1), sw = Math.sin(B.t * 1.9 - g * 5) * 34 * g * g * (1 - R.l * 0.6) * (1 - R.q); // a slow wave runs down the spine
      np = d25Push(np, B.ex + ux * f - uy * sw, B.ey + uy * f + ux * sw + so, h); } }
  return np;
}
/* toppling (f 0..1) and lying along the lane (f = 1): a mast that tips over its hole, the top trailing like a whip, sliding part of its
   length back in as it comes down so that it covers exactly the lane the hitboxes lie on */
function d25Lay(B, f) {
  const m = 44, LIE = WORM_LIE - 14, H0 = 1250, L = lerp(H0, LIE + 70, f * f * (3 - 2 * f)), st = L / m, X = d25Lay.x || (d25Lay.x = []), Z = d25Lay.z || (d25Lay.z = []), gz = groundZ(B.ex, B.ey), live = B.dead ? 0 : clamp((f - 0.98) * 50, 0, 1); let x = 0, h = -40, np = 0;
  for (let i = 0; i <= m; i++) { X[i] = x; Z[i] = h; const g = i / m, ph = Math.PI / 2 * clamp(f * 1.32 - 0.32 * g, 0, 1) * d25Ease(g * L / 165); x += Math.sin(ph) * st; h += Math.cos(ph) * st; }
  const k = lerp(1, LIE / Math.max(1, X[m]), f * f * f), w = f ** 4;
  for (let i = 0; i <= m; i++) { const g = i / m, rest = (i ? 50 + 44 * Math.exp(-(((g - 0.13) / 0.09) ** 2)) : -40) + live * (7 * Math.sin(B.t * 2.3 - g * 6) + 26 * g * (1.2 - g) * Math.pow(Math.max(0, Math.sin(B.t * 2.9 - g * 3)), 6)); // it heaves for breath
    const sw = Math.sin(g * TAU) * 24 * f, F = X[i] * k; const px = B.ex + B.ux * F - B.uy * sw, py = B.ey + B.uy * F + B.ux * sw; np = d25Push(np, px, py, lerp(Z[i], rest + groundZ(px, py) - gz, w)); } // it lies on whatever ground is there
  return np;
}
/* fills D25P for what the worm is doing; returns the number of points and leaves headA, len, R, hu (head size), neck, base, grow in D25G */
const D25G = { headA: 0, len: 0, R: null, hu: 84, neck: 62, base: 104, grow: 620, jaw: 0, maw: false };
function d25Pose(B, st) {
  const o = D25G, d = B.d, L = d.lane; let np = 0; o.R = null; o.maw = false; o.hu = D25.HEAD_U; o.neck = D25.NECK; o.base = D25.BASE; o.grow = 620; o.len = 1e9;
  if (st === 'arc') {
    const n = 56, rise = d25Rise(B); for (let i = 0; i <= n; i++) { const s = i / n; np = d25Push(np, B.ex + B.ux * s * L, B.ey + B.uy * s * L, Math.sin(Math.PI * s) * D25.ARC_H + rise * s); }
    const A = D25P[n].a, f = clamp(B.s / L, 0, 1) * n, i0 = Math.min(n - 1, f | 0); o.len = A * 0.66;
    o.headA = B.s <= L ? D25P[i0].a + (D25P[i0 + 1].a - D25P[i0].a) * (f - i0) : A + o.len * (B.s - L) / (d.segs * d.gap); // over its hitbox, then the body plunges after it
    o.jaw = B.s < L * 0.12 ? 1 : 0.35 + 0.65 * Math.max(0, Math.sin(B.t * 6));
  } else if (st === 'rear' || st === 'song') {
    const R = o.R = d25Rear(B); np = d25Stand(B, R, 1, 0); o.headA = D25P[np - 1].a * R.k; o.grow = 1500; o.jaw = st === 'song' && B.sing ? 0.75 + 0.25 * Math.sin(B.t * 23) : R.j;
  } else if (st === 'maw') { // straight up out of the pit; the open throat sits on the head's hitbox
    o.hu = 108; o.neck = 86; o.base = 118; o.grow = 260; o.maw = true;
    const up = B.dead ? 1 + 2.4 * d25Ease(B.deadT / D25_CON) : 1, H = (d25Hit(Math.max(0, B.s)) - 260 * d25Ease(1 - B.s / 95)) * up - o.hu * 0.72, n = 20;
    for (let i = 0; i <= n; i++) { const g = i / n, w = g * g, a = B.t * 1.5; np = d25Push(np, B.ex + Math.cos(a) * 16 * w, B.ey + (Math.sin(a * 1.3) * 10 + 12) * w, lerp(-330, H, g)); }
    o.headA = D25P[np - 1].a; o.jaw = B.s < 150 && !(B.hold <= 0) ? 1 : B.hold <= 0 && !B.dead ? 0.3 : 0.86 + 0.14 * Math.sin(B.t * 5);
  } else if (st === 'slam' || st === 'down') {
    const f = clamp(B.fall || 0, 0, 1), S = d25Mem(B), w = st === 'down' && !(S.stood > 0) ? 1 : d25Ease(f / 0.2); o.grow = lerp(1200, 900, f);
    if (w < 1) { const R = d25Slam(B); np = d25Stand(B, R, 0.6, R.wind); const e = D25P[np - 1].a, k = R.k; S.a = S.a || new Float32Array((D25M + 1) * 3); D25O.j = 1; for (let i = 0; i <= D25M; i++) { d25At(np, e * k * i / D25M, D25O); S.a[i * 3] = D25O.x; S.a[i * 3 + 1] = D25O.y; S.a[i * 3 + 2] = D25O.h; } }
    np = d25Lay(B, f); if (w < 1) np = d25Mix(np, 0, D25P[np - 1].a, S.a, w);
    o.headA = D25P[np - 1].a * (1 - clamp(B.slide || 0, 0, 1)); o.jaw = f <= 0 ? 0.6 : f < 1 ? 1 : 0.3 + 0.5 * Math.pow(Math.max(0, Math.sin(B.t * 2.3)), 2);
  }
  return np;
}
function d25Slam(B) { const top = B.d.lane * 0.36, rise = B.s < top, S = d25Mem(B), th = rise || S.top < 0 ? 0 : G.t - S.top, R = d25Slam.r || (d25Slam.r = { l: 0, q: 0, slam: 0, over: 0, k: 1, wind: 0 }); // up, and back like a hammer
  R.k = rise ? 1 - Math.pow(1 - clamp(B.s / top, 0, 1), 1.5) : 1; R.over = rise ? 0 : Math.exp(-3.2 * th) * Math.cos(th * 8) * 0.05; R.wind = d25Ease((th - 0.25) / 1.1) * (1 + 0.05 * Math.sin(B.t * 19)); return R; }
/* the stretch [a0, a1] of the path in D25P, eased from the stored one Q (w 0..1), becomes the new path; returns its length in points */
const D25T = new Float32Array((D25M + 1) * 3);
function d25Mix(np, a0, a1, Q, w) {
  D25O.j = 1; for (let i = 0; i <= D25M; i++) { d25At(np, lerp(a0, a1, i / D25M), D25O); D25T[i * 3] = lerp(Q[i * 3], D25O.x, w); D25T[i * 3 + 1] = lerp(Q[i * 3 + 1], D25O.y, w); D25T[i * 3 + 2] = lerp(Q[i * 3 + 2], D25O.h, w); }
  let n = 0; for (let i = 0; i <= D25M; i++) n = d25Push(n, D25T[i * 3], D25T[i * 3 + 1], D25T[i * 3 + 2]); return n;
}
/* the pose of this moment with every jump eased; 0 = nothing to draw */
function d25Path(B) {
  const S = d25Mem(B), up = coloSurfaced(B), o = D25G, t = G.t, fresh = t - S.ct < 0.3 && t >= S.ct; let np;
  if (S.st !== B.state) { const was = S.st; S.st = B.state; S.top = -1; if (B.state !== 'down') S.stood = B.state === 'slam' ? 1 : 0;
    if (up) { S.ex = null; S.bt = -9; if (B.state === 'down' && !(fresh && S.vis > 60 && WORM_UP[was])) { for (let i = 0; i <= D25M; i++) { S.from[i * 3] = B.ex; S.from[i * 3 + 1] = B.ey; S.from[i * 3 + 2] = i / D25M * 20; } S.bt = t; S.bd = 0.34; } else if (WORM_UP[was] && fresh && S.vis > 60 && !(was === 'slam' && B.state === 'down')) { S.from.set(S.cur); S.bt = t; S.bd = B.state === 'down' ? 0.34 : 0.5; } }
    else if (WORM_UP[was] && fresh && !B.dead && S.vis > 60) S.ex = { t, arc: was === 'arc', s: S.s, was, ex: S.hx, ey: S.hy, ux: S.ux, uy: S.uy }; }
  if (!up) { // gameplay has it under the ground already: the rest of the body follows it in
    const E = S.ex; if (!E || t < E.t) return 0; const f = (t - E.t) / 0.6, k = f * f * 0.6 + f * 0.4; if (f >= 1) { S.ex = null; return 0; }
    if (E.arc) { const s = B.s, x = B.ex, y = B.ey, u = B.ux, v = B.uy; B.s = E.s + k * B.d.lane * 1.4; B.ex = E.ex; B.ey = E.ey; B.ux = E.ux; B.uy = E.uy; np = d25Pose(B, 'arc'); B.s = s; B.ex = x; B.ey = y; B.ux = u; B.uy = v; return np; }
    o.R = null; o.maw = E.was === 'maw'; o.hu = o.maw ? 108 : D25.HEAD_U; o.neck = o.maw ? 86 : D25.NECK; o.base = o.maw ? 118 : D25.BASE; o.grow = 1100; o.len = 1e9; o.jaw = 0.4; np = 0;
    for (let i = 0; i <= D25M; i++) np = d25Push(np, S.cur[i * 3], S.cur[i * 3 + 1], S.cur[i * 3 + 2]); o.headA = D25P[np - 1].a * (1 - k); return np;
  }
  if (S.top < 0 && B.s >= B.d.lane * 0.36 - 1) S.top = t;
  if (fresh && S.vis > 60 && S.hold - B.hold > 0.3 && (B.state === 'rear' || B.state === 'song')) { S.from.set(S.cur); S.bt = t; S.bd = 0.55; } S.hold = B.hold; // told to leave while it still towers: bends down first
  np = d25Pose(B, B.state); if (!np) return 0; S.s = B.s; S.hx = B.ex; S.hy = B.ey; S.ux = B.ux; S.uy = B.uy;
  let a0 = Math.max(0, o.headA - o.len), a1 = Math.min(D25P[np - 1].a, o.headA); if (a1 <= a0) { S.vis = 0; return np; }
  d25At(np, a1, (D25O.j = np - 1, D25O)); // one that would jump anyway (cut short in the middle of an attack)
  if (fresh && S.vis > 60 && t - S.bt > S.bd && Math.hypot(D25O.x - S.cur[D25M * 3], D25O.y - S.cur[D25M * 3 + 1], D25O.h - S.cur[D25M * 3 + 2]) > 300) { S.from.set(S.cur); S.bt = t; S.bd = 0.34; }
  const e = t >= S.bt && S.bd > 0 ? (t - S.bt) / S.bd : 1;
  if (e < 1) { np = d25Mix(np, a0, a1, S.from, B.state === 'down' ? e * e : d25Ease(e)); o.headA = D25P[np - 1].a; o.len = 1e9; a0 = 0; a1 = o.headA; }
  o.e = clamp(e, 0, 1);
  D25O.j = 1; for (let i = 0; i <= D25M; i++) { d25At(np, lerp(a0, a1, i / D25M), D25O); S.cur[i * 3] = D25O.x; S.cur[i * 3 + 1] = D25O.y; S.cur[i * 3 + 2] = D25O.h; }
  S.ct = t; S.vis = a1 - a0; return np;
}
/* fill D25.N with the drawn spine of a surfaced worm, head first: { x, y, h, r, part, v (plate), i, k (nearest hitbox), tx, ty, tz, yaw, pit,
   gl (light in its joint), hal (extra halo), fl (hit flash) } */
function d25Spine(B) {
  const c = D25.C, N = D25.N, dt = B.dead ? B.deadT : -1;
  if (c.B === B && c.t === G.t && c.s === B.s && c.d === dt && c.st === B.state && c.h === B.hold && c.f === B.fall && c.sl === B.slide) return N;
  c.B = B; c.t = G.t; c.s = B.s; c.d = dt; c.st = B.state; c.h = B.hold; c.f = B.fall; c.sl = B.slide; N.length = 0;
  const o = D25G, np = d25Path(B); if (!np) return N;
  const up = coloSurfaced(B), base = groundZ(B.ex, B.ey), rise = B.state === 'arc' ? d25Rise(B) : 0, low = B.state === 'slam' || B.state === 'down' ? clamp(B.fall || 0, 0, 1) ** 4 : 0, end = D25P[np - 1].a, headA = o.headA, len = o.len, hu = o.hu, R = o.R, S = B.d25; let a = headA, first = true, i = 0; D25O.j = np - 1;
  while (a > -60 && N.length < 60) {
    const u = headA - a; if (u >= len) break;
    const left = len - u, part = first ? 'head' : left < 150 ? 'tail' : 'seg', jit = 1 + 0.045 * Math.sin(i * 2.7 + 1);
    let r = (o.neck + (o.base - o.neck) * d25Ease(u / o.grow)) * jit; if (len < 1e8) r *= 1 - (1 - D25.TAIL_U) * Math.pow(clamp(u / len, 0, 1), 2.2);
    if (first) r = hu;
    if (a <= end && a >= 0) {
      const q = d25At(np, a, D25O), n = d25Node(N.length); N.push(n);
      n.x = q.x; n.y = q.y; n.h = base + q.h; n.b = rise ? base + rise * clamp(((n.x - B.ex) * B.ux + (n.y - B.ey) * B.uy) / B.d.lane, 0, 1) : low ? lerp(base, groundZ(n.x, n.y), low) : base; n.r = r; n.part = part; n.i = i; n.v = part === 'seg' ? D25.VAR[i % D25.VAR.length] : 0; n.k = -1; n.kd = 1e9; n.tx = q.tx; n.ty = q.ty; n.tz = q.tz; n.gl = 0; n.hal = 0; n.fl = 0; n.br = false; n.u = headA > 0 ? u / headA : 0;
    }
    a -= first ? hu * 1.42 + o.neck * 0.35 : r * D25.SP; first = false; i++;
    if (part === 'tail') break;
  }
  if (!N.length) return N;
  const H = N[0]; B.d25j = o.jaw;
  if (H.part === 'head' && up) d25Aim(B, H, R, o);
  if (B.dead) d25Fall(B, N);
  const lie = B.state === 'down' && (B.fall || 0) >= 0.6;
  // plates carry the state of the hitboxes beside them
  if (up) for (const p of B.parts) { if (p.under && !B.dead) continue; const hh = d25HitZ(p); let best = null, bd = 1e9; for (const n of N) { const e = Math.hypot(n.x - p.gx, n.y - p.gy, n.h - hh) - n.r; if (e < bd) { bd = e; best = n; } if (p.flash > 0 && e < 40) n.fl = Math.max(n.fl, p.flash / 0.08); }
    if (best && p.flash > 0) best.fl = Math.max(best.fl, p.flash / 0.08);
    if (best && p.hs && !B.dead) { const o = hitOff(p); best.x += o.x; best.y += o.y; } // the plate that was hit gives (04n-hits)
    if (best && p.role === 'seg' && bd < best.kd) { best.kd = bd; best.k = p.k; }
    if (best && p.role === 'head' && best.part === 'seg' && R && R.l < 0.5 && R.k >= 1 && !B.dead) { best.v = 2; best.gl = 1; } // the wound where the mouth's hitbox is
    if (p.role === 'seg' && B.broke && B.broke[p.k]) { let q = null, qd = 1e9; for (const n of N) if (n.part === 'seg') { const e = Math.hypot(n.x - p.gx, n.y - p.gy, n.h - hh) - (S.br[p.k] === n.i ? 26 : 0); if (e < qd) { qd = e; q = n; } } if (q) { S.br[p.k] = q.i; q.br = true; q.v = 2; } } }
  if (up && B.broke && B.brkN && !B.dead) for (const p of B.parts) if (p.k && B.broke[p.k] && (p.under || N.length > 13)) { const n = N[2 + Math.round((p.k - 1) / (B.d.segs - 1) * (N.length - 1) * 0.6)]; if (n && n.part === 'seg' && n.k < 0) { n.br = true; n.v = 2; } } // standing tall, its hitboxes crowd at the foot: the wounds are torn open up the trunk too, and d25Bullet counts a hit there // a cracked plate stays a wound; it keeps to one plate while the body slides past its hitbox
  if (S.tr && S.tr.flash > 0) for (const n of N) if (n.i === S.tr.ni) n.fl = 1; // a shot at the trunk above the hitboxes (d25Bullet)
  // headings: a frame carried up from the ground, so the back of the worm doesn't flip where the spine passes the vertical
  const beat = B.sing && !B.dead ? d25Beat(B) : -1, hurt = !B.dead && B.hp < B.max * 0.334; let rx = B.ux, ry = B.uy;
  for (let j = N.length - 1; j >= 0; j--) { const n = N[j]; let cx = n.tx + rx * 0.4, cy = n.ty + ry * 0.4, cl = Math.hypot(cx, cy); if (cl > 0.05) { rx = cx / cl; ry = cy / cl; }
    if (n.part === 'head') { cl = Math.hypot(n.tx, n.ty); if (cl > 0.1) { rx = n.tx / cl; ry = n.ty / cl; } }
    n.yaw = Math.atan2(ry, rx); n.pit = Math.atan2(n.tz, Math.max(0.02, n.tx * rx + n.ty * ry));
    if (B.dead) continue;
    if (n.gl < 1) n.gl = n.part === 'head' ? 1 : n.k > 0 ? 0.25 + 0.75 * clamp((coloGlow(B, n.k) - 0.4) / 0.5, 0, 1) : 0.3 + 0.25 * coloGlow(B, n.i * 1.6);
    if (n.part === 'head') continue;
    if (hurt) n.gl = Math.max(n.gl, 0.42 + 0.16 * Math.sin(B.t * 11 + n.i * 2.3)); // it bleeds light
    if (lie || B.stag > 0) { n.gl = Math.max(n.gl, 0.8 + 0.2 * Math.sin(B.t * 6 - n.i * 0.8)); if (n.v === 0 && n.i % 2) n.v = 1; n.hal = Math.max(n.hal, 0.26 + 0.1 * Math.sin(B.t * 6 - n.i * 0.8)); } // open from end to end, plates dented
    if (B.sing) { n.gl = Math.max(n.gl, 0.62); if (beat >= 0) { const e = (beat - n.u) / 0.075, b = Math.exp(-e * e); n.gl = Math.min(1, n.gl + b); n.hal = b * 1.25; } } // the note runs down the body into the ground
    if (n.br) { n.gl = 1; n.hal = Math.max(n.hal, 0.62 + 0.16 * Math.sin(B.t * 17 + n.i) + 0.08 * Math.sin(B.t * 41)); } }
  const bb = c.bb; bb[0] = bb[2] = 1e9; bb[1] = bb[3] = -1e9; for (const n of N) { const y = d25SY(n.y, n.h); bb[0] = Math.min(bb[0], n.x - n.r); bb[1] = Math.max(bb[1], n.x + n.r); bb[2] = Math.min(bb[2], y - n.r); bb[3] = Math.max(bb[3], y + n.r); }
  return N;
}
/* the song's light: where along the body it is now, 0 at the mouth, 1 at the ground (it gets there as the ring leaves), -1 between beats */
function d25Beat(B) {
  let q = -1, any = false; for (const z of BOSS_Z) if (z.own === B && z.k === 'wave') { any = true; const a = 1 + (z.t - z.tell) / 0.6; if (a > -0.1 && a < 1.15) q = Math.max(q, a); }
  return any ? q : (G.t * 0.77 % 1) * 1.5 - 0.1;
}
function d25Node(i) { const S = d25Node.p || (d25Node.p = []); return S[i] || (S[i] = {}); }
/* the head's own heading. Rearing it tracks the soldier and leans to the camera, throws itself back to roar or sing, and hangs with its mouth on
   its hitbox when it looms; as the maw it gapes at the sky (and at us); before a slam it is thrown back, then rides the fall down */
function d25Aim(B, H, R, o) {
  const p = G.player, dx = p.x - H.x, dy = p.y - H.y, l = Math.hypot(dx, dy) || 1, nod = Math.sin(B.t * 2.1) * 0.07, S = B.d25; let wx, wy, wz, t = 0.16, m = 0;
  if (B.dead) return;
  if (R) {
    const sg = S.sg || 0;
    wx = dx / l * 0.55; wy = dy / l * 0.55 + 0.62; wz = -0.30 + 0.72 * R.roar + nod;
    wx += (-B.ux * 0.3 + 0.12 * Math.sin(B.t * 23) - wx) * sg; wy += (0.5 - wy) * sg; wz += (0.95 + nod - wz) * sg; // singing at the sky
    wx += (B.ux * 0.75 + dx / l * 0.25 - wx) * R.l; wy += (B.uy * 0.45 + dy / l * 0.2 + 0.62 - wy) * R.l; wz += (-0.12 + nod - wz) * R.l;
    t = R.k < 1 ? 1 - R.k * 0.8 : 0.16; // follows the spine while it shoots up
    m = R.l * o.e;
  } else if (o.maw) { wx = Math.cos(B.t * 1.5) * 0.12; wy = 0.42 + Math.sin(B.t * 1.9) * 0.08; wz = 0.9; t = 0; m = B.s > 95 ? 1 : 0; }
  else if (B.state === 'slam' && !(B.fall > 0.45)) { const w = d25Slam(B).wind; wx = B.ux * 0.6 + dx / l * 0.2 - B.ux * w * 0.7; wy = B.uy * 0.5 + dy / l * 0.2 + 0.45; wz = 0.1 + 0.75 * w; t = Math.max(B.s < B.d.lane * 0.36 ? 0.8 : 0.16, clamp((B.fall || 0) / 0.45, 0, 1)); }
  else return; // it lies along its spine
  const q = R ? R.q : 0; wx = wx * (1 - t) + H.tx * t; wy = wy * (1 - t) + H.ty * t; wz = wz * (1 - t) + H.tz * t;
  if (q) wz *= 1 - q * 0.6;
  const n = Math.hypot(wx, wy, wz) || 1; H.tx = wx / n; H.ty = wy / n; H.tz = wz / n;
  if (m > 0) { const a = B.head, k = o.hu * 0.72, hz = d25HitZ(a) + (R ? R.slam * 0.5 : 0); // mouth (0.72 units ahead of the skull's centre) on the hitbox
    H.x += (a.gx - H.tx * k - H.x) * m; H.y += (a.gy - H.ty * k - H.y) * m; H.h += (hz - H.tz * k - H.h) * m; }
}
/* the dead worm. First it convulses where it is while the light bursts out of it joint by joint, from the ground up; then a standing one keels
   over along its attack, an arch drops, and one that lies there arches up once more and goes still */
function d25Fall(B, N) {
  const T = B.deadT, cv = clamp(T / 0.12, 0, 1) * clamp((D25_CON + 0.25 - T) / 0.4, 0, 1), ff = T - D25_CON;
  let top = 0; for (const n of N) top = Math.max(top, n.h - n.b);
  const up = B.state === 'arc' ? false : top > 200, lay = !up && top < 200, nN = N.length;
  for (let i = 0; i < nN; i++) { const n = N[i], g = clamp((n.h - n.b) / Math.max(1, top), 0, 1), w = up ? g * g * 70 : 26;
    if (cv > 0) { const a = Math.sin(T * 27 - i * 0.8) * w * cv, b = Math.sin(T * 19 + i * 1.1) * w * 0.4 * cv; n.x += -B.uy * a + B.ux * b; n.y += B.ux * a + B.uy * b; if (lay) { const e = Math.pow(Math.max(0, Math.sin(T * 6.5 - i * 0.45)), 2) * 105 * cv * clamp((nN - i) / 3, 0, 1); n.h += e; n.tz += Math.cos(T * 6.5 - i * 0.45) * 0.4 * cv; } else n.tz += Math.sin(T * 23 + i) * 0.16 * cv; n.tx += -B.uy * Math.cos(T * 27 - i * 0.8) * 0.22 * cv; n.ty += B.ux * Math.cos(T * 27 - i * 0.8) * 0.22 * cv; }
    const tb = d25BurstT(i, nN), e = T - tb; n.gl = e < 0 ? 0.35 : Math.max(0.12, Math.exp(-e * 1.1)); n.hal = e < 0 ? 0 : Math.exp(-e * 2.6); if (n.part === 'seg' && e > 0 && i % 3 === 0) n.v = 2; }
  if (ff > 0) { const f = Math.pow(clamp(ff / D25_DROP, 0, 1), 2.4), a = f * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a), bn = Math.max(0, ff - D25_DROP), bo = Math.exp(-6 * bn) * Math.abs(Math.sin(bn * 11)) * 26 * (f >= 1 ? 1 : 0);
    if (!lay) for (let i = 0; i < nN; i++) { const n = N[i], h = Math.max(0, n.h - n.b), fw = (n.x - B.ex) * B.ux + (n.y - B.ey) * B.uy, rest = n.r * 0.62 + bo * Math.sin(i);
      if (up) { const nf = fw * (1 - f * 0.35) + h * sa * 0.62, nh = Math.max(rest * f, h * ca); n.x += B.ux * (nf - fw); n.y += B.uy * (nf - fw) + (h * sa * 0.05) * Math.sin(i * 0.5); n.b += (groundZ(n.x, n.y) - n.b) * f; n.h = n.b + nh; // it comes to rest on whatever ground is there
        const tz = n.tz * ca, tf = Math.max(0.2, 1 - ca); n.tx = n.tx * ca + B.ux * tf; n.ty = n.ty * ca + B.uy * tf; n.tz = tz; }
      else { n.b += (groundZ(n.x, n.y) - n.b) * f; n.h = n.b + Math.max(rest * f, h * (1 - f)); n.tz *= 1 - f; } } }
  for (const n of N) { const l = Math.hypot(n.tx, n.ty, n.tz) || 1; n.tx /= l; n.ty /= l; n.tz /= l; }
  B.d25j = T < D25_CON ? 1 : clamp(1 - (T - D25_CON) * 0.5, 0.55, 1);
}
function d25BurstT(i, n) { return 0.12 + (1 - i / Math.max(1, n - 1)) * (D25_CON - 0.15); } // when plate i of n bursts open
/* framing hint for the director: a ground point of the surfaced body and the height of its top above that ground. The hole itself is always framed
   too, so a worm that lies or falls along its lane hands over its far end instead of its middle */
function d25Frame(B, out) {
  if (!is25d() || !B || B.kind !== 'worm' || !coloSurfaced(B)) return false;
  const N = d25Spine(B); if (!N.length) return false;
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, top = 0;
  for (const n of N) { x0 = Math.min(x0, n.x); x1 = Math.max(x1, n.x); y0 = Math.min(y0, n.y); y1 = Math.max(y1, n.y); top = Math.max(top, n.h + n.r * (n.part === 'head' ? 2 : 1.1)); }
  if (top - groundZ(B.ex, B.ey) < 420 && B.state !== 'arc' && B.state !== 'maw') { out.x = N[0].x; out.y = N[0].y; } else { out.x = (x0 + x1) / 2; out.y = (y0 + y1) / 2; }
  out.top = top - groundZ(out.x, out.y); return true;
}

/* ---------- shots ---------- */
/* The body on screen is much wider and taller than the hitboxes of 04i, so in 2.5D a bullet is tested against what is drawn (from bulletAlienAt,
   04-entities; the loop there skips the worm's parts, which carry a.wide). What it touches first decides that it hit; what it hit is
   - the head or an open joint, when the line of the shot passes through that one's hitbox (the brackets of d25Marks) within the body, or it met the head;
   - else the plate of the nearest joint, or "trunk" (B.d25.tr, armour of a plate): the tower above the hitboxes.
   From in front, touching means on screen; a soldier behind the body, or under a part that hangs over him, only hits what stands on the ground before him.
   a.wide is also the radius blasts and beams use (explode, w2Beam). a.r stays what it was: that is what coloSmash crushes with. */
const D25_WIDE = { head: 46, seg: 56 };
function d25Weak(B, a) { return coloArmour(a, 1, 0)[2] === 'crit'; }
function d25Bullet(b, x, y) {
  for (const B of G.colossi) {
    if (B.kind !== 'worm' || B.dead || !coloSurfaced(B) || (b.pierce && b.hits.filter(a => a.colo === B).length > 1)) continue; // a piercing round wounds it twice at most
    let hit = null, node = null, bd = 1; const z0 = groundZ(x, y) + V25.AIM_Z;
    for (const a of B.parts) { if (a.under || a.hp <= 0) continue; const e = Math.sqrt(d2(x, y, a.x, a.y)) / (a.r + 3); if (e < bd) { bd = e; hit = a; } }
    const N = d25Ready() ? d25Spine(B) : null, bb = D25.C.bb, sy = d25SY(y, z0);
    if (N && N.length && x > bb[0] && x < bb[1] && sy > bb[2] && sy < bb[3]) { const p = G.player, mine = b.from === 0, py = d25SY(p.y, z0); bd = 0.92;
      for (const n of N) { const lo = n.h - z0 < n.r * 1.5, behind = mine && p.y < n.y - n.r * 0.3; if (mine ? !lo && (behind || Math.hypot(p.x - n.x, py - d25SY(n.y, n.h)) < n.r + 30) : !(n.k > 0)) continue; // (not on a part high above that hangs over the gun itself)
        const e = (behind ? Math.hypot(x - n.x, y - n.y) : Math.hypot(x - n.x, sy - d25SY(n.y, n.h))) / n.r; if (e < bd) { bd = e; node = n; } } }
    if (!hit && !node) continue;
    const v = Math.hypot(b.vx, b.vy) || 1, ux = b.vx / v, uy = b.vy / v, reach = node ? node.r * 2 : 30; let weak = null, wt = reach;
    for (const a of B.parts) { if (a.under || a.hp <= 0) continue; const ax = a.x - x, ay = a.y - y, t = ax * ux + ay * uy; if (t < -a.r || t > wt || Math.abs(ax * uy - ay * ux) > a.r + 4 || !d25Weak(B, a)) continue; wt = t; weak = a; }
    let a = weak || (node && node.part === 'head' ? B.head : hit);
    if (!a && node.k > 0) { a = B.parts[node.k]; if (a.under || (d25Weak(B, a) && !node.br)) a = null; }
    if (!a && (B.state === 'down' || B.stag > 0)) { let e = 1e9; for (const q of B.parts) { if (q.under || q.hp <= 0) continue; const f = d2(q.gx, q.gy, node.x, node.y); if (f < e) { e = f; a = q; } } } // it lies open from end to end: no plate stops a shot
    if (!a) { const S = d25Mem(B); a = S.tr || (S.tr = { type: 'colo_seg', role: 'trunk', d: COLO_PD.seg, colo: B, r: 40, hp: 1e9, max: 1e9, ang: 0, flash: 0, emerge: 0, k: 0, x, y, gx: x, gy: y, h: 0, ni: 0 }); a.br = !!node.br; a.lit = !!B.sing; a.x = a.gx = x + ux * 24; a.y = a.gy = y + uy * 24; a.ni = node.i; }
    if (!b.pierce) { if (b.blast && node) { b.x = x + ux * node.r * 0.7; b.y = y + uy * node.r * 0.7; } return a; } // a rocket goes off inside the body, not in the soldier's face
    if (!b.hits.includes(a)) { b.hits.push(a); const hk = damageAlien(a, b.dmg, b.vx * 0.3, b.vy * 0.3, false, b.pen); if (b.from === 0) { if (b.hits.length === 1) G.hits++; G.hitMark.t = 0.18; G.hitMark.kill = B.dead; G.hitMark.kind = hk; } }
  }
  return null;
}

/* ---------- sprites ---------- */
/* D25S = the cell for a node: row, column, cell px, world size, and the few degrees between the cell's heading and the real one on screen */
const D25S = { P: null, r: 0, c: 0, C: 1, S: 1, rot: 0, off: 0 };
function d25Cell(n) {
  const P = D25L.parts[n.part], ny = D25L.yaws, pit = P.pitches, pd = n.pit * 180 / Math.PI; let r = 0, bd = 1e9;
  for (let i = 0; i < pit.length; i++) { const e = Math.abs(pit[i] - pd); if (e < bd) { bd = e; r = i; } }
  let c = Math.round(n.yaw / TAU * ny) % ny; if (c < 0) c += ny;
  const y0 = c / ny * TAU, p0 = pit[r] * Math.PI / 180, ax = Math.cos(p0) * Math.cos(y0), ay = d25SY(Math.cos(p0) * Math.sin(y0), Math.sin(p0));
  const bx = Math.cos(n.pit) * Math.cos(n.yaw), by = d25SY(Math.cos(n.pit) * Math.sin(n.yaw), Math.sin(n.pit)), m = Math.min(Math.hypot(ax, ay), Math.hypot(bx, by));
  D25S.P = P; D25S.r = r; D25S.c = c; D25S.C = P.c; D25S.S = P.span * n.r; D25S.off = P.half * n.r; D25S.rot = clamp(angDiff(Math.atan2(ay, ax), Math.atan2(by, bx)), -0.4, 0.4) * clamp((m - 0.12) / 0.3, 0, 1);
  return D25S;
}
function d25OnScreen(n) { const R = n.r * 3 * SCALE, x = w2sx(n.x), y = w2sy(n.y, n.h); return x > -R && x < VW + R && y > -R && y < VH + R; }
function d25File(n, open) { return n.part === 'head' ? 'd25-head-' + (open ? 1 : 0) : n.part === 'tail' ? 'd25-tail' : 'd25-seg-' + n.v; }
/* draws the piece of cell s from any layer of its sheet (tools/bake/d25-pack.py cuts and packs them: D25L parts[].at). The sheet is told by its proportions, the layer's scale by its width */
function d25Blit(g, im, s) {
  const w = im.naturalWidth || im.width, h = im.naturalHeight || im.height, at = s.P.at; let T = at[0]; for (const t of at) if (t[0] * h === t[1] * w) { T = t; break; }
  const k = w / T[0], u = s.S / s.C, i = 2 + (s.r * D25L.yaws + s.c) * 6; g.drawImage(im, T[i] * k, T[i + 1] * k, T[i + 2] * k, T[i + 3] * k, T[i + 4] * u - s.S / 2, T[i + 5] * u - s.S / 2, T[i + 2] * u, T[i + 3] * u);
}
/* a blue silhouette of an atlas: added over the normal/height buffer it raises a sprite's height by a constant (GPU only) */
function d25Sil(nh) { let s = D25.sil.get(nh); if (s && s.ep === LIT25.ep) return s; if (s) s.destroy(); s = GLX.surface(nh.width, nh.height); s.ep = LIT25.ep; const g = s.getContext('2d'); g.clearRect(0, 0, s.width, s.height); g.drawImage(nh, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#0000ff'; g.fillRect(0, 0, s.width, s.height); D25.sil.set(nh, s); return s; }
function d25DrawNode(n, B) { // called by the depth queue, inside the squashed world frame
  const g = ctx, s = d25Cell(n), cut = B.d25cut && n.h - n.b < n.r * 1.25 && Math.hypot(n.x - n.hx, n.y - n.hy) < D25.HOLE * 0.6; let al = n.al;
  g.save();
  if (cut) { const hx = n.hx, hy = n.hy, R = D25.HOLE; g.beginPath(); g.moveTo(hx - 900, hy - 2600); g.lineTo(hx + 900, hy - 2600); g.lineTo(hx + 900, hy); g.lineTo(hx + R, hy); g.arc(hx, hy, R, 0, Math.PI); g.lineTo(hx - 900, hy); g.closePath(); g.clip(); } // only what is above the lip of the hole
  v25Up(g, n.x, n.y, n.h); if (s.rot) g.rotate(s.rot);
  const j = n.part === 'head' ? B.d25j : 0, op = n.part === 'head' ? d25Ease((j - 0.12) / 0.5) : 0;
  const lay = (file, a) => { const im = pimg(file); if (!im || a < 0.01) return; g.globalAlpha = a; d25Blit(g, im, s, 1);
    if (n.fl > 0 && !B.dead) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.55 * a * Math.min(1, n.fl); d25Blit(g, im, s, 1); g.globalCompositeOperation = 'source-over'; }
    if (a > 0.6 && d25Lit()) { const nn = pimg(file + '-n'), hh = pimg(file + '-h'), lc = nn && hh && lit25Ctx(g); if (lc) { const nh = lit25Atlas(im, nn, hh, s.off * 2); if (nh) { const up = clamp((n.h - s.off - n.b) / LIT25.HMAX, 0, 1), k = nh.width / (im.naturalWidth || im.width);
      lc.globalAlpha = 1; lc.globalCompositeOperation = 'source-over'; d25Blit(lc, nh, s, k); if (up > 0.004) { lc.globalCompositeOperation = 'lighter'; lc.globalAlpha = up; d25Blit(lc, d25Sil(nh), s, k); lc.globalCompositeOperation = 'source-over'; lc.globalAlpha = 1; } } } } };
  if (n.part === 'head') { lay('d25-head-0', al * clamp((0.95 - op) * 4, 0, 1)); lay('d25-head-1', al * op); } else { lay(d25File(n), al); if (n.hal > 0.03 && al > 0.1) { const im = pimg(d25File(n) + '-g'), q = n.r * (1.5 + 0.5 * n.hal); g.globalCompositeOperation = 'lighter'; if (im) { g.globalAlpha = Math.min(1, n.hal * 1.3) * al; d25Blit(g, im, s, (im.naturalWidth || im.width) / (s.C * D25L.yaws)); } g.globalAlpha = 0.62 * Math.min(1, n.hal) * al; g.drawImage(lightSprite('255,120,40'), -q, -q, q * 2, q * 2); g.globalCompositeOperation = 'source-over'; } }
  g.restore();
}
/* the wound in a cracked plate, always on the side we see: a torn split with side cracks, black at the lips, molten inside */
const D25_GASH = [0, 1, 2].map(v => { const rnd = mulberry32(900 + v), L = []; const ray = (x, y, a, len, w) => { const n = 6, q = []; for (let i = 0; i <= n; i++) { q.push(x, y, a, w * Math.pow(1 - i / n, 0.7) * (0.7 + 0.6 * rnd())); a += (i & 1 ? 1 : -1) * (0.25 + rnd() * 0.5); x += Math.cos(a) * len / n; y += Math.sin(a) * len / n; if (w > 0.1 && (i === 2 || i === 4)) ray(x, y, a + (i === 2 ? 1 : -1) * (0.7 + rnd() * 0.5), len * 0.45, w * 0.45); } L.push(q); }; const a = 0.5 + v * 0.9; ray(0, 0, a, 0.72, 0.15); ray(0, 0, a + Math.PI, 0.66, 0.15); return L; });
function d25Wound(n, B) { const g = ctx; if (B.dead || n.al < 0.05) return; g.save(); v25Up(g, n.x, n.y, n.h); const q = n.r * 1.25; g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.5 * Math.min(1, n.hal) * n.al; g.drawImage(lightSprite('255,120,40'), -q, -q, q * 2, q * 2); g.globalCompositeOperation = 'source-over'; d25Gash(g, n, n.al); g.restore(); }
function d25Gash(g, n, al) { const S = D25_GASH[(n.i + 7) % 3], k = n.r * 0.95, ht = 0.8 + 0.2 * Math.sin(G.t * 17 + n.i);
  g.save(); g.scale(k, k); g.globalAlpha = al; g.fillStyle = 'rgba(16,5,2,.88)'; d25CrackPath(g, S, 1.55, 0, 0); g.fill(); g.fillStyle = '#e2560f'; d25CrackPath(g, S, 1, 0, 0); g.fill(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = al * ht; g.fillStyle = '#ffb040'; d25CrackPath(g, S, 0.5, 0, 0); g.fill(); g.restore(); g.globalCompositeOperation = 'source-over'; }
/* put the body into the depth queue: far to near along the view, keys never smaller than the ground they stand on */
function d25Queue(B, N) {
  const S = d25Queue.s || (d25Queue.s = []); S.length = 0;
  const p = G.player, hid = !p.dead && p.dropT <= 0, py = d25SY(p.y, 16), fa = B.dead ? clamp((D25_KEEP - B.deadT) / 6, 0, 1) : 1;
  B.d25cut = !B.dead;
  for (const n of N) { n.dk = n.y * V25.KZ + n.h * V25.KY; S.push(n); }
  if (N.length > 1 && N[0].part === 'head') { const a = N[0], b = N[1], f = a.ty * V25.KZ + a.tz * V25.KY; a.dk = f > -0.15 ? Math.max(a.dk, b.dk + 0.01) : Math.min(a.dk, b.dk - 0.01); } // over its neck when it faces us, behind it when it looks away
  S.sort((a, b) => a.dk - b.dk);
  let key = -1e9, w1 = null, w2 = null; const L = B.d.lane;
  for (const n of S) { key = Math.max(key + 0.001, n.y + (n.h - n.b < n.r * 1.4 ? n.r * 0.35 : 0)); if (!d25OnScreen(n)) continue;
    const far = B.state === 'arc' && (n.x - B.ex) * B.ux + (n.y - B.ey) * B.uy > L / 2; n.hx = B.ex + (far ? B.ux * L : 0); n.hy = B.ey + (far ? B.uy * L : 0);
    n.al = fa; if (hid && D25.occ > 0.01 && key > p.y) { const e = Math.hypot(n.x - p.x, d25SY(n.y, n.h) - py) / n.r; n.al = fa * (1 - D25.occ * (1 - 0.28 - 0.72 * d25Ease((e - 0.9) / 1.0))); }
    V25Q.add(key, d25DrawNode, n, B); if (w1) V25Q.add(key + 0.0004, d25Wound, w1, B); w1 = w2; w2 = n.br ? n : null; } // a wound shows over the next plate, which overlaps its own
  if (w1) V25Q.add(key + 0.0005, d25Wound, w1, B); if (w2) V25Q.add(key + 0.0006, d25Wound, w2, B);
}

/* ---------- rock: chunk sprites (small ray-cast polyhedra lit by the 2.5D sun), used by rims, the mound and flying debris ---------- */
function d25Chunks() {
  const pal = G.world.pal; if (D25.chunk && D25.chunkP === pal) return D25.chunk;
  D25.chunkP = pal; const C = 72, n = 10, cv = document.createElement('canvas'); cv.width = C * n; cv.height = C * 6; const g = cv.getContext('2d'), im = g.createImageData(cv.width, cv.height), rnd = mulberry32(771), rgb = hexRgb(pal.pebble || '#3a3028'), dirt = pal.deco === 'frost' ? earth25().clod : hexRgb(pal.dirt || '#5a4632'); // frost: slabs of ice and packed snow
  const V = [0, V25.KZ, V25.KY], U = [0, -V25.KY, V25.KZ], S = V25.SUN;
  for (let q = 0; q < n * 2; q++) { const O = [0.5, 0.8, 1.2]; const slab = q >= n, F = []; for (let i = 0; i < 15; i++) { const z = rnd() * 2 - 1, a = rnd() * TAU, s = Math.sqrt(1 - z * z); F.push([s * Math.cos(a), s * Math.sin(a), z, 0.62 + rnd() * 0.22, 0.86 + rnd() * 0.28]); }
    if (slab) { const a = rnd() * TAU, t = 0.35 + rnd() * 0.5, m = [Math.sin(t) * Math.cos(a), Math.sin(t) * Math.sin(a), Math.cos(t)]; F.push([m[0], m[1], m[2], 0.30, 1.05], [-m[0], -m[1], -m[2], 0.30, 0.9]); }
    for (let y = 0; y < C; y++) for (let x = 0; x < C; x++) { const sx = (x + 0.5) / C * 2 - 1, sy = 1 - (y + 0.5) / C * 2; let t0 = -9, t1 = 9, f = null, e2 = -9;
      const o = [sx, sy * U[1], sy * U[2]]; for (const p of F) { const dn = -(p[1] * V[1] + p[2] * V[2]), d0 = p[3] - (p[0] * o[0] + p[1] * o[1] + p[2] * o[2]); // ray o - V t
        if (Math.abs(dn) < 1e-6) { if (d0 < 0) t0 = 99; continue; } const t = d0 / dn; if (dn < 0) { if (t > t0) { e2 = t0; t0 = t; f = p; } else if (t > e2) e2 = t; } else if (t < t1) t1 = t; }
      if (t0 >= t1 || !f) continue; const l = Math.max(0, f[0] * S[0] + f[1] * S[1] + f[2] * S[2]), gr = 0.8 + 0.4 * rnd(), ed = t0 - e2 < 0.05 ? 1.35 : 1, k = (0.34 + 1.25 * l) * f[4] * gr * ed, m = slab ? 0.55 : 0.25, aa = clamp((t1 - t0) * 9, 0, 1);
      for (let b = 0; b < 3; b++) { const i = ((q >= n ? C : 0) + b * C * 2 + y) * cv.width * 4 + ((q % n) * C + x) * 4; for (let c = 0; c < 3; c++) im.data[i + c] = clamp((rgb[c] * (1 - m) + dirt[c] * m) * k * O[b] + 3, 0, 255); im.data[i + 3] = 255 * aa; } } } // three bands of light: shaded, plain, sunlit
  g.putImageData(im, 0, 0); D25.chunkC = C; D25.chunkN = n; return (D25.chunk = cv);
}
function d25Chunk(q) { const g = ctx, C = D25.chunkC; g.save(); v25Up(g, q.x, q.y, q.h); if (q.a) g.rotate(q.a); const i = q.v % D25.chunkN, r = (q.v >= D25.chunkN ? C : 0) + (q.b === undefined ? 1 : q.b) * C * 2; if (q.al !== undefined && q.al < 1) g.globalAlpha = q.al; g.drawImage(D25.chunk, i * C, r, C, C, -q.s, -q.s, q.s * 2, q.s * 2); g.restore(); }
const D25K = { n: 0, L: [] }; // this frame's queued chunks (reused objects)
function d25AddChunk(x, y, h, s, v, a, key, al, b) { let q = D25K.L[D25K.n]; if (!q) q = D25K.L[D25K.n] = {}; D25K.n++; q.x = x; q.y = y; q.h = h; q.s = s; q.v = v; q.a = a; q.al = al; q.b = b; V25Q.add(key === undefined ? y : key, d25Chunk, q); }

/* ---------- ground layer: mound, holes, cracks, the long shadow ---------- */
function d25Ground(B, vis) {
  if (!is25d()) return false;
  if (!d25Ready()) return false;
  D25K.n = 0; d25Chunks(); d25Warm(); d25DrawCracks(vis); if (!D25.pit || D25.pitP !== G.world.pal) d25PitArt();
  for (const h of D25.HL) if (vis(h.x, h.y, 320)) d25Hole(h);
  d25DebrisShade(vis);
  if (!coloSurfaced(B) && !B.dead && !(B.state === 'tell' && B.mode === 'maw') && vis(B.x, B.y, 260)) d25Mound(B);
  if (B.dead && B.deadT >= D25_KEEP) return true;
  const N = d25Spine(B), g = ctx;
  if (N.length) { // the sun's shadow: wide and faint, then the core; one path each, so it never darkens where it crosses itself
    const fa = B.dead ? clamp((D25_KEEP - B.deadT) / 6, 0, 1) : 1; g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
    let w = 0; for (const n of N) w += n.r / N.length;
    for (let pass = 0; pass < 2; pass++) { g.strokeStyle = 'rgba(6,4,4,' + ((pass ? 0.30 : 0.16) * fa).toFixed(3) + ')'; g.lineWidth = w * (pass ? 1.6 : 2.2); g.beginPath();
      N.forEach((n, i) => { const h = n.h - n.b, x = n.x + h * D25.SX, y = n.y + h * D25.SY; if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke(); }
    if (N[0].part === 'head') { const n = N[0], h = n.h - n.b; g.fillStyle = 'rgba(6,4,4,' + (0.24 * fa).toFixed(3) + ')'; g.beginPath(); g.arc(n.x + h * D25.SX, n.y + h * D25.SY, n.r * 1.7, 0, TAU); g.fill(); }
    g.restore(); d25Queue(B, N);
  }
  return true;
}
/* upload the big sheets one a frame while it still sleeps or digs, so the first eruption doesn't hitch */
function d25Warm() { if (!ctx.gl || D25.warm >= D25.files.length * 2) return; const f = D25.files[D25.warm >> 1] + (D25.warm & 1 ? '-g' : ''), im = pimg(f); if (im) { GLX.warm(im); D25.warm++; } }
/* the holes torn into the ground: D25.HL = { x, y, on (the body is moving through it), t (last use), pit (0..1: the sunken bowl of the maw), a (alpha while it
   caves in again) }. Kept by d25HolesTick, so a hole is still there after the worm has gone under. */
const D25_HOLD = 6, D25_CAVE = 4; // seconds a hole stays open after its last use, and how long it takes to fill in
function d25HoleAt(x, y) { for (const h of D25.HL) if (Math.abs(h.x - x) + Math.abs(h.y - y) < 12) return h; const h = { x, y, on: false, t: G.t, pit: 0, a: 1 }; D25.HL.push(h); if (D25.HL.length > 6) D25.HL.shift(); return h; }
function d25HolesTick(B) {
  const L = D25.HL, S = B.d25; for (let i = L.length - 1; i >= 0; i--) { const h = L[i]; h.on = false; h.a = clamp(1 - (G.t - h.t - D25_HOLD) / D25_CAVE, 0, 1); if (h.a <= 0 || h.t > G.t + 1) L.splice(i, 1); }
  const use = (x, y, on) => { const h = d25HoleAt(x, y); h.t = G.t; h.a = 1; h.on = on; return h; };
  if (B.state === 'tell' && B.mode === 'maw') { const h = use(B.ex, B.ey, true); h.pit = d25Ease(clamp((1 - B.stT / B.tellMax) * 1.25, 0, 1)); return; }
  if (S && S.ex && !B.dead) { const e = S.ex, far = e.arc ? B.d.lane : 0; use(e.ex + e.ux * far, e.ey + e.uy * far, true); }
  if (!coloSurfaced(B) || (B.dead && B.deadT > D25_KEEP)) return;
  const l = B.d.lane, still = B.state === 'down' && B.fall >= 1 && !(B.slide > 0) || (B.state === 'song' && B.s >= l * 0.36);
  if (B.state === 'arc') { if (B.s < l || B.dead) use(B.ex, B.ey, !B.dead); if (B.s >= l * 0.93) use(B.ex + B.ux * l, B.ey + B.uy * l, !B.dead); }
  else use(B.ex, B.ey, !B.dead && !still);
}
function d25Hole(h) {
  const g = ctx, R = D25.HOLE * (0.8 + 0.2 * h.a), x = h.x, y = h.y; g.save(); g.globalAlpha = h.a;
  if (h.pit > 0) d25Pit(h);
  const dk = h.pit > 0.05 ? clamp((h.pit - 0.35) / 0.5, 0, 1) : 1; let gr;
  if (dk > 0) { g.globalAlpha = h.a * dk;
    if (!(h.pit > 0)) { gr = g.createRadialGradient(x, y, R * 0.7, x, y, R * 2.1); gr.addColorStop(0, 'rgba(10,6,4,.75)'); gr.addColorStop(0.35, 'rgba(18,12,9,.45)'); gr.addColorStop(1, 'rgba(18,12,9,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, R * 2.1, 0, TAU); g.fill(); } // churned ground
    gr = g.createRadialGradient(x, y - R * 0.1, R * 0.2, x, y, R); gr.addColorStop(0, h.on ? '#3a1206' : '#070403'); gr.addColorStop(0.6, h.on ? '#1a0904' : '#080504'); gr.addColorStop(1, '#0c0806'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, R * (h.pit > 0 ? 0.55 + 0.45 * dk : 1), 0, TAU); g.fill(); }
  g.restore();
  const jt = h.on ? G.t * 13 : 0, z = groundZ(x, y), sd = Math.round(x * 7 + y * 13) & 1023, pit = h.pit > 0;
  for (let ring = 0; ring < 2; ring++) { const n = ring ? 15 : 20; for (let i = 0; i < n; i++) { const w = Math.sin(i * 12.9898 + ring * 78.2 + sd) * 43758.5, f = w - Math.floor(w); let a = (i + f * 0.6) / n * TAU, rr = R * (ring ? 1.36 + f * 0.35 : 1.0 + f * 0.14), s = ring ? 11 + f * 13 : 24 + f * 20, dz = 0, al = h.a; const j = h.on ? Math.abs(Math.sin(jt + i * 1.7)) * (ring ? 3 : 5) : 0;
    if (pit) { const q = ring ? (f + (h.on ? G.t * 0.55 : 0)) % 1 : 0.86 + f * 0.1; a += ring ? q * 0.5 : 0; rr = lerp(WORM.pitR * 0.97, R, q * q * 0.4 + q * 0.6); s *= ring ? 1.1 : 0.75; dz = -d25PitZ(rr) * h.pit; al *= clamp(q * 5, 0, 1) * (ring ? clamp((1 - q) * 6, 0, 1) : 1) * clamp(h.pit * 2.2 - 0.2, 0, 1); } // slabs of crust ride down the slope
    if (al < 0.02) continue; const cx = x + Math.cos(a) * rr, cy = y + Math.sin(a) * rr; if (!pit) { g.fillStyle = 'rgba(0,0,0,' + (0.38 * al).toFixed(3) + ')'; g.beginPath(); g.ellipse(cx + s * 0.6, cy - s * 0.1, s * 1.05, s * 0.6, 0, 0, TAU); g.fill(); }
    d25AddChunk(cx, cy, z + s * 0.35 + j + dz - (1 - h.a) * 20, s, (i * 7 + sd + ring) % 10 + (ring || i % 3 === 0 ? 0 : 10), (f - 0.5) * 0.7, cy, al, pit ? (Math.cos(a) - Math.sin(a) > 0.5 ? 2 : Math.cos(a) - Math.sin(a) < -0.7 ? 0 : 1) : undefined); } }
}
/* the Undertow's bowl: a sunken funnel, ray-cast once per planet from a small height field, seen from our camera and lit by the 2.5D sun */
const D25_PITD = 46; // how deep it is at the edge of the throat (shallow: the soldier's feet stay on the old ground level)
function d25PitZ(r) { const R = WORM.pitR, q = clamp((R - r) / (R - D25.HOLE), 0, 1); return D25_PITD * Math.pow(q, 2.2); }
function d25PitArt() {
  const pal = G.world.pal; if (D25.pit && D25.pitP === pal) return D25.pit; D25.pitP = pal;
  const C = 560, R = WORM.pitR + 14, k = 2 * R / C, cv = document.createElement('canvas'); cv.width = cv.height = C; const g = cv.getContext('2d'), im = g.createImageData(C, C), K = V25.KZ / V25.KY, S = V25.SUN, e25 = earth25(), c0 = e25 ? e25.clod : hexRgb(pal.dirt || '#5a4632').map(v => +v * 1.25 + 8), c1 = e25 ? e25.dust.map(v => v * 0.8) : hexRgb(pal.ground).map(v => +v * 1.3 + 26);
  const N = 64, T = new Float32Array(N * N), rnd = mulberry32(4242); for (let i = 0; i < T.length; i++) T[i] = rnd();
  const nz = (u, v) => { u = ((u % N) + N) % N; v = ((v % N) + N) % N; const i = u | 0, j = v | 0, a = d25Ease(u - i), b = d25Ease(v - j), i1 = (i + 1) % N, j1 = (j + 1) % N; return lerp(lerp(T[j * N + i], T[j * N + i1], a), lerp(T[j1 * N + i], T[j1 * N + i1], a), b); };
  const hz = (x, y) => { const r = Math.hypot(x, y), a = Math.atan2(y, x) / TAU * N, n1 = nz(x / 34 + 9, y / 34), rr = r + (n1 - 0.5) * 22, step = 34, q = rr / step, f = q - Math.floor(q), t = (Math.floor(q) + d25Ease(clamp((f - 0.62) / 0.38, 0, 1))) * step; // broken terraces
    const d = r < D25.HOLE ? D25_PITD + (D25.HOLE - r) * 4 : d25PitZ(lerp(rr, t, 0.75)); return -d + (nz(x / 13, y / 13 + 30) - 0.5) * 4.5 * clamp((R - r) / 60, 0, 1) - 3 * Math.pow(nz(a * 1.0, r / 90 + 7), 8); };
  for (let py = 0; py < C; py++) for (let px = 0; px < C; px++) { const X = (px + 0.5) * k - R, Y = (py + 0.5) * k - R; let y = Y, z = 0, d = 0; if (Math.hypot(X, Y) > R + 2) continue;
    for (; d < 150; d += 3) { y = Y - d * K; z = hz(X, y); if (-z <= d) break; }
    const r = Math.hypot(X, y), nx = hz(X - 1.5, y) - hz(X + 1.5, y), ny = hz(X, y - 1.5) - hz(X, y + 1.5), l = Math.hypot(nx, ny, 3), lit = Math.max(0, (nx * S[0] + ny * S[1] + 3 * S[2]) / l), dp = clamp(-z / D25_PITD, 0, 3), m = nz(X / 21 + 3, y / 21 + 50) * 0.7 + nz(X / 5, y / 5) * 0.3, sh = (0.42 + 1.0 * Math.pow(lit, 1.5)) * (1 - 0.35 * Math.min(1, dp)) * (0.75 + 0.5 * nz(X / 2.3, y / 2.3)), i = (py * C + px) * 4, thr = clamp((D25.HOLE - r) / 26, 0, 1);
    for (let c = 0; c < 3; c++) im.data[i + c] = clamp(lerp(lerp(c1[c], c0[c], m) * sh, [14, 7, 4][c], thr), 0, 255);
    const er = Math.hypot(X, Y); im.data[i + 3] = 255 * clamp((R - er - nz(X / 26 + 20, Y / 26) * 34) / 30, 0, 1); }
  g.putImageData(im, 0, 0); return (D25.pit = cv);
}
function d25Pit(h) { const g = ctx, im = d25PitArt(), R = (WORM.pitR + 14) * (0.55 + 0.45 * h.pit), z = v25Lift(0); g.globalAlpha = h.a * clamp(h.pit * 1.6, 0, 1); g.drawImage(im, h.x - R, h.y - R + z, R * 2, R * 2);
  if (h.on) { const gr = g.createRadialGradient(h.x, h.y + 24, 10, h.x, h.y + 14, D25.HOLE * 1.35); gr.addColorStop(0, 'rgba(255,120,40,' + (0.5 * h.pit).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(200,40,5,0)'); g.globalCompositeOperation = 'lighter'; g.fillStyle = gr; g.beginPath(); g.arc(h.x, h.y + 14, D25.HOLE * 1.35, 0, TAU); g.fill(); g.globalCompositeOperation = 'source-over'; } } // something down there is lit up
/* cracks torn into the ground by an eruption or a slam: jagged tapering rays with side branches, hot at the root, cooling to black */
function d25Crack(x, y, R, hot) {
  const S = [], ray = (px, py, a, len, w) => { const n = Math.max(4, Math.round(len / 20)), st = len / n, L = []; let k = Math.random() * 6;
    for (let i = 0; i <= n; i++) { L.push(px, py, a, w * Math.pow(1 - i / n, 0.8) * rand(0.6, 1.25)); a += (i % 2 ? 1 : -1) * rand(0.1, 0.65) + Math.sin(k += 0.7) * 0.12; px += Math.cos(a) * st; py += Math.sin(a) * st;
      if (w > R * 0.018 && i > 1 && i < n - 1 && Math.random() < 0.24) ray(px, py, a + (Math.random() < 0.5 ? -1 : 1) * rand(0.5, 1), len * rand(0.2, 0.42) * (1 - i / n * 0.5), w * 0.5 * (1 - i / n)); }
    S.push(L); };
  const n = 12; for (let i = 0; i < n; i++) { const a = (i + Math.random() * 0.7) / n * TAU; ray(x + Math.cos(a) * R * 0.28, y + Math.sin(a) * R * 0.28, a, R * rand(0.35, 1), R * rand(0.018, 0.034)); }
  D25.CR.push({ x, y, R, S, t: G.t, hot }); if (D25.CR.length > 6) D25.CR.shift();
}
function d25CrackPath(g, S, k, ox, oy) { g.beginPath(); for (const L of S) { const n = L.length; for (let i = 0; i < n; i += 4) { const w = L[i + 3] * k, x = L[i] + ox - Math.sin(L[i + 2]) * w, y = L[i + 1] + oy + Math.cos(L[i + 2]) * w; if (i) g.lineTo(x, y); else g.moveTo(x, y); } for (let i = n - 4; i >= 0; i -= 4) { const w = L[i + 3] * k; g.lineTo(L[i] + ox + Math.sin(L[i + 2]) * w, L[i + 1] + oy - Math.cos(L[i + 2]) * w); } g.closePath(); } }
function d25DrawCracks(vis) {
  const g = ctx; D25.heat = earth25() ? earth25().heat : 1; for (let i = D25.CR.length - 1; i >= 0; i--) { const c = D25.CR[i], age = G.t - c.t; if (age > 40 || age < 0) { D25.CR.splice(i, 1); continue; } if (!vis(c.x, c.y, c.R * 1.3)) continue;
    const fa = clamp((40 - age) / 10, 0, 1), heat = c.hot * Math.exp(-age / 2.2) * D25.heat;
    const e25 = earth25(); g.fillStyle = 'rgba(' + (e25 ? e25.dust : '190,165,145') + ',' + (0.13 * fa).toFixed(3) + ')'; d25CrackPath(g, c.S, 1.15, 2, 2.6); g.fill(); // the far lip catches the sun
    g.fillStyle = 'rgba(8,5,4,' + (0.88 * fa).toFixed(3) + ')'; d25CrackPath(g, c.S, 1, 0, 0); g.fill();
    if (heat > 0.05) { const h = g.createRadialGradient(c.x, c.y, c.R * 0.2, c.x, c.y, c.R * (0.45 + 0.4 * heat)); h.addColorStop(0, 'rgba(255,190,90,' + heat.toFixed(3) + ')'); h.addColorStop(0.45, 'rgba(255,95,20,' + (heat * 0.8).toFixed(3) + ')'); h.addColorStop(1, 'rgba(200,30,0,0)');
      g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = h; d25CrackPath(g, c.S, 0.5, 0, 0); g.fill(); g.restore(); } }
}
/* the burrowing mound: the crust itself heaves. Slabs sit on a fixed grid in the world and rise and settle as the worm passes
   under them, so it reads as something enormous moving below, with a broken furrow behind it */
function d25Mound(B) {
  const g = ctx, pal = G.world.pal, still = !B.awake, t = G.t, sw = B.state === 'tell' ? 1 - clamp(B.stT / B.tellMax, 0, 1) : 0, R = 92 + sw * 40, Hm = (still ? 14 : 64) + sw * sw * 70, x = B.x, y = B.y, z = groundZ(x, y), T = B.trail;
  if (!still) { g.strokeStyle = 'rgba(12,8,6,.42)'; g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = 84; g.beginPath(); g.moveTo(x, y); for (const q of T) g.lineTo(q.x, q.y); g.stroke(); }
  g.fillStyle = 'rgba(0,0,0,.34)'; g.beginPath(); g.ellipse(x + Hm * D25.SX, y + Hm * D25.SY, R * 1.12, R * 0.95, 0, 0, TAU); g.fill();
  const lift = v25Lift(Hm), dg = g.createRadialGradient(x - R * 0.35, y + lift * 0.7 + R * 0.1, R * 0.05, x, y + lift * 0.4, R * 1.15), [c0, c1] = pal.deco === 'frost' ? [earth25().clod, earth25().clod.map(v => v * 0.72 | 0)] : [hexRgb(pal.dirt || '#5a4632'), hexRgb(pal.pebble || '#3a3028')];
  dg.addColorStop(0, 'rgba(' + c0 + ',' + (still ? 0.5 : 1) + ')'); dg.addColorStop(0.55, 'rgba(' + c1 + ',' + (still ? 0.4 : 1) + ')'); dg.addColorStop(1, 'rgba(12,8,6,' + (still ? 0.1 : 0.55) + ')');
  g.fillStyle = dg; g.beginPath(); g.ellipse(x, y, R, R * 0.94, 0, 0, Math.PI); g.ellipse(x, y, R, R * 0.94 - lift * 0.9, 0, Math.PI, TAU); g.closePath(); g.fill();
  if (sw > 0) { g.globalCompositeOperation = 'lighter'; const h = g.createRadialGradient(x, y + lift * 0.6, 0, x, y + lift * 0.4, R * 1.1); h.addColorStop(0, 'rgba(255,140,50,' + (0.75 * sw).toFixed(3) + ')'); h.addColorStop(0.5, 'rgba(230,70,15,' + (0.4 * sw).toFixed(3) + ')'); h.addColorStop(1, 'rgba(200,40,5,0)'); g.fillStyle = h; g.beginPath(); g.arc(x, y + lift * 0.4, R * 1.1, 0, TAU); g.fill(); g.globalCompositeOperation = 'source-over'; } // heat between the slabs
  const cs = 25, reach = R * 1.45, lim = still ? R : 330, i0 = Math.floor((x - lim) / cs), i1 = Math.ceil((x + lim) / cs), j0 = Math.floor((y - lim) / cs), j1 = Math.ceil((y + lim) / cs);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const hs = pHash(i * 3 + 1, j * 5 + 2), f = (hs & 255) / 255, f2 = ((hs >> 8) & 255) / 255, wx = (i + f) * cs, wy = (j + f2) * cs, d = Math.hypot(wx - x, wy - y); let h = 0, k = 0;
    if (d < reach) { const q = d / R; k = clamp(1.35 - q, 0, 1); h = Hm * Math.max(0, 1 - q * q) + (q > 0.8 ? 5 : 0); }
    if (!still) for (let m = 1; m < T.length; m++) { const e = Math.hypot(wx - T[m].x, wy - T[m].y), rr = 58; if (e < rr) { const kk = (1 - e / rr) * (1 - m / 7) * 1.4; if (kk > k) k = kk; h = Math.max(h, 9 * (1 - m / 7) * (e / rr)); } }
    if (k < 0.12 || (still && f > 0.4)) continue;
    const nx = (wx - x) / R, ny = (wy - y) / R, lit = nx * V25.SUN[0] * 1.6 + ny * V25.SUN[1] * 1.2 + (f - 0.5) * 0.35, li = d < reach && !still ? (lit > 0.2 ? 2 : lit < -0.22 ? 0 : 1) : 1; // the bulge has a sunny and a shaded side
    const s = (9 + 15 * f2) * (0.55 + 0.45 * k) * (still ? 0.7 : 1), jit = still ? 0 : Math.abs(Math.sin(t * 15 + i * 1.3 + j * 2.1)) * (2 + sw * 13) * k;
    d25AddChunk(wx, wy, z + h + s * 0.3 + jit, s, hs % 20, (f - 0.5) * (0.5 + sw) + (d < R ? (wx - x) / R * 0.5 : 0), wy, Math.min(1, k * 3), li); }
}

/* ---------- air layer: loose rock, embers, the marks ---------- */
function d25Air(B, vis) {
  if (!is25d()) return false;
  if (!d25Ready()) return false; // (d25Ground fell back to the old art too)
  d25DrawDebris(); d25Marks(B); return true;
}
function d25DebrisShade(vis) {
  for (const q of D25.DEB) if (!q.e && q.s > 8) { const h = q.h - groundZ(q.x, q.y), x = q.x + h * D25.SX, y = q.y + h * D25.SY; if (!vis(x, y, 40)) continue; ctx.fillStyle = 'rgba(0,0,0,' + (0.3 * clamp(1 - h / 500, 0.15, 1) * clamp(q.life * 2, 0, 1)).toFixed(3) + ')'; ctx.beginPath(); ctx.ellipse(x, y, q.s, q.s * 0.7, 0, 0, TAU); ctx.fill(); }
}
function d25Drop(q) { const g = ctx, l = clamp(Math.abs(q.vh) / 160, 0.6, 4) * q.s; g.save(); v25Up(g, q.x, q.y, q.h); g.globalAlpha = clamp(q.life * 3, 0, 1); g.fillStyle = '#7a3408'; g.beginPath(); g.ellipse(0, 0, q.s * 0.62, l, 0, 0, TAU); g.fill(); g.fillStyle = '#ffab3a'; g.beginPath(); g.ellipse(-q.s * 0.12, l * 0.2, q.s * 0.34, l * 0.6, 0, 0, TAU); g.fill(); g.restore(); } // glowing ichor
function d25DrawDebris() {
  const g = ctx, em = [];
  for (const q of D25.DEB) { const y = d25SY(q.y, q.h), sx = w2sx(q.x), sy = w2sy(q.y, q.h); if (sx < -40 || sx > VW + 40 || sy < -40 || sy > VH + 40) continue; void y;
    if (q.e === 2) { d25Drop(q); continue; }
    if (q.e) { em.push(q); continue; }
    q.al = clamp(q.life * 2, 0, 1); d25Chunk(q); }
  if (em.length) { g.save(); g.globalCompositeOperation = 'lighter'; const sp = lightSprite('255,150,50'); for (const q of em) { g.save(); v25Up(g, q.x, q.y, q.h); g.globalAlpha = clamp(q.life * 2, 0, 1); g.drawImage(sp, -q.s, -q.s, q.s * 2, q.s * 2); g.restore(); } g.restore(); }
}
/* what gameplay takes as weak right now, marked where a shot at it has to go: the head's hitbox always, the joints while they glow (coloArmour) */
function d25Marks(B) {
  if (B.dead || !coloSurfaced(B)) return; const g = ctx; g.save(); g.lineCap = 'round';
  const all = B.state === 'down' || B.stag > 0;
  for (const a of B.parts) { if (a.under) continue; const head = a.role === 'head'; if (all && !head) continue; const gl = head ? 1 : clamp((coloGlow(B, a.k) - 0.55) / 0.25, 0, 1); if (gl <= 0) continue;
    g.save(); v25Up(g, a.gx, a.gy, d25HitZ(a)); const r = head ? a.r + 5 + 2.5 * Math.sin(B.t * 6) : a.r * 0.62, n = head ? 4 : 2, w = head ? B.t * 0.7 : 0.6 + a.k;
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = (head ? 0.2 : 0.26) * gl; g.drawImage(lightSprite('255,120,40'), -r * 1.5, -r * 1.5, r * 3, r * 3); g.globalCompositeOperation = 'source-over'; g.globalAlpha = gl;
    for (let p = 0; p < 2; p++) { g.strokeStyle = p ? (head ? '#ffe2a8' : '#ffb45a') : 'rgba(20,8,2,.75)'; g.lineWidth = p ? (head ? 3 : 1.8) : (head ? 6 : 4); g.beginPath(); for (let i = 0; i < n; i++) { const a0 = w + i / n * TAU, e = head ? 0.46 : 0.8; g.moveTo(Math.cos(a0 - e) * r, Math.sin(a0 - e) * r); g.arc(0, 0, r, a0 - e, a0 + e); } g.stroke(); }
    g.restore(); }
  g.restore();
}

/* ---------- glow map and lights ---------- */
function d25Glow(gg, w, vis) {
  if (!is25d() || !d25Ready()) return;
  const go = gg.globalCompositeOperation; gg.globalCompositeOperation = 'lighter';
  for (const B of G.colossi || []) {
    if (B.kind !== 'worm' || (B.dead && B.deadT > 9)) continue;
    const N = d25Spine(B), S = d25Queue.s || []; if (!N.length || S.length !== N.length) continue; const cool = B.dead ? 1 - B.deadT / 9 : 1;
    for (const n of S) { if (!d25OnScreen(n)) continue; const op = n.part === 'head' ? d25Ease((B.d25j - 0.12) / 0.5) : 0, s = d25Cell(n);
      gg.save(); v25Up(gg, n.x, n.y, n.h); if (s.rot) gg.rotate(s.rot);
      const cv = pimg(d25File(n, op > 0.5)); if (cv && n.al > 0.5) { gg.globalCompositeOperation = 'destination-out'; gg.globalAlpha = 0.9; d25Blit(gg, cv, s, 1); gg.globalCompositeOperation = 'lighter'; } // nearer plates hide the glow behind them
      const im = pimg(d25File(n, op > 0.5) + '-g'); if (im) { gg.globalAlpha = clamp((n.part === 'head' ? 0.75 : 0.1 + 0.6 * n.gl + 0.35 * n.hal) * cool * n.al, 0, 1); d25Blit(gg, im, s, (im.naturalWidth || im.width) / (s.C * D25L.yaws)); }
      if (n.br && !B.dead) { gg.save(); gg.scale(n.r * 0.95, n.r * 0.95); gg.globalAlpha = 0.8 * n.al; gg.fillStyle = '#ff8a2c'; d25CrackPath(gg, D25_GASH[(n.i + 7) % 3], 0.9, 0, 0); gg.fill(); gg.restore(); }
      gg.restore(); }
  }
  const sp = lightSprite('255,130,40'); for (const q of D25.DEB) if (q.e) { gg.save(); v25Up(gg, q.x, q.y, q.h); gg.globalAlpha = 0.3 * clamp(q.life * 2, 0, 1); gg.drawImage(sp, -q.s * 1.3, -q.s * 1.3, q.s * 2.6, q.s * 2.6); gg.restore(); }
  gg.globalAlpha = 1; gg.globalCompositeOperation = go;
}
function d25Lights(B, L, E) { // replaces the worm's lights in coloLights; true when handled
  if (!is25d() || !d25Ready()) return false;
  if (!coloSurfaced(B)) { if (B.state === 'tell' && B.mode === 'maw') { const f = 1 - clamp(B.stT / B.tellMax, 0, 1); L(B.ex, B.ey, 300, '255,110,35', 0.7 * f); E(B.ex, B.ey, 80, '255,120,40', 0.5 * f); } else if (B.state === 'tell') { const f = 1 - clamp(B.stT / B.tellMax, 0, 1); L(B.ex, B.ey, 260, '255,120,40', 0.6 * f); E(B.ex, B.ey + v25Lift(50 * f), 90, '255,130,45', 0.4 * f); } return true; }
  const N = d25Spine(B); if (!N.length) return true; const h = N[0], bz = groundZ(h.x, h.y);
  if (h.part === 'head') { const o = h.r * 0.9, x = h.x + h.tx * o, y = h.y + h.ty * o, z = h.h + h.tz * o, near = clamp(1 - (z - bz) / 700, 0, 1), op = B.d25j;
    if (near > 0) L(x, y, 330, '255,140,55', 0.6 * near * (0.4 + 0.6 * op)); // it lights the ground it hangs over
    if (typeof lit25Light === 'function' && z - bz < 480) lit25Light(x, y, z, 420, '255,140,60', 0.7 * (0.3 + 0.7 * op), false); }
  if (B.state === 'maw') { L(B.ex, B.ey, 420, '255,130,50', 0.75); } else if (B.state === 'rear' || B.state === 'song') { const a = B.head; if (!a.under) { L(a.gx, a.gy, 200, '255,120,40', 0.35); E(a.gx, a.gy + v25Lift(d25HitZ(a)), 26, '255,150,60', 0.4); } }
  for (const n of N) if (n.br || n.hal > 0.4) { const z = n.h - n.b; if (z < 420) L(n.x, n.y, 190, '255,120,40', 0.4 * Math.min(1, n.hal + 0.3) * (1 - z / 420)); }
  for (const o of D25.HL) if (o.on) L(o.x, o.y, 270, '255,110,35', 0.32);
  return true;
}

/* ---------- cosmetic tick (from updateColossi, before the dead check): eruption, slam, falling dirt ---------- */
function d25Tick(B, dt) { // on its own random stream, so the 2.5D view never shifts the game's Math.random sequence
  if (!is25d() || !G.world) return; if (!D25.asked) d25Preload(); // the view may have been switched on mid-fight
  const mr = Math.random; Math.random = D25.rnd;
  try { d25Tick1(B, dt); } finally { Math.random = mr; }
}
function d25Deb(x, y, h, vx, vy, vh, s, life, e) { if (e === 1 && earth25()) e = 0; const D = D25.DEB; if (D.length >= (fxOn() ? 170 : 80)) D.shift(); D.push({ x, y, h, vx, vy, vh, s, v: (Math.random() * 20) | 0, a: Math.random() * TAU, w: rand(-7, 7), life, e: e || 0 }); }
/* a soft rolling puff of ash (snow, earth) with a height */
function d25Puff(x, y, h, vx, vy, s, life, a) {
  const e25 = earth25(), c = e25 ? e25.dust : hexRgb(G.world.pal.ground).map(v => Math.min(255, +v * 1.15 + 12 | 0)), yy = y + v25Lift(h);
  if (typeof fx2On === 'function' && fx2On()) { const q = fx2(fx2Pick(FX2_SMOKE), x, yy, vx, vy, life, s, s * 2.6, 0, c[0], c[1], c[2], a); q.drag = 2.2; q.fin = 0.08; q.fout = 0.75; q.wind = 0.6; q.spin = rand(-0.5, 0.5); q.rise = 5; return; }
  const q = part(x, yy, vx, vy, life, s * 0.8, 'rgba(' + c + ',' + (a * 0.7).toFixed(2) + ')', 0.95, s); q.kind = 3; q.ang = Math.random() * TAU;
}
function d25Burst(x, y, k, dx, dy) { // rock thrown high, a rolling ring of dust, a column of ash, cracks
  const z = groundZ(x, y), hi = fxOn() ? 1 : 0.5;
  for (let i = 0; i < 46 * k * hi; i++) { const a = Math.random() * TAU, s = rand(60, 330) * k; d25Deb(x + Math.cos(a) * rand(20, 90), y + Math.sin(a) * rand(20, 90), z + rand(0, 40), Math.cos(a) * s + dx * 160, Math.sin(a) * s + dy * 160, rand(380, 1150) * Math.sqrt(k), i % 5 === 0 ? rand(20, 38) : rand(5, 16), rand(2.6, 4)); }
  for (let i = 0; i < 30 * hi; i++) { const a = i / (30 * hi) * TAU + rand(-0.1, 0.1), s = rand(420, 620) * k; d25Puff(x + Math.cos(a) * 80, y + Math.sin(a) * 80, z + 8, Math.cos(a) * s, Math.sin(a) * s, rand(26, 46) * k, rand(0.8, 1.5), 0.3); }
  for (let i = 0; i < 9 * hi; i++) d25Puff(x + rand(-110, 110), y + rand(-40, 70), z + rand(0, 120) * k, rand(-160, 160), rand(-60, 30), rand(40, 80) * k, rand(0.8, 1.6), 0.26);
  for (let i = 0; i < 18 * hi; i++) { const a = Math.random() * TAU, s = rand(40, 260); d25Deb(x + Math.cos(a) * rand(20, 100), y + Math.sin(a) * rand(20, 100), z + 10, Math.cos(a) * s, Math.sin(a) * s, rand(300, 900), rand(3, 6), rand(1, 2), 1); }
  d25Crack(x, y, 300 * k, 1); addLight(x, y, 420 * k, '255,150,70', 0.45, 0.9, true);
}
/* is the soldier behind the body? (d25Queue fades the plates over him) */
function d25Hides(N, dt) { const p = G.player; let hid = 0; if (!p.dead) { const py = d25SY(p.y, 16); for (const n of N) if (n.y + n.r * 0.9 > p.y && Math.hypot(n.x - p.x, d25SY(n.y, n.h) - py) < n.r * 1.15) { hid = 1; break; } } D25.occ += (hid - D25.occ) * Math.min(1, dt * 9); }
function d25Debris(dt) { // thrown rock and embers; the Escheat (09b-escheat25) throws them too
  for (let i = D25.DEB.length - 1; i >= 0; i--) { const q = D25.DEB[i]; q.life -= dt; if (q.life <= 0) { D25.DEB.splice(i, 1); continue; }
    q.vh -= (q.e ? 420 : 1100) * dt; q.h += q.vh * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.a += q.w * dt; const z = groundZ(q.x, q.y) + q.s * 0.3;
    if (q.h < z) { q.h = z; if (q.e) { if (q.e === 2 && q.life > 0.12 && Math.random() < 0.4) decal(q.x, q.y, q.s * rand(1.6, 3), 'rgba(226,132,28,.45)', 1); q.life = Math.min(q.life, 0.12); q.vx = q.vy = q.vh = 0; } else if (q.vh < -160) { if (q.s > 18) d25Puff(q.x, q.y, 0, rand(-30, 30), rand(-20, 20), q.s, 0.9, 0.4); q.vh *= -0.28; q.vx *= 0.45; q.vy *= 0.45; q.w *= 0.4; } else { q.vh = q.vx = q.vy = q.w = 0; } } }
}
function d25Line(B, f0, f1, side) { const f = lerp(f0, f1, Math.random()) * WORM_LIE, s = side * rand(50, 105); return [B.ex + B.ux * f - B.uy * s, B.ey + B.uy * f + B.ux * s]; } // a spot beside the body lying along its lane
function d25Thud(B, k) { // its whole length hits the ground: dust thrown out to both sides, cracks along the lane, rock at the head
  const hi = fxOn() ? 1 : 0.5, hx = B.ex + B.ux * WORM_LIE, hy = B.ey + B.uy * WORM_LIE;
  for (let i = 0; i < 70 * hi * k; i++) { const side = i & 1 ? 1 : -1, q = d25Line(B, 0.08, 1, side), v = rand(180, 520) * k; d25Puff(q[0], q[1], 8, -B.uy * side * v + B.ux * 60, B.ux * side * v + B.uy * 60, rand(24, 50), rand(0.9, 1.8), 0.27); }
  for (let i = 0; i < 46 * hi * k; i++) { const side = i & 1 ? 1 : -1, q = d25Line(B, 0.1, 1.04, side), v = rand(60, 260); d25Deb(q[0], q[1], groundZ(q[0], q[1]) + 10, -B.uy * side * v, B.ux * side * v, rand(180, 780) * k, i % 6 ? rand(5, 15) : rand(18, 30), rand(2.2, 3.6)); }
  for (const f of [0.35, 0.68]) d25Crack(B.ex + B.ux * WORM_LIE * f, B.ey + B.uy * WORM_LIE * f, 210 * k, 0.5);
  if (k > 0.9) d25Burst(hx, hy, 0.85, B.ux * 0.6, B.uy * 0.6); else d25Crack(hx, hy, 190, 0.5);
  dirBlast(B.ex + B.ux * WORM_LIE * 0.7, B.ey + B.uy * WORM_LIE * 0.7, 240 * k); G.shake = Math.max(G.shake, 18 * k);
}
function d25Drip(n, k, v) { const a = Math.random() * TAU, r = n.r * rand(0.3, 0.75); d25Deb(n.x + Math.cos(a) * r, n.y + Math.sin(a) * r * 0.6 + n.r * 0.35, n.h + rand(-0.4, 0.3) * n.r, Math.cos(a) * v, Math.sin(a) * v + v * 0.3, rand(0, 1) * v * 1.4, rand(2.6, 5) * k, 3, 2); } // ichor out of a wound
function d25DeathTick(B, dt) {
  const N = d25Spine(B), T = B.deadT, nN = N.length; if (!nN || T >= D25_KEEP) return; d25Hides(N, dt); const hi = fxOn() ? 1 : 0.5;
  for (let i = 0; i < nN; i++) { const tb = d25BurstT(i, nN); if (T >= tb && (B.d25bt === undefined ? 0 : B.d25bt) < tb) { const n = N[i]; // the light bursts out of this joint
    for (let k = 0; k < 7 * hi; k++) d25Drip(n, 1.3, rand(120, 420)); for (let k = 0; k < 4 * hi; k++) { const a = Math.random() * TAU; d25Deb(n.x, n.y, n.h, Math.cos(a) * rand(80, 300), Math.sin(a) * rand(80, 300), rand(60, 420), rand(5, 15), 3); }
    if (i % 3 === 0) { addLight(n.x, n.y + v25Lift(n.h), 260, '255,160,70', 0.35, 0.9, true); G.shake = Math.max(G.shake, 7); AU.play('crit', 0, n.x, n.y); } } }
  B.d25bt = T;
  const lay = B.state === 'down' && B.fall > 0.6, end = D25_CON + D25_DROP;
  if (T > D25_CON * 0.8 && T < end && !lay && Math.random() < dt * 60) { const n = N[(Math.random() * nN) | 0]; d25Puff(n.x, n.y, n.h, rand(-30, 30), rand(-30, 30), rand(16, 30), 1, 0.2); } // ash streams off it as it goes over
  if (T > (lay ? D25_CON : end - 0.05) && !B.d25fell) { B.d25fell = true; const k = lay ? 0.5 : 1;
    for (let i = 0; i < nN; i += 2) { const n = N[i]; for (let q = 0; q < 8 * k * hi; q++) { const a = Math.random() * TAU, v = rand(140, 460); d25Puff(n.x, n.y, 10, Math.cos(a) * v, Math.sin(a) * v, rand(28, 60), rand(1, 2), 0.24); } for (let q = 0; q < 4 * k * hi; q++) d25Deb(n.x, n.y, n.h, rand(-260, 260), rand(-260, 260), rand(200, 640) * k, rand(5, 20), 3); if (i % 6 === 0) d25Crack(n.x, n.y, 200, 0.5); }
    AU.play('bigboom', 0, N[0].x, N[0].y); dirBlast(N[nN >> 1].x, N[nN >> 1].y, 300); G.shake = Math.max(G.shake, lay ? 9 : 20); }
  if (T > end && T < 22 && Math.random() < dt * 5 * hi * (1 - T / 24)) d25Drip(N[(Math.random() * nN) | 0], 1, 12); // it runs dry
  if (T > end && T < 40 && Math.random() < dt * 5 * hi) { const n = N[(Math.random() * nN) | 0]; d25Puff(n.x, n.y, n.h + n.r * 0.7, rand(-8, 8), rand(-26, -10), rand(12, 24), rand(1.4, 2.4), 0.13); } // and steams
}
function d25Tick1(B, dt) {
  d25Debris(dt); d25HolesTick(B); const S = d25Mem(B), ready = d25Ready(), up = coloSurfaced(B), was = B.d25was; B.d25was = B.state;
  S.sg = (S.sg || 0) + ((B.sing ? 1 : 0) - (S.sg || 0)) * Math.min(1, dt * 4.5); if (S.tr && S.tr.flash > 0) S.tr.flash -= dt;
  for (const a of B.parts) a.wide = ready && up && !B.dead ? D25_WIDE[a.role] : 0; // see "shots"
  if (B.dead) { if (up) d25DeathTick(B, dt); return; }
  if (up && was === 'tell') { d25Burst(B.ex, B.ey, B.state === 'maw' ? 1.15 : 1, B.state === 'maw' ? 0 : B.ux, B.state === 'maw' ? 0 : B.uy); B.d25slam = B.d25dive = false; }
  if (up && B.state !== was) B.d25thud = false;
  const hi = fxOn() ? 1 : 0.5;
  if (!up) { const maw = B.state === 'tell' && B.mode === 'maw';
    if (maw) { const f = 1 - clamp(B.stT / B.tellMax, 0, 1); if (Math.random() < dt * 34 * hi) { const a = Math.random() * TAU, r = rand(0.55, 1) * WORM.pitR, v = rand(70, 150); d25Puff(B.ex + Math.cos(a) * r, B.ey + Math.sin(a) * r, 8, -Math.cos(a) * v, -Math.sin(a) * v, rand(16, 34), rand(0.8, 1.3), 0.2); } if (Math.random() < dt * 22 * f * hi) d25Deb(B.ex + rand(-60, 60), B.ey + rand(-50, 50), 0, rand(-30, 30), rand(-30, 30), rand(160, 420), rand(3, 6), 1.2, 1); }
    else { if (B.awake && Math.random() < dt * (B.state === 'tell' ? 26 : 9)) d25Puff(B.x + rand(-70, 70), B.y + rand(-50, 50), 10, rand(-40, 40), rand(-50, 0), rand(16, 30), rand(0.7, 1.2), 0.24);
      if (B.state === 'tell' && Math.random() < dt * 24) { const a = Math.random() * TAU; d25Deb(B.x + Math.cos(a) * 60, B.y + Math.sin(a) * 60, 50, Math.cos(a) * 90, Math.sin(a) * 90, rand(120, 420), rand(4, 11), 1.6); } }
    D25.occ = Math.max(0, D25.occ - dt * 5); return; }
  const N = d25Spine(B); if (!N.length) return;
  d25Hides(N, dt);
  for (const h of D25.HL) if (h.on && Math.random() < dt * 20) { const a = Math.random() * TAU; d25Deb(h.x + Math.cos(a) * 100, h.y + Math.sin(a) * 100, 10, Math.cos(a) * rand(30, 130), Math.sin(a) * rand(30, 130), rand(150, 420), rand(4, 12), 2); if (Math.random() < 0.6) d25Puff(h.x + Math.cos(a) * 110, h.y + Math.sin(a) * 100, 6, Math.cos(a) * 70, Math.sin(a) * 60, rand(16, 30), 0.9, 0.22); }
  // dirt and embers shaken off the plates
  const falling = B.fall > 0 && B.fall < 1, fresh = B.state === 'arc' || falling || B.phaseT > 0 ? 1 : B.state === 'maw' ? 0.6 : B.state === 'down' ? 0.15 + (B.slide || 0) : B.sing ? 0.8 : clamp(1.4 - (3.6 - B.hold) * 0.35, 0.35, 1);
  if (Math.random() < dt * 46 * fresh) { const n = N[(Math.random() * N.length) | 0], a = Math.random() * TAU, em = Math.random() < 0.3; if (n.h > 60) d25Deb(n.x + Math.cos(a) * n.r * 0.8, n.y + Math.sin(a) * n.r * 0.8, n.h, rand(-20, 20), rand(-20, 20), 0, em ? rand(3, 6) : rand(3, 9), em ? 1.6 : 3, em ? 1 : 0); }
  if (N[0].part === 'head' && B.d25j > 0.5 && Math.random() < dt * 20) { const n = N[0]; d25Deb(n.x + n.tx * 90 + rand(-30, 30), n.y + n.ty * 90 + rand(-20, 20), n.h + n.tz * 90, n.tx * 60, n.ty * 60, rand(-40, 60), rand(3, 7), 1.4, Math.random() < 0.5 ? 1 : 2); }
  for (const n of N) if (n.br) { if (Math.random() < dt * 11 * hi) d25Drip(n, 1, rand(5, 40)); if (Math.random() < dt * 0.9 * hi) for (let k = 0; k < 5; k++) d25Drip(n, 1.1, rand(70, 190)); } // cracked plates drip, and now and then spurt
  if (B.fed && !B.d25fed) { const n = N[0]; for (let k = 0; k < 34 * hi; k++) { const a = Math.random() * TAU, v = rand(60, 340); d25Deb(n.x + n.tx * 60, n.y + n.ty * 60, n.h + n.tz * 60, Math.cos(a) * v, Math.sin(a) * v, rand(120, 620), rand(3, 6), rand(1.2, 2.6), k % 3 ? 2 : 1); } } B.d25fed = B.fed; // a grenade went off in its throat
  if (B.state === 'arc') { // the dive: the head hits like a falling tower
    if (B.s >= B.d.lane * 0.955 && !B.d25dive) { B.d25dive = true; const x = B.ex + B.ux * B.d.lane, y = B.ey + B.uy * B.d.lane; d25Burst(x, y, 0.9, B.ux, B.uy); G.shake = Math.max(G.shake, 15); AU.play('bigboom', 0, x, y); }
  } else if (B.state === 'slam' || B.state === 'down') {
    if (falling && Math.random() < dt * 70 * hi) { const n = N[(Math.random() * N.length * 0.7) | 0]; d25Puff(n.x, n.y, n.h, -B.ux * 60, -B.uy * 60, rand(18, 34), 0.9, 0.2); } // the air tears at it
    if (B.fall >= 1 && !B.d25thud) { B.d25thud = true; d25Thud(B, was === 'slam' || B.state === 'slam' ? 1 : 0.8); }
    if (B.slide > 0 && Math.random() < dt * 50 * hi) { const q = d25Line(B, 0, 1 - B.slide, Math.random() < 0.5 ? 1 : -1); d25Puff(q[0], q[1], 6, -B.ux * 130, -B.uy * 130, rand(16, 32), 0.9, 0.22); }
  } else if (B.state === 'rear' || B.state === 'song') { const th = 3.6 - B.hold; // the lunge of the loom: it stops dead above the ground and the air it pushed ahead blows the ash away
    if (th > 1.95 && !B.d25slam && B.hold > 0) { B.d25slam = true; const h = B.head, x = h.gx, y = h.gy; dirBlast(x, y, 220); for (let i = 0; i < 34 * hi; i++) { const a = i / (34 * hi) * TAU, s = rand(380, 560); d25Puff(x + Math.cos(a) * 50, y + Math.sin(a) * 50, 6, Math.cos(a) * s, Math.sin(a) * s, rand(20, 36), rand(0.7, 1.2), 0.28); }
      for (let i = 0; i < 14; i++) { const a = Math.random() * TAU; d25Deb(x + Math.cos(a) * 60, y + Math.sin(a) * 60, 220, Math.cos(a) * 90, Math.sin(a) * 90, rand(-60, 120), rand(5, 15), 2.5); }
      d25Crack(x, y, 170, 0); G.shake = Math.max(G.shake, 12); AU.play('boom', 0, x, y); } }
}
