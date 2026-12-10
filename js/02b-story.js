/* ===================== story: the Chorus campaign (all original text) ===================== */
/* Liberty Command (SDV Unbroken Oath, Cmdr Varga, ship AI "Oath Actual") vs the Brood, whose hives hum one tone: the Chorus.
   The Tollmen (private salvage fleet) are the human villains. The chapter follows SAVE.sector; past the last one it loops as "Second Verse". */
const STORY = [
  { title: 'Landfall', sub: 'Chapter 1',
    intel: ['Commander Varga: "Routine hive clearance. Do not read anything into the humming."', 'Varga: "Command logs your uplinks as data. Nobody has listened to it. Yet."', 'Oath Actual: "I have noted the tone. I have also noted that I was told not to note it."'],
    uplink: ['Uplink 1: a single low tone, repeating. Probably nothing.', 'Uplink 2: the tone repeats every 41 seconds. Probably nothing.', 'Uplink 3: the tone is in every hive on record. Probably nothing.'],
    win: ['Varga: "Good work. The tone is a geological artefact. Please stop asking."', 'Oath Actual: "Mission logged. The tone was logged twice."'], lose: ['Varga: "Another pod lost to the Brood. Liberty is patient."', 'Oath Actual: "Reinforcements are on the way. So is the tone."'],
    end: 'Varga admits the tone is "probably nothing". Your uplink logs go to a sealed room aboard the Oath.' },
  { title: 'The Tone', sub: 'Chapter 2',
    intel: ['Varga: "Analysts decoded the tone. It is a count. Do not ask me what it counts."', 'Oath Actual: "Ruins on the surface are older than Liberty Command. They are not ours."', 'Varga: "Salvage pods turn up on every landing. Nobody here launched them."'],
    uplink: ['Decoded: the tone counts down. The number is falling.', 'Decoded: the count is shared across hives, like a roll call.', 'Decoded: Warden script on the terminal base: "Answer when called."'],
    win: ['Varga: "The count dropped again. I am told that is a good sign. I am told many things."', 'Oath Actual: "Someone beat us to the caches. Someone with better boots."'], lose: ['Varga: "The Brood answered the call faster than we did."', 'Oath Actual: "I recommend not dying near the ruins."'],
    end: 'Salvage pods marked with a toll-house seal. The Tollmen are real, and they were here first.' },
  { title: 'Cold Accounts', sub: 'Chapter 3',
    intel: ['Varga: "The Tollmen buy samples from the dead. Do not leave any. For their sake or ours."', 'Oath Actual: "Tollmen bait stations are feeding the hives. Bigger bugs, bigger invoices."', 'Varga: "I have been ordered to bury this report. I am reading it to you instead."'],
    uplink: ['Ledger found: samples sold by the crate. Buyer: the Tollmen.', 'Ledger found: hive growth tied to Tollmen deliveries.', 'Ledger found: your own squad number is on a price list.'],
    win: ['Varga: "Evidence extracted. Command wants it gone. I filed it under liberty."', 'Oath Actual: "The Tollmen noticed you. Take that as a compliment."'], lose: ['Varga: "They profit when we fail. Please do not oblige them."', 'Oath Actual: "Samples left behind are samples sold. Noted with distaste."'],
    end: 'Varga hands you the ledger. You decide whether it reaches the fleet. It does.' },
  { title: 'The Long Note', sub: 'Chapter 4',
    intel: ['Oath Actual: "The Chorus is not a weapon. It is a distress call, and the hives are answering."', 'Varga: "Every nest you seal silences a voice. I need you to know that before you go down."', 'Varga: "One last uplink. Hold it until the song ends. I will not order you to listen. But listen."'],
    uplink: ['The tone slows. Someone is nearly through.', 'The hives go quiet, all at once, to listen.', 'The song resolves. Then a second line begins.'],
    win: ['Varga: "The note held. Something out there heard it. Something answered."', 'Oath Actual: "I have no joke for this one."'], lose: ['Varga: "The song went on without us. It always does."', 'Oath Actual: "We will try the verse again."'],
    end: 'The Chorus ends, and a harder second verse begins from deeper space. The war goes on.' },
  { title: 'Second Verse', sub: 'Chapter 5+',
    intel: ['Varga: "The signal has a second line. The hives are louder. Command calls this progress."', 'Oath Actual: "Different tone, same hunger. Same ship, same oath."', 'Varga: "Whatever is calling, we answer on our terms."'],
    uplink: ['A new line of the Chorus decodes.', 'The second verse repeats across the sector.', 'The verse ends on a rising note. Whatever sang it is closer.'],
    win: ['Varga: "Another verse closed. The Tollmen will bid on the next."', 'Oath Actual: "Mission logged. Humming resumes."'], lose: ['Varga: "Liberty is patient. The Brood less so."', 'Oath Actual: "I will keep the lights on."'],
    end: 'Another verse closes. The song is not finished, and neither is the Oath.' },
];
const ORDER_FLAVOR = {
  hunter: 'Hunters scout for the Tollmen bait. Thin them.', brute: 'Brutes guard the loudest hives. Break them.', charger: 'Chargers come when the tone peaks. Stop them early.',
  spitter: 'Spitters foul the uplink sites. Clear the air.', holes: 'Every sealed hole is one less voice in the Chorus.', caches: 'Supply caches keep soldiers alive. Keep them out of Tollmen hands.',
  extract: 'Command counts returning boots. Bring yours home.', samples: 'Samples carried home are samples the Tollmen do not sell.',
};
function chapter() { return STORY[Math.min(Math.max(SAVE.sector || 1, 1), STORY.length) - 1]; }
function storyPick(arr, i) { return arr[Math.abs(i | 0) % arr.length]; }
function storyIntel() { return storyPick(chapter().intel, SAVE.level - 1); }
function storyUplink(n) { return storyPick(chapter().uplink, n); }
function storyDebrief(win) { const c = chapter(); return storyPick(win ? c.win : c.lose, G.level + (win ? 0 : 1)); }
function storyIntroLine() { const c = chapter(); return c.sub.toUpperCase() + ' · ' + c.title.toUpperCase(); }
/* the chapter that just ended (the sector counter already moved on) */
function storyEnd() { const s = Math.max((SAVE.sector || 2) - 1, 1); return STORY[Math.min(s, STORY.length) - 1]; }
/* the Tithe (machine missions, 04f-machines): collection engines the Tollmen built to strip planets the Brood had emptied.
   They were told to collect. Nobody told them when to stop. Shown instead of the Chorus intel line on machine missions. */
const TITHE_INTEL = [
  'Oath Actual: "Machine traffic below. The Tollmen built them to collect debts. They have started collecting planets."',
  'Varga: "The Tithe does not hate you. It has assessed you. That is worse."',
  'Oath Actual: "Every Tithe unit carries a ledger. Your squad is in it, under liabilities."',
  'Varga: "Fabricators build them on site. A grenade in every vent closes the account."',
  'Oath Actual: "The Tollmen stopped paying them. The Tithe kept the invoices, and the guns."',
];
function titheIntel(level) { return storyPick(TITHE_INTEL, level - 1); }
/* the Coda (third faction, 04h-coda): the Chorus was a distress call, and they are what answered it. Glass-shelled minds from deeper
   space that think in light. They came to end the song, and everyone who heard it. Shown instead of the Chorus intel on Coda missions. */
const CODA_INTEL = [
  'Oath Actual: "The Chorus had an answer. It arrived in glass, and it is not friendly."',
  'Varga: "They call themselves nothing. We call them the Coda, because they mean to end the song."',
  'Oath Actual: "Their shields shrug off rifle fire. Explosives and arc do not get shrugged off."',
  'Varga: "Spires tune the rifts they walk out of. Break the prongs and the spire goes quiet."',
  'Oath Actual: "A Requiem\'s heart opens after it fires. I suggest being behind it when it does."',
];
