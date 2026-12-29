#!/bin/sh
# Bakes every 2.5D atlas of the player side, four processes at a time (p25-run.mjs limits them itself). About 40 minutes on 4 cores.
# Usage: sh tools/bake/p25-all.sh [set ...]     (logs in /tmp/p25/log)
cd "$(dirname "$0")/../.." && mkdir -p /tmp/p25/log
jobs() {
  for w in m l h; do
    for p in rifle heavy shoulder pistol; do echo "soldier only=sol-$p-$w"; done
    for g in walk run sprint; do echo "soldier only=sol-legs-$g-$w"; done
    echo "soldier only=sol-legs-stand-$w,sol-prone-$w"; echo "soldier only=sol-dead-$w with=guns"
  done
  for g in rifle,gun-smg shotgun,gun-dmr pistol,gun-revolver,gun-mpistol,gun-knife mg gl,gun-arc rail,gun-flame beam,gun-acannon ccannon,gun-rocket tube,gun-kestrel; do echo "guns only=gun-$g with=soldier"; done
  for k in kit-cape0 kit-cape1 kit-cape2 kit-cape3 kit-cape4 kit-pack-field,kit-pack-jump kit-pack-supplypack,kit-pack-shieldpack kit-pack-dog,kit-pack-pavise,kit-pavise kit-pack-blackbox; do echo "kit only=$k with=soldier"; done
  echo "kit only=kit-dog,kit-beacon,kit-nades,kit-samples,kit-mine"; echo "kit only=kit-supply,kit-resupply,kit-case,kit-crate,kit-blackbox,kit-packdrop"
  for m in mech-legs mech-torso mech-pilot,mech-driver,mech-rgun mech-roverw mech-rover mech-wheel; do echo "mech only=$m"; done
  for m in tur-base,tur-sentry tur-mortar,tur-rsentry tur-hmg tur-at tur-wall tur-wpost,tur-stormrod,tur-emitter; do echo "turret only=$m"; done
  for m in ship-podfall,ship-podsol ship-podsup,ship-podwpn ship-podgavel ship-pad,ship-heron,ship-jet; do echo "ship only=$m"; done
  for m in obj-uplink,obj-dish obj-relay,obj-rotor,obj-core obj-post,obj-console,obj-liftpad,obj-charge obj-shelter,obj-shdoor obj-lifter obj-colonist; do echo "obj only=$m"; done
  for m in prop-pod,prop-sentry prop-bunker,prop-fallen,prop-flag prop-bat,prop-shell prop-mast,prop-dish prop-vault prop-wreck prop-barrels,prop-crates,prop-bags,prop-wire,prop-truck,prop-antenna; do echo "prop only=$m"; done
  for m in camp-tent camp-flag camp-crate,camp-radio; do echo "camp only=$m"; done
  echo field
  for m in ti-assessor,ti-assessor-legs,ti-assessor-dead ti-bailiff,ti-bailiff-legs,ti-bailiff-dead,ti-bailiff-tum ti-shear,ti-shear-legs,ti-shear-dead,ti-shear-tum ti-levy,ti-levy-pod,ti-levy-dead ti-ship,ti-ship-dead ti-lien,ti-lien-dead,ti-rocket; do echo "tithe with=_tithe,_tihelp only=$m"; done
  for m in md- mdt-; do echo "marshal with=_tithe,_tihelp only=$m"; done
  for m in tb-pad tb-vent tb-flak,tb-tube tb-lamp,tb-fence tb-deck,tb-wall,tb-tower,tb-gate,tb-yard tb-fab,tb-base,tb-wreck,tb-con,tb-fpost; do echo "tbase with=_tithe only=$m"; done
}
jobs | while read -r set rest; do [ $# -eq 0 ] || case " $* " in *" $set "*) ;; *) continue ;; esac; echo "$set $rest"; done |
  xargs -P 4 -I{} sh -c 'n=$(echo "{}" | tr " =,/" "____"); node tools/bake/p25-run.mjs {} > "/tmp/p25/log/$n.log" 2>&1 && echo "ok {}" || echo "FAILED {}"' 2>&1 | tee /tmp/p25/log/all.log
python3 tools/bake/p25-fit.py # down to the sizes the memory plan allows
python3 tools/bake/p25-pack.py # cells cut to what is drawn in them and packed
