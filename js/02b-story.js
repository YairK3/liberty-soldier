/* ===================== story: the Chorus campaign (all original text) ===================== */
/* Liberty Command (SDV Unbroken Oath, Cmdr Varga, ship AI "Oath Actual") vs the Brood, whose hives hum one tone: the Chorus.
   The Tollmen (private salvage fleet) are the human villains. The chapter follows SAVE.sector; past the last one it loops as "Second Verse". */
const STORY = [
  { title: 'Landfall', sub: 'Chapter 1',
    uplink: ['Uplink 1: a single low tone, repeating. Probably nothing.', 'Uplink 2: the tone repeats every 41 seconds. Probably nothing.', 'Uplink 3: the tone is in every hive on record. Probably nothing.'],
    win: ['Varga: "Good work. The tone is a geological artefact. Please stop asking."', 'Oath Actual: "Mission logged. The tone was logged twice."'], lose: ['Varga: "Another pod lost to the Brood. Liberty is patient."', 'Oath Actual: "Reinforcements are on the way. So is the tone."'],
    end: 'Varga admits the tone is "probably nothing". Your uplink logs go to a sealed room aboard the Oath.' },
  { title: 'The Tone', sub: 'Chapter 2',
    uplink: ['Decoded: the tone counts down. The number is falling.', 'Decoded: the count is shared across hives, like a roll call.', 'Decoded: Warden script on the terminal base: "Answer when called."'],
    win: ['Varga: "The count dropped again. I am told that is a good sign. I am told many things."', 'Oath Actual: "Someone beat us to the caches. Someone with better boots."'], lose: ['Varga: "The Brood answered the call faster than we did."', 'Oath Actual: "I recommend not dying near the ruins."'],
    end: 'Salvage pods marked with a toll-house seal. The Tollmen are real, and they were here first.' },
  { title: 'Cold Accounts', sub: 'Chapter 3',
    uplink: ['Ledger found: samples sold by the crate. Buyer: the Tollmen.', 'Ledger found: hive growth tied to Tollmen deliveries.', 'Ledger found: your own squad number is on a price list.'],
    win: ['Varga: "Evidence extracted. Command wants it gone. I filed it under liberty."', 'Oath Actual: "The Tollmen noticed you. Take that as a compliment."'], lose: ['Varga: "They profit when we fail. Please do not oblige them."', 'Oath Actual: "Samples left behind are samples sold. Noted with distaste."'],
    end: 'Varga hands you the ledger. You decide whether it reaches the fleet. It does.' },
  { title: 'The Long Note', sub: 'Chapter 4',
    uplink: ['The tone slows. Someone is nearly through.', 'The hives go quiet, all at once, to listen.', 'The song resolves. Then a second line begins.'],
    win: ['Varga: "The note held. Something out there heard it. Something answered."', 'Oath Actual: "I have no joke for this one."'], lose: ['Varga: "The song went on without us. It always does."', 'Oath Actual: "We will try the verse again."'],
    end: 'The Chorus ends, and a harder second verse begins from deeper space. The war goes on.' },
  { title: 'Second Verse', sub: 'Chapter 5+',
    uplink: ['A new line of the Chorus decodes.', 'The second verse repeats across the sector.', 'The verse ends on a rising note. Whatever sang it is closer.'],
    win: ['Varga: "Another verse closed. The Tollmen will bid on the next."', 'Oath Actual: "Mission logged. Humming resumes."'], lose: ['Varga: "Liberty is patient. The Brood less so."', 'Oath Actual: "I will keep the lights on."'],
    end: 'Another verse closes. The song is not finished, and neither is the Oath.' },
];
function chapter() { return STORY[Math.min(Math.max(SAVE.sector || 1, 1), STORY.length) - 1]; }
function storyPick(arr, i) { return arr[Math.abs(i | 0) % arr.length]; }
function storyUplink(n) { return storyPick(chapter().uplink, n); }
function storyDebrief(win) { const c = chapter(); return storyPick(win ? c.win : c.lose, G.level + (win ? 0 : 1)); }
function storyIntroLine() { const c = chapter(); return c.sub.toUpperCase() + ' · ' + c.title.toUpperCase(); }
/* the chapter that just ended (the sector counter already moved on) */
function storyEnd() { const s = Math.max((SAVE.sector || 2) - 1, 1); return STORY[Math.min(s, STORY.length) - 1]; }
