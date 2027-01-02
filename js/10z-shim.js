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
const pauseFade = () => {}; // faded long pause / result columns; 10g-results still calls it
