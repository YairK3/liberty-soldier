# Pacing: how enemies arrive over a mission

Code: `js/06g-pacing.js` (header = the contract). Profile per mission: `pace` in `CAMP_PLAN`. Test: `node tests/enemy-pacing.mjs`.

**Before**: nothing was sent over time. Enemies stood on the map, nests near the soldier dripped guards, and a unit that saw him could call a breach.
**Now** a director runs one loop: rest, warning, peak, fade, rest. The rest clock only runs while things are quiet, so a fight he starts himself (or a breach
somebody called) counts as the peak. A peak that hurt is followed by a longer rest and a smaller one next.

| pace | what comes | from | warning | rest (s) |
|---|---|---|---|---|
| calm | 2-3 small ones, only after the first uplink on mission 1 | ahead | 4 s | 80-105 |
| hunted | 3 runners, again and again | behind | 3 s | 26-40 |
| swarm | one breach of small ones, 9 s later a tail on foot | any side | 9 s, rumble, countdown | 100-130 |
| ambush | 5 lying in wait, all wake at once; he can go round them | ahead | "something lies ahead" | 62-92 |
| hunt | 4 mixed | from the Cantor, so the arrow points at it | 4 s | 50-70 |
| stealth | nothing, unless hunted for 2.5 s: then 9 s to silence the witnesses, else a search party goes to where he was last seen | any side | 9 s, countdown | 40-55 |
| siege | two waves from one side, the next time from the other; every third peak with a heavy | side to side | 4 s | 44-60 |
| war | two drops at once (three on Hard) | opposite sides | 4 s, countdown | 58-80 |
| boss | a heavy with one or two small ones | from the boss | 4 s | 70-95 |

**Left alone**: `PACE.trace` (0..1) is how plain his trail is. Being seen or loud shots fill it, running and driving lay one, sneaking wipes it.
Below 0.5, or while he sneaks unseen, nobody is sent. As long as no enemy has seen him, those who are sent only come to look, and there are no drops.

**Quiet**: an objective's own defence (`evtDefence`, module hook `busy(w)`), surprise events, `paceHold(s)`, 22 s after a death, extraction.
**Off**: Blitz, Eradication, elite missions, arcade, range, tutorial.

**Nests**: each has a character (`NEST_KIN`: pit, den, bed, court) that sets its extra guards, what it sends and how fast; the nearest is always the plain one.
To pay for the attacks, nests send guards at 65-90% of the old speed and a caller's breach is 70-90% of its old size (`nest`, `call`).
Every nest beyond `nestNeed` pays 2 samples (+1 rare for the last) and makes rests 30% longer and packs smaller.

## Tuning

- `node tests/enemy-pacing.mjs curves 8 [pace]`: eight minutes of a walking, shooting soldier on the same map in every profile, one character per 10 s.
- `node tests/playtest.mjs 5 --pace --pause=10 [--nopace]`: a whole mission with the bot, with and without the director. The bot's missions last 3-8 minutes, a person's 8-15, so it sees fewer peaks.
