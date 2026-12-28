# Combat feel

How shots, hits, kills, steps and blasts are made to feel. Everything here works in the top-down view and in 2.5D.

`js/04n-feel.js` is the shared layer: `feelStop`, `feelKick`, `feelShake`, `feelPunch` and the soldier's pose slots (`poseSlot(p, name)`). Its header is the contract. Don't write `G.stop`, `G.kick` or `G.shake` by hand in new code.

| Part | File | Shared code it works in |
|---|---|---|
| Movement | `04n-move.js` | "move" in `updatePlayer`, `footprint`, `footsteps` |
| Dive, roll, getting up | `04n-dive.js` | `startDive`, the dive, prone and jump branches of `updatePlayer` |
| Aiming, crosshair, hit marks | `04n-aim.js` | the aim line of `updatePlayer`, `aimPoint`, `drawCrosshair`, `drawHitMarkers`, focus (right mouse) |
| Gun handling and recoil | `04n-gun.js` | "weapon" in `updatePlayer`, `startReload`, `swapWeapon`, the kick lines of 04e and 05d |
| Camera, shake, hitstop | `09c-camfeel.js`, `04n-feel.js` | top of `draw`, `camFollow`, `shakeOffset`, `09b-director.js` |
| Hit reactions of living enemies | `04n-hits.js` | `hitReact`, `bugJolt` |
| Kills | `04n-kills.js` | the death part of `damageAlien`, `corpseKick`, `drawCorpse`, `corpse25`, `machDeath` |
| Melee | `04n-melee.js` | `meleeAttack`, the swing in `drawPlayer` and `sol25Melee`, `tryTakedown` |
| Throwing | `04n-throw.js` | `throwGrenade`, the grenade loop in `updateEffects`, `throwBeacon`, grenade drawing |
| Blasts on bodies | `04n-blast.js` | the bodies part of `explode`, ragdolls, `blastLift`, `hurtPlayer` |
