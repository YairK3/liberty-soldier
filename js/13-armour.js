'use strict';
/* Gear pack: armour (menu entries, icons, renders, previews). See docs/gear-kit.md. Rules and numbers: 05g-armour.js. */

/* ---------- wrappers that need files loaded after 05g ---------- */
pl25Shadows('armDrop25');
const armCache0 = cacheContents;
cacheContents = function (p, w) { // Scavenger: half as much ammo again and a sample on top
  const q = armCache0(p, w); if (!armourHas('scavenge')) return q;
  q.fraction *= ARM.cache; q.ammo = p.weapons.reduce((n, wp) => n + reserveGain(wp, q.fraction), 0); q.samples++;
  q.label = [[q.ammo, 'MAG'], [q.dog, 'DOG'], [q.nades, 'NADE'], [q.stims, 'STIM'], [q.samples, 'SAMPLE']].filter(([n]) => n).map(([n, k]) => '+' + n + ' ' + k).join('  ·  ');
  return q;
};
const armRefund0 = refundPod;
refundPod = function (c, reason) { armRefund0(c, reason); if (ARMS.openId === c.id) { ARMS.fresh = true; ARMS.openId = null; } }; // a refused pod gives Opening Move back
const armPlayer0 = drawPlayer;
drawPlayer = function (p) { // Ghost: drawn see-through
  if (!(ARMS.ghost > 0) || p.dead) { armPlayer0(p); return; }
  ctx.save(); ctx.globalAlpha *= 0.3 + 0.7 * clamp(1 - ARMS.ghost / 0.5, 0, 1) + 0.06 * Math.sin(G.t * 9); armPlayer0(p); ctx.restore();
};

/* ---------- Weaponry terminal ---------- */
Object.assign(WPY_BLURB, {
  magpie: 'Light scavenger\'s kit, all hooks and bags. Your kills sometimes drop a magazine or a grenade, and supply caches hold more.',
  whisper: 'A hooded shroud over light plates. After a silent takedown you are almost unseen for 3 s, until you shoot. Hunters give up sooner.',
  sapper: 'A powered harness for heavy lifting. Grenades and beacons fly a third farther, and support weapons no longer slow you.',
  oathlast: 'Sealed with an oath. The first hit that should kill you, each life, leaves you standing with 25 HP and 3 s of grace.',
  rampart: 'A walking wall. Stand still to brace: steadier aim, less damage from the front and nothing knocks you down.',
  cinder: 'Plates over a burning bed. A big hit sets it off, scorching and shoving whatever is close. Fire only does half damage.',
});

/* ---------- emblems (64x64, the style of AS_BODY in 10-hud) ---------- */
Object.assign(AS_BADGE, {
  magpie: 'M32 3L58 14 54 44 32 61 10 44 6 14z',
  whisper: 'M32 2.5C50 6 60 20 60 34 60 50 47 61.5 32 61.5S4 50 4 34C4 20 14 6 32 2.5z',
  sapper: 'M5 5h54v40L45 59H5z',
  oathlast: 'M32 2.5L42 9h15v26c0 13-11 22-25 26.5C18 57 7 48 7 35V9h15z',
  rampart: 'M4 14V5h12v6h10V5h12v6h10V5h12v36L46 60H18L4 41z',
  cinder: 'M32 2.5l10 10 15-3-3 15 7.5 8-7.5 8.5 3 14.5-15-3-10 9-10-9-15 3 3-14.5L2.5 32.5l7.5-8-3-15 15 3z',
});
Object.assign(AS_BODY, {
  magpie: // light looter: goggles on the brow, feather blades behind one ear, hanging bags; insignia: a coin with a feather cut
    '<path d="M20 37h24l5 8-1.5 15h-31L15 45z" fill="url(#as-m)"/><path d="M11 47h9v10h-8zM44 47h9l-1 10h-8z" fill="url(#as-d)"/><path d="M11 49.5h9M44 49.5h9" stroke="var(--ac)" stroke-width="1.6"/>' +
    '<path d="M44 21L60 6l-3 9zM45 24l17-9-5 8zM45 27.5l15-4-6 6z" fill="#e4e7ea"/><path d="M56 9.5L60 6l-3 9zM58 17.5l4-2.5-5 8zM56 24.5l4-1-6 6z" fill="var(--ac)"/>' +
    '<path d="M32 8c-8 0-13 5.5-13 13v13h26V21c0-7.5-5-13-13-13z" fill="url(#as-m)"/><path d="M21 27h22v3.5H21z" fill="url(#as-v-ID)" filter="url(#as-gl)"/>' +
    '<path d="M18.5 18h27" stroke="#4a3a2c" stroke-width="3.2"/><circle cx="26" cy="18" r="5" fill="url(#as-d)" stroke="#a58a4c" stroke-width="1.6"/><circle cx="38" cy="18" r="5" fill="url(#as-d)" stroke="#a58a4c" stroke-width="1.6"/><circle cx="26" cy="18" r="2.8" fill="var(--sc)" filter="url(#as-gl)"/><circle cx="38" cy="18" r="2.8" fill="var(--sc)" filter="url(#as-gl)"/>' +
    '<g class="as-ins" filter="url(#as-gl)"><circle cx="32" cy="48" r="6.5" fill="none" stroke="var(--sc)" stroke-width="1.8"/><path d="M28.5 52c0-5 2-8 7-8.5-.5 5-3 7.5-7 8.5z" fill="var(--sc)"/></g>',
  whisper: // light shade: a deep hood, only the slit lit, a ragged mantle; insignia: a crescent over the clasp
    '<path d="M9 45c4-8 12-11 23-11s19 3 23 11l-2 14-5-4-4 6-6-5-6 5-6-5-6 5-4-6-6 4z" fill="url(#as-c)"/><path d="M11.5 47c4-6.5 10.5-9.5 20.5-9.5S48.5 40.5 52.5 47" stroke="var(--ac)" stroke-width="1.4" fill="none"/>' +
    '<path d="M33 3c9 3 17 11 17 23 0 6-2 11-5 14H19c-3-3-5-8-5-14C14 13 23 6 33 3z" fill="url(#as-c)" stroke="#59627a" stroke-width="1"/><path d="M32 12.5c-7.5 1-11.5 7-11.5 14 0 5 1.5 8.5 4 11h15c2.5-2.5 4-6 4-11 0-7-4-13-11.5-14z" fill="#07090d"/>' +
    '<path d="M24 26.5l7 1.8h2l7-1.8-1.5 3.7-6 .9h-1l-6-.9z" fill="url(#as-v-ID)" filter="url(#as-gl)"/><path d="M20 15c3-4.5 7-7.5 12-9.5" stroke="rgba(255,255,255,.3)" stroke-width="1" fill="none"/>' +
    '<path class="as-ins" filter="url(#as-gl)" d="M35.5 41.5a6.5 6.5 0 1 0 0 11.5 7.5 7.5 0 0 1 0-11.5z" fill="var(--sc)"/>',
  sapper: // medium engineer: a lifting frame with a ram over one shoulder, a rangefinder; insignia: an arc that lands far off
    '<path d="M17 35h30l6 8.5-2 17H13l-2-17z" fill="url(#as-m)"/><path d="M7 58V40l7-8h4v5l-5 6v15zM57 58V40l-7-8h-4v5l5 6v15z" fill="#c9962a"/><path d="M7 47h6M51 47h6" stroke="#14171b" stroke-width="2"/><circle cx="13" cy="37" r="4" fill="url(#as-d)" stroke="var(--ac)" stroke-width="1.4"/><circle cx="51" cy="37" r="4" fill="url(#as-d)" stroke="var(--ac)" stroke-width="1.4"/>' +
    '<path d="M48 27l4-17h6l-4 18z" fill="#c9962a"/><path d="M53.5 10l1.2-6h2.6l-1.3 6z" fill="#cdd4dc"/><path d="M49.5 21h6M50.5 16.5h6" stroke="#14171b" stroke-width="1.6"/>' +
    '<path d="M32 7c-9 0-14.5 5.5-14.5 13.5V33h29V20.5C46.5 12.5 41 7 32 7z" fill="url(#as-m)"/><path d="M30.3 7.2h3.4V14h-3.4z" fill="var(--ac)"/><path d="M21 21h22v5.5H21z" fill="url(#as-v-ID)" filter="url(#as-gl)"/><path d="M17 13.5h11v8H17z" fill="url(#as-d)"/><circle cx="22.5" cy="17.5" r="2.8" fill="#5fe0ff" filter="url(#as-gl)"/>' +
    '<g class="as-ins" filter="url(#as-gl)"><path d="M21 54c2-11 14-14 20-4" fill="none" stroke="var(--sc)" stroke-width="2" stroke-dasharray="3.5 2"/><path d="M37 50h8l-4 6z" fill="var(--sc)"/><circle cx="21" cy="54.5" r="2.2" fill="var(--sc)"/></g>',
  oathlast: // medium zealot: a crest worn ear to ear, oath papers under wax seals; insignia: a heart that is still lit
    '<path d="M8 27C9 11 19 3.5 32 3.5S55 11 56 27l-6-1-1.5-5-3 3.5L43 18l-3.5 3.5L36.5 16 32 20l-4.5-4-3 5.5L21 18l-2.5 6.5-3-3.5L14 26z" fill="var(--ac)"/><path d="M12 22l5-4M16 14l5 5M23 8.5l3 7M32 6v8M41 8.5l-3 7M48 14l-5 5M52 22l-5-4" stroke="rgba(0,0,0,.35)" stroke-width="1.2"/>' +
    '<path d="M16 36h32l6 8.5-2 16H12l-2-16z" fill="url(#as-m)"/><path d="M9.5 41h8v15l-4-1.5-4 2zM46.5 41h8v15.5l-4-2-4 1.5z" fill="#e4d9b6"/><path d="M11 46h5M11 48.5h5M11 51h3.5M48 46h5M48 48.5h5M49.5 51H53" stroke="#6b5a3a" stroke-width=".9"/><circle cx="13.5" cy="41.5" r="2.8" fill="var(--sc)"/><circle cx="50.5" cy="41.5" r="2.8" fill="var(--sc)"/>' +
    '<path d="M32 12c-8.5 0-13 5-13 12.5V34h26v-9.5C45 17 40.5 12 32 12z" fill="url(#as-m)"/><path d="M19 23h26v2.5H33.6V34h-3.2v-8.5H19z" fill="#b08d45"/><path d="M22 26.5h7.5V30H23zM42 26.5h-7.5V30H41z" fill="url(#as-v-ID)" filter="url(#as-gl)"/>' +
    '<path class="as-ins" filter="url(#as-gl)" d="M32 56c-5-3.5-7.5-6.5-7.5-10a3.7 3.7 0 0 1 7.5-1.2 3.7 3.7 0 0 1 7.5 1.2c0 3.5-2.5 6.5-7.5 10z" fill="var(--sc)"/>',
  rampart: // heavy wall: a notched gorget up to the visor, slab shoulders; insignia: a wall holding against an arrow
    '<path d="M1.5 27h14v18l-14 3zM62.5 27h-14v18l14 3z" fill="#c9c3b1"/><path d="M1.5 33h14M1.5 39.5h14M62.5 33h-14M62.5 39.5h-14" stroke="#4d4a40" stroke-width="1.2"/><path d="M6.5 27h4v19l-4 .9zM57.5 27h-4v19l4 .9z" fill="var(--ac)"/>' +
    '<path d="M14 38h36l6 7-3 16H11L8 45z" fill="url(#as-m)"/><path d="M32 6c-9 0-14 5.5-14 13v14h28V19c0-7.5-5-13-14-13z" fill="url(#as-m)"/><path d="M22 7.5h20v5H22z" fill="#c9c3b1"/><path d="M29.5 7.5h5v5h-5z" fill="var(--ac)"/><path d="M21 19.5h22V24H21z" fill="url(#as-v-ID)" filter="url(#as-gl)"/>' +
    '<path d="M12 41V27h6v4h6v-4h5v4h6v-4h5v4h6v-4h6v14z" fill="#c9c3b1"/><path d="M12 36.5h40" stroke="var(--ac)" stroke-width="1.8"/><path d="M12 41h40" stroke="#4d4a40" stroke-width="1.4"/>' +
    '<g class="as-ins" filter="url(#as-gl)" fill="var(--sc)"><path d="M33 45h4.5v5H33zM33 51.5h4.5v5H33zM39 45h4.5v5H39zM39 51.5h4.5v5H39z"/><path d="M19.5 49.5h7V46l5 5-5 5v-3.5h-7z"/></g>',
  cinder: // heavy furnace: two hot stacks, reactive bricks over embers; insignia: a flame
    '<path d="M9 31V9h6v22zM49 31V9h6v22z" fill="url(#as-d)"/><path d="M8 7h8v4H8zM48 7h8v4h-8z" fill="#2a2e34"/><path d="M9.5 11.5h5v2h-5zM49.5 11.5h5v2h-5z" fill="#ffae4a" filter="url(#as-gl)"/><path d="M9 18h6M9 23h6M49 18h6M49 23h6" stroke="var(--ac)" stroke-width="1.6"/>' +
    '<path d="M2.5 32h15v14h-15zM61.5 32h-15v14h15z" fill="var(--sc)"/><path d="M3 32.5h6.5v6H3zM10.7 32.5H17v6h-6.3zM3 39.7h6.5v6H3zM10.7 39.7H17v6h-6.3zM61 32.5h-6.5v6H61zM53.3 32.5H47v6h6.3zM61 39.7h-6.5v6H61zM53.3 39.7H47v6h6.3z" fill="#5a4c43" stroke="#2a221d" stroke-width=".7"/>' +
    '<path d="M15 35h34l6 9-3 17H12L9 44z" fill="url(#as-m)"/><path d="M32 5c-10 0-15.5 6-15.5 15v13h31V20C47.5 11 42 5 32 5z" fill="url(#as-m)"/><path d="M24 6.5h7v6h-7zM33 6.5h7v6h-7z" fill="#5a4c43" stroke="#ff8a3a" stroke-width=".8"/>' +
    '<path d="M21 18.5h22l-1.5 5h-19z" fill="url(#as-v-ID)" filter="url(#as-gl)"/><path d="M25 27v5M29 27v5M33 27v5M37 27v5" stroke="#14171b" stroke-width="1.8"/><path d="M17 16h30" stroke="var(--ac)" stroke-width="1.5"/>' +
    '<path class="as-ins" filter="url(#as-gl)" d="M32.5 38c1 5 6.5 7 6.5 12.5a7 7 0 0 1-14 0c0-3 1.5-4.5 3-7 .8 2 1.5 2.7 2.7 3.2.3-3.5.3-6 1.8-8.7zm-.5 11c-2 2-2.5 3-2.5 4.2a2.5 2.5 0 0 0 5 0c0-1.2-.7-2.2-2.5-4.2z" fill="var(--sc)" fill-rule="evenodd"/>',
});

/* ---------- boosters: loadout cards and glyphs ---------- */
Object.assign(LO_BOOST, {
  opener: { tag: 'FAST FIRST CALL', fam: 'STRATAGEMS', fx: [['FIRST CALL-IN', '10 SEC'], ['FALCON', 'CHARGE KEPT'], ['RENEWS', 'EACH LIFE']], tr: ['Stratagems', 'Once a life'] },
  hardland: { tag: 'PODS HIT HARD', fam: 'COMBAT', fx: [['SHOCK WAVE', '17 M'], ['STUN', '1.6 SEC'], ['WORKS ON', 'EVERY POD']], tr: ['Stratagems', 'Stun', 'Crowd control'] },
  cornered: { tag: 'KILL TO RECOVER', fam: 'SURVIVAL', fx: [['BELOW', '35 HP'], ['EACH KILL', '+5 HP'], ['STAMINA', 'REFILLED']], tr: ['Survival', 'Your own kills'] },
});
Object.assign(LO_BOOST_ICON, {
  opener: '<path d="M24 7a18 18 0 1 1-17.5 13.7l5 1.2A13 13 0 1 0 24 12z"/><path class="h" d="M26 2v15l-11-7.5z"/><path class="h" d="M19 20l8-3v17h-5V23l-3 1z"/>',
  hardland: '<path d="M18 2h12l3 6v13l-9 8-9-8V8z"/><path class="h" d="M18 10h12v4H18z"/><path d="M4 32c5 6 12 8 20 8s15-2 20-8l-3-1.5C36 35 30 36.5 24 36.5S12 35 7 30.5z"/><path class="h" d="M1 38c6 6 14 9 23 9s17-3 23-9l-2.5-1.5C39 41.5 32 44 24 44S9 41.5 3.5 36.5z"/>',
  cornered: '<path d="M4 4h8v32h32v8H4z"/><path class="h" d="M29 32c-7-5-11-9-11-14a5.7 5.7 0 0 1 11-2 5.7 5.7 0 0 1 11 2c0 5-4 9-11 14z"/><path d="M27 17h4v4h4v3.5h-4v4h-4v-4h-4V21h4z"/>',
});
Object.assign(MENU_ART.BOOS, {
  opener: '<path d="M24 8A18 18 0 1 1 6.7 21L11.5 22.4A13 13 0 1 0 24 13Z" fill="B"/><path d="M27 2.5V18.5L14.5 10.5Z" fill="H"/><path d="M19 22L26.5 18.5V36H21.5V25L19 26Z" fill="H"/><path d="M12 41H36V44.5H12Z" fill="S"/>',
  hardland: '<path d="M18 2H30L33 8V20L24 29L15 20V8Z" fill="B"/><rect x="17" y="9" width="14" height="4" fill="H"/><rect x="22" y="13" width="4" height="9" fill="S"/><path d="M7 30C12 35 18 36.5 24 36.5S36 35 41 30L44 32C39 38 32 40.5 24 40.5S9 38 4 32Z" fill="S"/><path d="M3 37.5C9 42 16 43.5 24 43.5S39 42 45 37.5L47 40C41 45.5 33 47.5 24 47.5S7 45.5 1 40Z" fill="H"/><path d="M8 12L12 20M40 12L36 20" fill="none" stroke="H" stroke-width="2" stroke-linecap="round"/>',
  cornered: '<path d="M4 4H11V37H44V44H4Z" fill="B"/><path d="M4 12H11M4 20H11M4 28H11M19 37V44M27 37V44M35 37V44" fill="none" stroke="K" stroke-width="1.4"/><path d="M29 33C21 27 16.5 23 16.5 17A6.3 6.3 0 0 1 29 14.5A6.3 6.3 0 0 1 41.5 17C41.5 23 37 27 29 33Z" fill="H"/><path d="M27.3 15.5H30.7V19H34.2V22.4H30.7V26H27.3V22.4H23.8V19H27.3Z" fill="K"/>',
});
