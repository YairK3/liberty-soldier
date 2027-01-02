/* TEMPORARY: names of the deleted goal tracker, kit check, guide and old frame, so half-converted screens still load.
   No finished screen may use anything in here. Deleted at the end of the menu clean-up. */
const GUIDE = { bind() {}, step() {}, end() {} };
const PREP = { undo: null };
let goalEnd = null;
function buyMoment() { TERM.chrome(true); }
const goalTabs = (t, l) => l, goalLook = () => {}, goalMod = () => null, goalCost = () => null, goalSuggest = () => null, goalInfo = () => ({ name: '', cost: { c: 0, r: 0 }, frac: 0 }), goalBar = () => '', goalPrice = () => '', goalPinBtn = () => '', goalShort = () => '', goalPin = () => {}, goalGo = () => {};
const prepSeenInit = () => {}, prepReadyHtml = () => '', prepReadySync = () => {}, prepSaw = () => {}, prepOrder = l => l, prepCardExtra = () => '', prepPinHtml = () => '', prepLifts = () => [], prepLabel = k => k;
Object.assign(TERM, { foot() {}, fit() {}, compare: false, setCompare() {}, catTabs: () => '', catBar: () => '', catId: null });
TERM.st.cats = {};
/* names of the removed briefing (10-hud), tooltips, campaign dialogs and operation cards that older screen code still calls */
const MTIP = { prepare() {}, hide() {} };
function bindLoadout() { TERM.chrome(); const b = $('playBtn'); if (b) b.disabled = !SAVE.loadout.length; }
const bindSetup = () => {}, legacyBriefParts = () => ({ loadout: '' }), showPrimaryPreview = () => {}, shipBpHtml = () => '';
const frontLastHtml = () => '', frontGain = () => '', opResHtml = () => '';
