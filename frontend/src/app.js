import { allows, startAccess } from "./access.js";
import { correctHarmony, harmonize } from "./harmony.js";
import { importDocument, pdfPageImages } from "./import.js";
import { loadVoiceTake, voiceRangeLabel } from "./saved-voice.js";
import { exportMidi } from "./midi.js";
import {
  assignInstrumentStaves,
  assignVoiceStaves,
  instrumentGroups,
  instrumentTracks,
  isPianoReduction,
  voiceIds,
  voiceTracks,
} from "./isolate.js";
import { attachScore, renderScorePdf } from "./pdf.js";
import { Performance, mp3Bytes } from "./playback.js";
import { loadNeuralVoices } from "./neural.js";
import { transcribe } from "./sing.js";
import { LYRIC_COLORS, LYRIC_FONTS, LYRIC_HIGHLIGHTS, cartoucheLook, creditLook, frameAt, hitAt, lyricLook, renderScore } from "./render.js";
import {
  addChordPitch,
  addMeasure,
  addPart,
  addStaffGroup,
  addInstruments,
  addInstrumentSide,
  addPrelude,
  addInterlude,
  clampPreludeLine,
  borrowInto,
  passageSpans,
  staveOnMeasure,
  systemCount,
  systemIndex,
  insertMeasures,
  addStave,
  addWriting,
  cartoucheOf,
  cartoucheStyleAt,
  creditStyleOf,
  styleCartouche,
  styleCartoucheSelection,
  styleCredit,
  writeCartouche,
  capturePassage,
  combineVoices,
  separateVoices,
  cloneEvents,
  cloneScore,
  copyLyricLine,
  nextLyricLine,
  endSongLine,
  songEndMeasure,
  pasteLyricLine,
  readLyric,
  writeLyric,
  writeWriting,
  createExample,
  createScore,
  exportJson,
  deleteEvents,
  deleteMeasure,
  deleteWriting,
  exportAbc,
  exportMusicXml,
  findLocation,
  insertAfter,
  insertEvent,
  insertEvents,
  isScore,
  makeEvent,
  mergeScores,
  moveWriting,
  nameVoices,
  pastePassage,
  reflowFrom,
  restEvents,
  removeChordPitch,
  restMeasures,
  hideRests,
  neighborNote,
  noteIndexBefore,
  removeStave,
  removeSystems,
  isInstrumentStave,
  removeInstrumentStaves,
  clearChords,
  setMeter,
  staveNotes,
  shiftEvent,
  shiftPitch,
  insertionAfter,
  stepCursor,
  togglePitch,
  uid,
} from "./score.js";
import { LANGUAGES } from "./languages.js";
import { SINGER_ORDER, SINGERS, singerIdFor } from "./voice.js";
import {
  ARTICULATIONS,
  CLEFS,
  DURATIONS,
  DYNAMICS,
  INSTRUMENTS,
  INSTRUMENT_GROUPS,
  KEYS,
  METERS,
  PARTS,
  PART_GROUPS,
  STAFF_GROUPS,
  NEUMES,
  ORNAMENTS,
  SOLFEGE,
  closestPitch,
  pitchFromNoteLine,
  stepPitch,
  stepSemitone,
} from "./theory.js";

const LIBRARY = "lutrin.library.v1";
const CLOSED = "lutrin.closed.v1";
const NAMES = ["c", "c#", "d", "d#", "e", "f", "f#", "g", "g#", "a", "a#", "b"];
const player = new Performance();
let voiceExporting = false;
let importedAudio = null;
let pinnedStatus = "";
player.volume = 0.9;

const songsEl = document.querySelector("#songs");
const scoreMenuEl = document.querySelector("#score-menu");
const scoreMenuToggle = document.querySelector("#score-menu-toggle");
const scoreEl = document.querySelector("#score");
const pianoEl = document.querySelector("#piano");
const statusEl = document.querySelector("#status");
const titleEl = document.querySelector("#title");
const composerEl = document.querySelector("#composer");
const arrangerEl = document.querySelector("#arranger");
const tempoEl = document.querySelector("#tempo");
const instrumentEl = document.querySelector("#instrument");
const choirEl = document.querySelector("#choir");
const voicesOnlyEl = document.querySelector("#voices-only");
const myVoiceEl = document.querySelector("#my-voice");
const neuralVoicesEl = document.querySelector("#neural-voices");
let neuralAvailable = false;
const voiceLevelsEl = document.querySelector("#voice-levels");
const voiceMixEl = document.querySelector("#voice-mix");
const voiceRowsEl = document.querySelector("#voice-rows");
const instrumentLevelsEl = document.querySelector("#instrument-levels");
const instrumentMixEl = document.querySelector("#instrument-mix");
const instrumentRowsEl = document.querySelector("#instrument-rows");
const languageEl = document.querySelector("#language");
const soloGenderEl = document.querySelector("#solo-gender");
const metronomeEl = document.querySelector("#metronome");
const loopEl = document.querySelector("#loop");
const volumeEl = document.querySelector("#volume");
const clefEl = document.querySelector("#clef");
const keyEl = document.querySelector("#key");
const meterEl = document.querySelector("#meter");
const staveEl = document.querySelector("#stave");
const instrumentLineEl = document.querySelector("#instrument-line");
const instrumentAddEl = document.querySelector("#instrument-add");
const instrumentScopeEl = document.querySelector("#instrument-scope");
const instrumentSystemsEl = document.querySelector("#instrument-systems");
const systemRemoveEl = document.querySelector("#system-remove");
const staffRemoveEl = document.querySelector("#staff-remove");
const borrowScoreEl = document.querySelector("#borrow-score");
const borrowSpanEl = document.querySelector("#borrow-span");
const dynamicEl = document.querySelector("#dynamic");
const lyricEl = document.querySelector("#lyric");
const writingEl = document.querySelector("#writing");
const lyricLineEl = document.querySelector("#lyric-line");
const lyricFontEl = document.querySelector("#lyric-font");
const lyricStyleEl = document.querySelector("#lyric-style");
const lyricFamilyEl = document.querySelector("#lyric-family");
const lyricSizeEl = document.querySelector("#lyric-size");
const lyricSizeValueEl = document.querySelector("#lyric-size-value");
const lyricPreviewEl = document.querySelector("#lyric-preview");
const cartoucheEl = document.querySelector("#cartouche");
const cartoucheOpenEl = document.querySelector("#cartouche-open");
const cartoucheStyleEl = document.querySelector("#cartouche-style");
const cartoucheFamilyEl = document.querySelector("#cartouche-family");
const cartoucheSizeEl = document.querySelector("#cartouche-size");
const cartoucheSizeValueEl = document.querySelector("#cartouche-size-value");
const cartouchePreviewEl = document.querySelector("#cartouche-preview");
const cartoucheColorPickEl = document.querySelector("#cartouche-color-pick");
const cartoucheBackgroundPickEl = document.querySelector("#cartouche-background-pick");
const cartoucheBorderPickEl = document.querySelector("#cartouche-border-pick");
const creditFontEl = document.querySelector("#credit-font");
const creditStyleEl = document.querySelector("#credit-style");
const creditFamilyEl = document.querySelector("#credit-family");
const creditSizeEl = document.querySelector("#credit-size");
const creditSizeValueEl = document.querySelector("#credit-size-value");
const creditPreviewEl = document.querySelector("#credit-preview");
const creditColorPickEl = document.querySelector("#credit-color-pick");
const creditBackgroundPickEl = document.querySelector("#credit-background-pick");
const chordEl = document.querySelector("#chord");
const fileEl = document.querySelector("#file");
const pdfFileEl = document.querySelector("#pdf-file");
const mediaFileEl = document.querySelector("#media-file");
const menuEl = document.querySelector("#menu");
const CARTOUCHE_BACKGROUNDS = [
  { id: "#fffaf2", label: "Papier" },
  { id: "#fff4d6", label: "Crème" },
  { id: "#f6c1cf", label: "Rose" },
  { id: "#c9ddff", label: "Bleu" },
  { id: "#b6e3c2", label: "Vert" },
  { id: "#221c16", label: "Encre" },
];

let score = null;
let staveId = null;
let selectedId = null;
let writingId = null;
let placingWriting = false;
let editingCartouche = false;
let creditKind = "composer";
let cartoucheRange = { start: 0, end: 0 };
let selectedPitch = null;
let cursor = { measureIndex: 0, eventIndex: 0 };
let advancedAfterFullMeasure = false;
let selectedMeasure = null;
let selection = null;
let clipboard = null;
let suppressScoreClick = false;
let hits = [];
let menuMeasure = 0;
let past = [];
let future = [];
const sessions = new Map();
let activeMidis = new Set();
let chordMode = false;
let tuplet = null;
let neumeDraft = null;
let hearing = null;
const entry = { duration: "q", dots: 0, accidental: null, step: null, octave: 4, pending: false, dynamic: "mf" };

fillInstruments();
fillLanguages();
fillSelect(clefEl, CLEFS.map((item) => [item.id, { treble: "𝄞", bass: "𝄢", alto: "𝄡", tenor: "𝄡", percussion: "♩" }[item.id] || item.label]));
fillSelect(keyEl, KEYS.map(([id]) => [id, id]));
fillSelect(meterEl, METERS.map((meter) => [meter, meter]));
fillSelect(dynamicEl, DYNAMICS.map((mark) => [mark, mark]));
fillParts();
fillInstrumentAdds();
const durationGlyph = {'w': '𝅝', 'h': '𝅗𝅥', 'q': '♩', '8': '♪', '16': '♬', '32': '𝅘𝅥𝅯', '64': '𝅘𝅥𝅰', '128': '𝅘𝅥𝅱'};
const accidentalGlyph = {'#': '♯', 'b': '♭', 'n': '♮', '##': '𝄪', 'bb': '𝄫'};
buildButtons("#durations", DURATIONS.map((item) => ({ cmd: "duration", value: item.id, label: durationGlyph[item.id], title: item.label })));
buildButtons("#neumes", NEUMES.map((item) => ({ cmd: "neume", value: item.id, label: item.label, title: item.title })));
buildButtons("#accidentals", Object.entries(accidentalGlyph).map(([value, label]) => ({ cmd: "accidental", value, label, title: value })));
buildButtons("#solfege", SOLFEGE.map(([value, label]) => ({ cmd: "pitch", value, label, title: label })));
buildButtons("#articulations", ARTICULATIONS.map((item) => ({
  cmd: "articulation",
  value: item.id,
  label: { "a.": "·", av: "′", "a>": ">", "a-": "–", "a^": "^", "a@a": "⌒", "a|": "∨", am: "∧" }[item.id],
  title: item.label,
})));
buildButtons("#ornaments", ORNAMENTS.map((item) => ({ cmd: "ornament", value: item.id, label: { tr: "tr", mordent: "m", turn: "♪" }[item.id], title: item.label })));

player.onframe = ({ active, midis }) => paintPlaying(active, new Set(midis));
player.onready = () => {
  if (player.state === "playing" && player.mode !== "file" && player.output?.paused) {
    statusEl.textContent = "Touchez Jouer encore.";
  }
};
player.onprogress = (text) => {
  if (text) statusEl.textContent = text;
};
player.onstop = () => {
  activeMidis = new Set();
  paintPlaying([], activeMidis);
  if (score) draw();
};

document.querySelector("#notice-close")?.addEventListener("click", () => hideNotice());
document.querySelector("#write-score").addEventListener("click", () => openScore(createScore()));
document.querySelector("#mic").addEventListener("click", toggleMic);
document.body.addEventListener("click", onClick);
pianoEl.addEventListener("click", onPiano);
scoreEl.addEventListener("click", onScore);
scoreEl.addEventListener("pointerdown", onPointerDown);
scoreEl.addEventListener("contextmenu", onContextMenu);
document.addEventListener("click", (event) => {
  if (menuEl.hidden || menuEl.contains(event.target)) return;
  closeMenu();
});
document.addEventListener("click", (event) => {
  if (lyricStyleEl.hidden) return;
  if (lyricStyleEl.contains(event.target) || lyricFontEl.contains(event.target)) return;
  closeLyricStyle();
});
document.addEventListener("click", (event) => {
  if (!editingCartouche && (!cartoucheStyleEl || cartoucheStyleEl.hidden)) return;
  if (cartoucheStyleEl?.contains(event.target) || cartoucheOpenEl?.contains(event.target) || cartoucheEl?.contains(event.target)) return;
  if (event.target?.closest?.("[data-cartouche]")) return;
  closeCartoucheEdit();
});
document.addEventListener("click", (event) => {
  if (!creditStyleEl || creditStyleEl.hidden) return;
  if (creditStyleEl.contains(event.target) || creditFontEl?.contains(event.target)) return;
  if (event.target?.closest?.("[data-heading='title'], [data-heading='composer'], [data-heading='arranger']")) return;
  closeCreditStyle();
});
document.addEventListener("click", (event) => {
  if (voiceMixEl.hidden) return;
  if (voiceMixEl.contains(event.target) || voiceLevelsEl.contains(event.target)) return;
  closeVoiceMix();
});
document.addEventListener("click", (event) => {
  if (instrumentMixEl.hidden) return;
  if (instrumentMixEl.contains(event.target) || instrumentLevelsEl.contains(event.target)) return;
  closeInstrumentMix();
});
document.addEventListener("pointermove", onPointerMove);
document.addEventListener("pointerup", onPointerUp);
document.addEventListener("keydown", onKey);
titleEl.addEventListener("input", () => { score.title = titleEl.value; remember(); draw(); });
composerEl.addEventListener("input", () => { score.composer = composerEl.value; remember(); draw(); });
arrangerEl.addEventListener("input", () => { score.arranger = arrangerEl.value; remember(); draw(); });
tempoEl.addEventListener("change", () => {
  commit();
  score.tempo = clamp(Number(tempoEl.value) || 96, 36, 240);
  remember();
  draw();
});
instrumentEl.addEventListener("change", () => {
  if (!allows("instruments")) return;
  score.playbackInstrument = instrumentEl.value;
  if (SINGERS[score.playbackInstrument]) {
    score.singers = [score.playbackInstrument];
    score.playbackInstrument = "";
    instrumentEl.value = "";
  }
  player.stop(false);
  paintSingers();
  remember();
});
choirEl.addEventListener("click", (event) => {
  const button = event.target.closest("[data-singer]");
  if (!button || !score || !allows("instruments")) return;
  const chosen = new Set(score.singers || []);
  if (button.dataset.singer === "all") {
    if (chosen.size === SINGER_ORDER.length) chosen.clear();
    else SINGER_ORDER.forEach((id) => chosen.add(id));
  } else if (chosen.has(button.dataset.singer)) chosen.delete(button.dataset.singer);
  else chosen.add(button.dataset.singer);
  score.singers = SINGER_ORDER.filter((id) => chosen.has(id));
  if (SINGERS[score.playbackInstrument]) score.playbackInstrument = "";
  player.stop(false);
  paintSingers();
  remember();
});
let myVoiceAudio = null;
async function paintMyVoice() {
  if (!myVoiceEl) return;
  const take = await loadVoiceTake();
  if (!take?.range) {
    myVoiceEl.hidden = true;
    return;
  }
  myVoiceEl.hidden = false;
  myVoiceEl.textContent = `Ma voix ${voiceRangeLabel(take.range)}`;
  myVoiceEl.dataset.ready = take.bytes ? "1" : "";
}
myVoiceEl?.addEventListener("click", async () => {
  const take = await loadVoiceTake();
  if (!take?.range) return;
  if (!take.bytes) {
    statusEl.textContent = `Ma voix : ${voiceRangeLabel(take.range)}.`;
    return;
  }
  if (myVoiceAudio) {
    myVoiceAudio.pause();
    myVoiceAudio = null;
  }
  myVoiceAudio = new Audio(URL.createObjectURL(new Blob([take.bytes], { type: take.type || "audio/webm" })));
  myVoiceAudio.play().catch(() => {
    statusEl.textContent = "La voix enregistrée n'a pas pu être lue.";
  });
  statusEl.textContent = `Ma voix : ${voiceRangeLabel(take.range)}.`;
});
paintMyVoice();
voicesOnlyEl.addEventListener("click", () => {
  if (!score || !allows("instruments")) return;
  score.voicesOnly = !score.voicesOnly;
  player.stop(false);
  paintSingers();
  remember();
});
neuralVoicesEl?.addEventListener("click", () => {
  if (!score || !allows("ecouter")) return;
  if (!neuralAvailable) {
    statusEl.textContent = "Les voix neuronales ne sont pas encore prêtes sur ce serveur.";
    return;
  }
  score.neuralVoices = !score.neuralVoices;
  player.stop(false);
  paintSingers();
  remember();
  statusEl.textContent = score.neuralVoices
    ? "Voix neuronales : les paroles sont dites, puis placées sur les notes."
    : "Voix de synthèse.";
});
loadNeuralVoices().then((listed) => {
  neuralAvailable = Boolean(listed?.available);
  if (score && neuralAvailable && score.neuralVoices == null) {
    score.neuralVoices = true;
    remember();
  }
  paintSingers();
});
voiceLevelsEl.addEventListener("click", () => {
  if (!score || !allows("instruments")) return;
  if (voiceMixEl.hidden) openVoiceMix();
  else closeVoiceMix();
});
instrumentLevelsEl.addEventListener("click", () => {
  if (!score || !allows("instruments")) return;
  if (instrumentMixEl.hidden) openInstrumentMix();
  else closeInstrumentMix();
});
instrumentMixEl.addEventListener("input", (event) => {
  const input = event.target.closest("[data-instrument-volume]");
  if (!input || !score || !allows("instruments")) return;
  score.instrumentMix = { ...(score.instrumentMix || {}), [input.dataset.instrumentVolume]: Number(input.value) / 100 };
  player.stop(false);
  remember();
});
instrumentMixEl.addEventListener("click", (event) => {
  const one = event.target.closest("[data-export-instrument]");
  if (one) {
    event.preventDefault();
    exportInstruments([one.dataset.exportInstrument]);
    return;
  }
  if (event.target.closest("#export-instruments")) exportInstruments(null);
});
voiceMixEl.addEventListener("input", (event) => {
  const input = event.target.closest("[data-voice-volume]");
  if (!input || !score || !allows("instruments")) return;
  score.singerMix = { ...(score.singerMix || {}), [input.dataset.voiceVolume]: Number(input.value) / 100 };
  player.stop(false);
  remember();
});
voiceMixEl.addEventListener("click", (event) => {
  const one = event.target.closest("[data-export-voice]");
  if (one) {
    event.preventDefault();
    exportVoices([one.dataset.exportVoice], false);
    return;
  }
  if (event.target.closest("#export-voices")) exportVoices(null, true);
});
languageEl.addEventListener("change", () => {
  if (!score || !allows("instruments")) return;
  score.language = languageEl.value;
  if (!(score.singers || []).length) score.singers = ["melody"];
  player.stop(false);
  paintSingers();
  remember();
});
soloGenderEl.addEventListener("change", () => {
  if (!score || !allows("instruments")) return;
  score.soloGender = soloGenderEl.value === "m" ? "m" : "f";
  player.stop(false);
  remember();
});
fillLyricStyle();
fillCartoucheStyle();
fillCreditStyle();
lyricFamilyEl.addEventListener("change", () => {
  if (!score || !allows("paroles")) return;
  ensureLyricStyle().font = lyricFamilyEl.value;
  remember();
  draw();
  paintLyricStyle();
});
lyricSizeEl.addEventListener("input", () => {
  if (!score || !allows("paroles")) return;
  ensureLyricStyle().size = Number(lyricSizeEl.value);
  remember();
  draw();
  paintLyricStyle();
});
lyricStyleEl.addEventListener("click", (event) => {
  const button = event.target.closest("[data-lyric-style], [data-lyric-highlight], [data-lyric-color]");
  if (!button || !score || !allows("paroles")) return;
  const style = ensureLyricStyle();
  if (button.dataset.lyricStyle) style[button.dataset.lyricStyle] = !style[button.dataset.lyricStyle];
  if ("lyricHighlight" in button.dataset) style.highlight = button.dataset.lyricHighlight;
  if ("lyricColor" in button.dataset) style.color = button.dataset.lyricColor;
  remember();
  draw();
  paintLyricStyle();
});
function rememberCartoucheRange() {
  if (!cartoucheEl || cartoucheEl.hidden) return;
  cartoucheRange = { start: cartoucheEl.selectionStart || 0, end: cartoucheEl.selectionEnd || 0 };
}

function currentCartoucheRange() {
  if (cartoucheEl && document.activeElement === cartoucheEl) rememberCartoucheRange();
  return cartoucheRange;
}

function applyCartouchePatch(patch) {
  const range = currentCartoucheRange();
  if (range.end > range.start) styleCartoucheSelection(score, range.start, range.end, patch);
  else styleCartouche(score, patch);
  remember();
  draw();
  paintCartoucheStyle();
  if (cartoucheEl && editingCartouche) {
    cartoucheEl.focus({ preventScroll: true });
    cartoucheEl.setSelectionRange(range.start, range.end);
    rememberCartoucheRange();
  }
}

cartoucheFamilyEl?.addEventListener("change", () => {
  if (!score || !allows("paroles")) return;
  applyCartouchePatch({ font: cartoucheFamilyEl.value });
});
cartoucheSizeEl?.addEventListener("input", () => {
  if (!score || !allows("paroles")) return;
  applyCartouchePatch({ size: Number(cartoucheSizeEl.value) });
});
cartoucheStyleEl?.addEventListener("mousedown", (event) => {
  if (event.target.closest("button")) event.preventDefault();
});
cartoucheStyleEl?.addEventListener("click", (event) => {
  const button = event.target.closest("[data-cartouche-style], [data-cartouche-align], [data-cartouche-color], [data-cartouche-background], [data-cartouche-border]");
  if (!button || !score || !allows("paroles")) return;
  const range = currentCartoucheRange();
  const look = range.end > range.start ? cartoucheStyleAt(score, range.start) : cartoucheOf(score);
  if (button.dataset.cartoucheStyle) applyCartouchePatch({ [button.dataset.cartoucheStyle]: !look[button.dataset.cartoucheStyle] });
  if (button.dataset.cartoucheAlign) applyCartouchePatch({ align: button.dataset.cartoucheAlign });
  if ("cartoucheColor" in button.dataset) applyCartouchePatch({ color: button.dataset.cartoucheColor });
  if ("cartoucheBackground" in button.dataset) applyCartouchePatch({ background: button.dataset.cartoucheBackground });
  if ("cartoucheBorder" in button.dataset) applyCartouchePatch({ border: button.dataset.cartoucheBorder });
});
for (const [el, key] of [
  [cartoucheColorPickEl, "color"],
  [cartoucheBackgroundPickEl, "background"],
  [cartoucheBorderPickEl, "border"],
]) {
  el?.addEventListener("input", () => {
    if (!score || !allows("paroles")) return;
    applyCartouchePatch({ [key]: el.value });
  });
}
cartoucheEl?.addEventListener("select", rememberCartoucheRange);
cartoucheEl?.addEventListener("keyup", rememberCartoucheRange);
cartoucheEl?.addEventListener("mouseup", rememberCartoucheRange);
cartoucheEl?.addEventListener("input", () => {
  if (!score || !allows("paroles")) return;
  const start = cartoucheEl.selectionStart;
  const end = cartoucheEl.selectionEnd;
  writeCartouche(score, cartoucheEl.value);
  remember();
  draw();
  paintCartoucheStyle();
  cartoucheEl.focus({ preventScroll: true });
  cartoucheEl.setSelectionRange(start, end);
  rememberCartoucheRange();
});
cartoucheEl?.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    event.preventDefault();
    closeCartoucheEdit();
  }
});
creditFamilyEl?.addEventListener("change", () => {
  if (!score || !allows("ecrire")) return;
  styleCredit(score, creditKind, { font: creditFamilyEl.value });
  remember();
  draw();
  paintCreditStyle();
});
creditSizeEl?.addEventListener("input", () => {
  if (!score || !allows("ecrire")) return;
  styleCredit(score, creditKind, { size: Number(creditSizeEl.value) });
  remember();
  draw();
  paintCreditStyle();
});
creditStyleEl?.addEventListener("click", (event) => {
  const kindButton = event.target.closest("[data-credit-kind]");
  if (kindButton) {
    creditKind = kindButton.dataset.creditKind === "arranger" || kindButton.dataset.creditKind === "title"
      ? kindButton.dataset.creditKind
      : "composer";
    paintCreditStyle();
    return;
  }
  const button = event.target.closest("[data-credit-style], [data-credit-color], [data-credit-background]");
  if (!button || !score || !allows("ecrire")) return;
  const look = creditStyleOf(score, creditKind);
  if (button.dataset.creditStyle) styleCredit(score, creditKind, { [button.dataset.creditStyle]: !look[button.dataset.creditStyle] });
  if ("creditColor" in button.dataset) styleCredit(score, creditKind, { color: button.dataset.creditColor });
  if ("creditBackground" in button.dataset) styleCredit(score, creditKind, { background: button.dataset.creditBackground });
  remember();
  draw();
  paintCreditStyle();
});
creditColorPickEl?.addEventListener("input", () => {
  if (!score || !allows("ecrire")) return;
  styleCredit(score, creditKind, { color: creditColorPickEl.value });
  remember();
  draw();
  paintCreditStyle();
});
creditBackgroundPickEl?.addEventListener("input", () => {
  if (!score || !allows("ecrire")) return;
  styleCredit(score, creditKind, { background: creditBackgroundPickEl.value });
  remember();
  draw();
  paintCreditStyle();
});
metronomeEl.addEventListener("click", () => { score.metronome = !score.metronome; remember(); markButtons(); });
loopEl.addEventListener("click", () => { score.loop = !score.loop; remember(); markButtons(); });
volumeEl.addEventListener("input", () => {
  player.volume = Number(volumeEl.value);
  if (player.master) player.master.gain.value = player.volume;
  if (player.output) player.output.volume = Math.min(1, Math.max(0, player.volume));
});
clefEl.addEventListener("change", () => {
  const stave = currentStave();
  if (!stave) return;
  commit();
  stave.clef = clefEl.value;
  remember();
  draw();
});
keyEl.addEventListener("change", () => { commit(); score.keySignature = keyEl.value; remember(); draw(); });
meterEl.addEventListener("change", () => { commit(); setMeter(score, meterEl.value); remember(); draw(); });
staveEl.addEventListener("change", () => {
  staveId = staveEl.value;
  selection = null;
  clampCursor();
  draw();
});
dynamicEl.addEventListener("change", () => {
  entry.dynamic = dynamicEl.value;
  const place = selected();
  if (!place) return;
  commit();
  place.event.dynamic = dynamicEl.value;
  remember();
  draw();
});
lyricEl.addEventListener("input", () => {
  if (!ensureLyricNote()) return;
  const place = selected();
  if (!place) return;
  writeLyric(place.event, activeLyricLine(), lyricEl.value);
  remember();
  draw();
});
lyricLineEl.addEventListener("change", () => {
  if (!score) return;
  if (lyricLineEl.value === "new") score.lyricLine = nextLyricLine(score, staveId, currentVoice());
  else score.lyricLine = Math.max(1, Number(lyricLineEl.value) || 1);
  score.showLyrics = true;
  remember();
  draw();
  if (ensureLyricNote()) {
    lyricEl.value = readLyric(selected().event, activeLyricLine());
    lyricEl.focus();
    lyricEl.select();
  }
});
lyricEl.addEventListener("keydown", (event) => {
  if (!score?.showLyrics) return;
  if (event.key === "-") {
    event.preventDefault();
    extendLyric();
    return;
  }
  if (event.key === " " || event.key === "ArrowRight" || event.key === "Enter" || event.key === "Tab") {
    event.preventDefault();
    stepLyric(event.shiftKey ? -1 : 1);
    return;
  }
  if (event.key === "ArrowUp" || event.key === "ArrowDown") {
    event.preventDefault();
    const step = event.shiftKey ? 7 : 1;
    nudge(event.key === "ArrowUp" ? step : -step, event.altKey);
  }
});
writingEl.addEventListener("input", () => {
  if (!score || !writingId || !allows("paroles")) return;
  writeWriting(score, writingId, writingEl.value);
  remember();
  draw();
});
writingEl.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    event.preventDefault();
    writingEl.blur();
    return;
  }
  if ((event.key === "Backspace" || event.key === "Delete") && writingEl.value === "") {
    event.preventDefault();
    removeWriting();
  }
});
chordEl.addEventListener("input", () => patchSelected("chord", chordEl.value));
document.querySelector("#save-scores").addEventListener("click", () => saveAccount());
document.querySelector("#saved-scores").addEventListener("click", () => openSaved());
fileEl.addEventListener("change", () => receiveFile(fileEl, false));
pdfFileEl.addEventListener("change", () => receiveFile(pdfFileEl, true));
mediaFileEl.addEventListener("change", () => receiveMedia(mediaFileEl));
instrumentScopeEl?.addEventListener("change", () => {
  if (!instrumentSystemsEl) return;
  const picking = instrumentScopeEl.value === "pick";
  instrumentSystemsEl.hidden = !picking;
  if (picking) paintInstrumentSystems(true);
});
document.querySelector("#prelude-per-line")?.addEventListener("change", (event) => {
  if (!score?.preludeMeasures) return;
  const next = clampPreludeLine(event.target.value);
  event.target.value = String(next);
  if (score.preludePerLine === next) return;
  commit();
  score.preludePerLine = next;
  remember();
  draw();
  reportHarmony(`Prélude : ${next} mesure${next > 1 ? "s" : ""} par ligne.`);
});
borrowScoreEl?.addEventListener("change", () => {
  const source = loadLibrary().find((item) => item.id === borrowScoreEl.value);
  paintBorrowSpans(source || null);
});
songsEl.addEventListener("click", (event) => {
  const tab = event.target.closest("[data-score-id]");
  if (!tab || tab.dataset.scoreId === score?.id) return;
  const next = loadLibrary().find((item) => item.id === tab.dataset.scoreId);
  if (next) openScore(next);
});
scoreMenuToggle?.addEventListener("click", (event) => {
  event.stopPropagation();
  const open = scoreMenuEl.hidden;
  scoreMenuEl.hidden = !open;
  scoreMenuToggle.setAttribute("aria-expanded", String(open));
  if (open) paintScoreMenu();
});
scoreMenuEl?.addEventListener("click", (event) => {
  const close = event.target.closest("[data-close-score]");
  if (close) {
    closeScore(close.dataset.closeScore);
    return;
  }
  const open = event.target.closest("[data-open-score]");
  if (!open) return;
  const next = loadLibrary().find((item) => item.id === open.dataset.openScore);
  if (!next) return;
  openScore(next);
  hideScoreMenu();
});
document.addEventListener("click", (event) => {
  if (!scoreMenuEl || scoreMenuEl.hidden) return;
  if (event.composedPath().some((node) => node.classList?.contains("score-menu-wrap"))) return;
  hideScoreMenu();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") hideScoreMenu();
});
window.addEventListener("resize", () => {
  if (score) draw();
  if (!lyricStyleEl.hidden) placeLyricStyle();
  if (cartoucheStyleEl && !cartoucheStyleEl.hidden) placeCartoucheStyle();
  if (creditStyleEl && !creditStyleEl.hidden) placeCreditStyle();
  if (!voiceMixEl.hidden) placeVoiceMix();
});
window.addEventListener("scroll", () => {
  if (editingCartouche) placeCartoucheEditor();
  if (cartoucheStyleEl && !cartoucheStyleEl.hidden) placeCartoucheStyle();
}, true);

startAccess().then((session) => { if (session) boot(); });


function fillParts() {
  const select = document.querySelector("#part");
  select.replaceChildren();
  const bundles = document.createElement("optgroup");
  bundles.label = "Groupes";
  for (const group of STAFF_GROUPS) {
    const option = document.createElement("option");
    option.value = `group:${group.id}`;
    option.textContent = group.label;
    bundles.append(option);
  }
  select.append(bundles);
  const choir = document.createElement("optgroup");
  choir.label = "Chœur";
  for (const part of PARTS.filter((item) => item.group === "choir")) choir.append(partOption(part));
  select.append(choir);
  for (const [id, label] of PART_GROUPS) {
    if (id === "choir") continue;
    const group = document.createElement("optgroup");
    group.label = label;
    for (const part of PARTS.filter((item) => item.group === id)) group.append(partOption(part));
    select.append(group);
  }
}

function fillInstrumentAdds() {
  if (!instrumentAddEl) return;
  instrumentAddEl.replaceChildren();
  const one = document.createElement("optgroup");
  one.label = "Un instrument";
  for (const part of PARTS) {
    if (part.group !== "orchestra" && part.group !== "accompaniment") continue;
    const option = partOption(part);
    if (part.id === "piano") option.textContent = "Piano, clé de sol et clé de fa";
    one.append(option);
  }
  instrumentAddEl.append(one);
  const many = document.createElement("optgroup");
  many.label = "Plusieurs";
  for (const group of STAFF_GROUPS) {
    if (group.choir || group.ensemble) continue;
    const option = document.createElement("option");
    option.value = `group:${group.id}`;
    option.textContent = group.label;
    many.append(option);
  }
  instrumentAddEl.append(many);
}

function partOption(part) {
  const option = document.createElement("option");
  option.value = part.id;
  option.textContent = part.label;
  return option;
}

function buildButtons(selector, items) {
  const host = document.querySelector(selector);
  for (const item of items) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.cmd = item.cmd;
    button.dataset.value = item.value;
    button.textContent = item.label;
    if (item.title) button.title = item.title;
    host.appendChild(button);
  }
}

function fillSelect(select, pairs) {
  select.replaceChildren();
  for (const [value, label] of pairs) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    select.appendChild(option);
  }
}

function paintBorrowSpans(source) {
  if (!borrowSpanEl) return;
  const previous = borrowSpanEl.value;
  borrowSpanEl.replaceChildren();
  const spans = source ? passageSpans(source) : [];
  if (!spans.length) {
    const option = document.createElement("option");
    option.value = "";
    option.textContent = "Aucun passage";
    borrowSpanEl.append(option);
    borrowSpanEl.disabled = true;
    return;
  }
  borrowSpanEl.disabled = false;
  for (const span of spans) {
    const option = document.createElement("option");
    option.value = span.id;
    option.textContent = span.label;
    borrowSpanEl.append(option);
  }
  borrowSpanEl.value = spans.some((span) => span.id === previous) ? previous : spans[0].id;
}

function paintBorrow() {
  if (!borrowScoreEl) return;
  const previous = borrowScoreEl.value;
  const scores = loadLibrary().filter((item) => item.id && item.id !== score?.id && !isClosed(item.id));
  borrowScoreEl.replaceChildren();
  if (!scores.length) {
    const option = document.createElement("option");
    option.value = "";
    option.textContent = "Aucun autre chant";
    borrowScoreEl.append(option);
    borrowScoreEl.disabled = true;
    paintBorrowSpans(null);
    return;
  }
  borrowScoreEl.disabled = false;
  for (const item of scores) {
    const option = document.createElement("option");
    option.value = item.id;
    option.textContent = item.title || "Sans titre";
    borrowScoreEl.append(option);
  }
  borrowScoreEl.value = scores.some((item) => item.id === previous) ? previous : scores[0].id;
  paintBorrowSpans(loadLibrary().find((item) => item.id === borrowScoreEl.value) || null);
}

function paintSongs() {
  const scores = openScores();
  songsEl.replaceChildren();
  for (const item of scores) {
    const tab = document.createElement("button");
    tab.type = "button";
    tab.className = "song";
    tab.dataset.scoreId = item.id;
    tab.textContent = item.title || "Sans titre";
    tab.setAttribute("aria-pressed", String(item.id === score?.id));
    songsEl.appendChild(tab);
  }
  paintScoreMenu();
  paintBorrow();
}

function hideScoreMenu() {
  if (!scoreMenuEl || !scoreMenuToggle) return;
  scoreMenuEl.hidden = true;
  scoreMenuToggle.setAttribute("aria-expanded", "false");
}

function paintScoreMenu() {
  if (!scoreMenuEl) return;
  const scores = loadLibrary();
  const opened = scores.filter((item) => !isClosed(item.id));
  const closed = scores.filter((item) => isClosed(item.id));
  scoreMenuEl.replaceChildren();
  const note = document.createElement("p");
  note.textContent = opened.length
    ? "Touchez Fermer pour retirer une partition de l'écran."
    : "Aucune partition ouverte.";
  scoreMenuEl.appendChild(note);
  for (const item of opened) scoreMenuEl.appendChild(scoreMenuRow(item, false));
  if (closed.length) {
    const closedNote = document.createElement("p");
    closedNote.textContent = "Partitions fermées";
    scoreMenuEl.appendChild(closedNote);
    for (const item of closed) scoreMenuEl.appendChild(scoreMenuRow(item, true));
  }
}

function scoreMenuRow(item, closed) {
  const row = document.createElement("div");
  row.className = "score-row";
  const open = document.createElement("button");
  open.type = "button";
  open.className = "score-open";
  open.dataset.openScore = item.id;
  open.setAttribute("role", "menuitem");
  open.textContent = item.title || "Sans titre";
  if (!closed && item.id === score?.id) open.setAttribute("aria-current", "true");
  row.appendChild(open);
  if (!closed) {
    const close = document.createElement("button");
    close.type = "button";
    close.className = "score-close";
    close.dataset.closeScore = item.id;
    close.setAttribute("role", "menuitem");
    close.setAttribute("aria-label", `Fermer ${item.title || "Sans titre"}`);
    close.textContent = "Fermer";
    row.appendChild(close);
  }
  return row;
}

function closeScore(id) {
  const scores = loadLibrary();
  const item = scores.find((entry) => entry.id === id);
  if (!item || isClosed(id)) return;
  if (score?.id === id) remember();
  setClosed(id, true);
  sessions.delete(id);
  const remaining = openScores();
  if (score?.id === id) openScore(remaining[0] || createScore());
  else paintSongs();
  pinStatus(`${item.title || "Partition"} fermée.`);
}

let accountSync = Promise.resolve();

function portPianoScore(target) {
  if (!isPianoReduction(target)) return false;
  assignInstrumentStaves(target);
  assignVoiceStaves(target);
  return true;
}

function portImportedScores(scores) {
  let done = [];
  try {
    done = JSON.parse(localStorage.getItem("lutrin.ported-import.v1") || "[]");
  } catch {
    done = [];
  }
  const seen = new Set(done);
  let changed = false;
  for (const item of scores) {
    if (!item?.id || seen.has(item.id) || !isPianoReduction(item)) continue;
    assignInstrumentStaves(item);
    assignVoiceStaves(item);
    seen.add(item.id);
    changed = true;
  }
  try {
    localStorage.setItem("lutrin.ported-import.v1", JSON.stringify([...seen]));
  } catch {
    /* Le report des portées déjà fait reste valable pour cette ouverture. */
  }
  return changed;
}

function boot() {
  const scores = loadLibrary();
  let separated = false;
  for (const item of scores) if (separateVoices(item)) separated = true;
  if (portImportedScores(scores) || separated) saveLibrary(scores);
  openScore(scores.find((item) => !isClosed(item.id)) || createScore());
  takeInbox();
  accountSync = restoreAccount();
}

function snapshotSession() {
  if (!score) return;
  sessions.set(score.id, {
    staveId,
    selectedId,
    selectedPitch,
    selectedMeasure,
    cursor: { measureIndex: cursor.measureIndex, eventIndex: cursor.eventIndex },
    selection: selection ? { ...selection } : null,
    past,
    future,
  });
}

let pdfView = null;

function clearPdfView() {
  if (!pdfView) return;
  for (const url of pdfView.urls) URL.revokeObjectURL(url);
  if (pdfView.frameUrl) URL.revokeObjectURL(pdfView.frameUrl);
  pdfView = null;
}

function paintPdfView() {
  if (!pdfView) return;
  scoreEl.replaceChildren();
  const sheet = document.createElement("div");
  sheet.className = "pdf-pages";
  if (pdfView.urls.length) {
    pdfView.urls.forEach((url, index) => {
      const image = document.createElement("img");
      image.className = "pdf-page";
      image.src = url;
      image.alt = `Page ${index + 1}, ${pdfView.name}`;
      sheet.appendChild(image);
    });
  } else if (pdfView.frameUrl) {
    const frame = document.createElement("iframe");
    frame.className = "pdf-frame";
    frame.src = pdfView.frameUrl;
    frame.title = pdfView.name;
    sheet.appendChild(frame);
  }
  scoreEl.appendChild(sheet);
}

function revealScore() {
  const bar = document.querySelector(".bar");
  const sticky = bar && getComputedStyle(bar).position === "sticky";
  const gap = sticky ? bar.getBoundingClientRect().height + 8 : 8;
  const top = scoreEl.getBoundingClientRect().top + window.scrollY - gap;
  window.scrollTo(0, Math.max(0, top));
}

function showImportedPdf(name, bytes) {
  clearPdfView();
  const images = pdfPageImages(bytes);
  pdfView = { name: name || "partition.pdf", urls: [], frameUrl: "" };
  if (images.length) {
    pdfView.urls = images.map((image) => URL.createObjectURL(new Blob([image.bytes], { type: image.mime })));
  } else {
    pdfView.frameUrl = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
  }
  player.stop(false);
  if (titleEl) titleEl.value = pdfView.name.replace(/\.pdf$/i, "");
  paintPdfView();
  const pages = pdfView.urls.length;
  pinStatus(pages
    ? `PDF affiché : ${pdfView.name}, ${pages} page${pages > 1 ? "s" : ""}.`
    : `PDF affiché : ${pdfView.name}.`);
  revealScore();
  const first = scoreEl.querySelector("img.pdf-page");
  const settle = () => requestAnimationFrame(() => revealScore());
  if (first && first.complete && first.naturalWidth) settle();
  else first?.addEventListener("load", settle, { once: true });
}

function openScore(next) {
  advancedAfterFullMeasure = false;
  clearPdfView();
  if (next?.id) setClosed(next.id, false);
  if (score && score.id !== next.id) {
    snapshotSession();
    if (worthKeeping(score)) remember();
  } else if (score && score.id === next.id) {
    sessions.delete(score.id);
  }
  player.stop(false);
  importedAudio = null;
  score = cloneScore(next);
  separateVoices(score);
  portPianoScore(score);
  if (!score.id) score.id = uid("p");
  if (!LANGUAGES.some((item) => item.id === score.language)) score.language = "fr";
  const saved = sessions.get(score.id);
  const staveOk = saved && score.staves.some((item) => item.id === saved.staveId);
  if (staveOk) {
    staveId = saved.staveId;
    selectedId = saved.selectedId;
    selectedPitch = Number.isInteger(saved.selectedPitch) ? saved.selectedPitch : null;
    selectedMeasure = Number.isInteger(saved.selectedMeasure) ? saved.selectedMeasure : null;
    cursor = { ...saved.cursor };
    selection = saved.selection ? { ...saved.selection } : null;
    past = saved.past;
    future = saved.future;
  } else {
    staveId = score.staves[0].id;
    selectedId = null;
    selectedPitch = null;
    selectedMeasure = null;
    cursor = { measureIndex: 0, eventIndex: 0 };
    advancedAfterFullMeasure = false;
    selection = null;
    past = [];
    future = [];
    sessions.delete(score.id);
  }
  tuplet = null;
  writingId = null;
  placingWriting = false;
  editingCartouche = false;
  if (cartoucheEl) cartoucheEl.hidden = true;
  closeCartoucheStyle();
  chordMode = false;
  pinnedStatus = "";
  draw();
  remember();
  scoreEl.focus({ preventScroll: true });
}

function syncForm() {
  setControl(titleEl, score.title || "");
  setControl(composerEl, score.composer || "");
  setControl(arrangerEl, score.arranger || "");
  paintCreditFields();
  setControl(tempoEl, String(score.tempo));
  if (SINGERS[score.playbackInstrument] && !(score.singers || []).length) {
    score.singers = [score.playbackInstrument];
    score.playbackInstrument = "";
  }
  const playback = score.playbackInstrument || "";
  instrumentEl.value = [...instrumentEl.options].some((option) => option.value === playback) ? playback : "";
  if (languageEl.value !== score.language) languageEl.value = score.language;
  if (soloGenderEl.value !== (score.soloGender === "m" ? "m" : "f")) soloGenderEl.value = score.soloGender === "m" ? "m" : "f";
  if (neuralAvailable && score.neuralVoices == null) score.neuralVoices = true;
  paintSingers();
  lyricEl.hidden = !score.showLyrics;
  paintLyricStyle();
  metronomeEl.setAttribute("aria-pressed", String(Boolean(score.metronome)));
  loopEl.setAttribute("aria-pressed", String(Boolean(score.loop)));
  paintSongs();
  keyEl.value = score.keySignature;
  meterEl.value = score.timeSignature;
  dynamicEl.value = entry.dynamic;
  const stave = currentStave();
  clefEl.value = stave?.clef || "treble";
  staveEl.replaceChildren();
  const clefMark = {'treble': '𝄞', 'bass': '𝄢', 'alto': '𝄡', 'tenor': '𝄡', 'percussion': '♩'};
  const names = score.staves.map((item) => item.name);
  for (const item of score.staves) {
    const option = document.createElement("option");
    option.value = item.id;
    const shared = names.filter((name) => name === item.name).length > 1;
    option.textContent = shared ? `${item.name} ${clefMark[item.clef] || ""}`.trim() : item.name;
    staveEl.appendChild(option);
  }
  staveEl.value = staveId;
  paintInstrumentLines();
  paintInstrumentSystems(false);
  paintRemovals();
  paintInterludeAfter();
  const preludeLineEl = document.querySelector("#prelude-per-line");
  if (preludeLineEl && score.preludePerLine) setControl(preludeLineEl, String(score.preludePerLine));
  const place = selected();
  setControl(lyricEl, place ? readLyric(place.event, activeLyricLine()) : "");
  const writing = (score.writings || []).find((item) => item.id === writingId) || null;
  if (!writing) writingId = null;
  writingEl.hidden = !writing;
  if (writing) setControl(writingEl, writing.text);
  if (cartoucheEl && !editingCartouche) cartoucheEl.hidden = true;
  if (cartoucheEl && editingCartouche) setControl(cartoucheEl, cartoucheOf(score).text);
  paintLyricLines();
  setControl(chordEl, place?.event.chord || "");
}

function setControl(element, value) {
  if (document.activeElement === element) return;
  if (element.value !== value) element.value = value;
}

function scoreWidth() {
  const style = getComputedStyle(scoreEl);
  const pad = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
  return Math.max(320, Math.floor(scoreEl.clientWidth - pad));
}

function draw() {
  if (pdfView) {
    paintPdfView();
    return;
  }
  nameVoices(score);
  clampCursor();
  syncForm();
  try {
    const selectedIds = selectionIds();
    if (!selectedIds.size && selectedId) selectedIds.add(selectedId);
    hits = renderScore(scoreEl, score, {
      selectedId,
      selectedIds,
      cursor: { ...cursor, staveId },
      width: scoreWidth(),
      passage: measureSpan(),
      selectedMeasure: Number.isInteger(selectedMeasure) ? selectedMeasure : null,
      pitchFocus: pitchFocus(),
      writingId,
      cartoucheEdit: editingCartouche,
    });
  } catch (error) {
    scoreEl.replaceChildren();
    noteIndex = new Map();
    litNotes = new Set();
    playingPaint = "";
    pinnedStatus = "Portée illisible.";
    statusEl.textContent = pinnedStatus;
    console.error(error);
    return;
  }
  indexNotes();
  litNotes = new Set();
  playingPaint = "";
  paintPiano();
  paintInstrumentMix();
  markButtons();
  if (!pinnedStatus) {
    const spec = NEUMES.find((item) => item.id === neumeDraft?.id);
    statusEl.textContent = hearing
      ? "●"
      : neumeDraft?.pitches.length
        ? `${spec?.title || "Neume"} ${neumeDraft.pitches.length}/${neumeDraft.need}`
        : tuplet
          ? `${tuplet.notes.length}/3`
          : passageLabel();
  }
  if (editingCartouche) {
    placeCartoucheEditor();
    return;
  }
  const caret = scoreEl.querySelector("[data-caret]");
  if (!caret) return;
  const box = caret.getBoundingClientRect();
  const caretNearView = box.bottom >= -80 && box.top <= window.innerHeight + 80;
  if (caretNearView && (box.bottom < 64 || box.top > window.innerHeight - 24)) {
    caret.scrollIntoView({ block: "center", inline: "nearest" });
  }
}

function passageLabel() {
  const span = measureSpan();
  if (!span) return "";
  const count = span.to - span.from + 1;
  return count > 1
    ? `Mesures ${span.from + 1} à ${span.to + 1}, toutes les portées.`
    : `Mesure ${span.from + 1}, toutes les portées.`;
}

async function toggleMic() {
  if (!allows("chanter") || !score) return;
  if (hearing) {
    hearing.recorder.stop();
    return;
  }
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    statusEl.textContent = "Micro refusé";
    return;
  }
  player.stop(false);
  const recorder = new MediaRecorder(stream);
  const chunks = [];
  recorder.addEventListener("dataavailable", (event) => {
    if (event.data.size) chunks.push(event.data);
  });
  recorder.addEventListener("stop", async () => {
    stream.getTracks().forEach((track) => track.stop());
    hearing = null;
    document.querySelector("#mic").setAttribute("aria-pressed", "false");
    try {
      const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
      const context = new AudioContext();
      const buffer = await context.decodeAudioData(await blob.arrayBuffer());
      await context.close();
      const notes = transcribe(buffer.getChannelData(0), buffer.sampleRate, {
        tempo: score.tempo,
        keySignature: score.keySignature,
      });
      writeSung(notes);
    } catch {
      statusEl.textContent = "Chant illisible";
      draw();
    }
  });
  hearing = { recorder };
  document.querySelector("#mic").setAttribute("aria-pressed", "true");
  recorder.start();
  draw();
}

function writeSung(notes) {
  if (!notes.length) {
    draw();
    statusEl.textContent = "Aucune note";
    return;
  }
  commit();
  let after = null;
  for (const measure of score.measures) {
    const list = measure.events[staveId] || [];
    if (list.length) after = list[list.length - 1].id;
  }
  notes.forEach((note, index) => {
    after = insertAfter(score, staveId, after, makeEvent({
      rest: note.rest,
      pitches: note.rest ? [] : [{ ...note.pitch }],
      duration: note.duration,
      dots: note.dots || 0,
      dynamic: index === 0 ? entry.dynamic : null,
    }));
  });
  placeCaretAfter(after);
  remember();
  draw();
  showCaret();
}

function closeMenu() {
  menuEl.hidden = true;
  menuEl.replaceChildren();
}

function openMenu(x, y, items) {
  menuEl.replaceChildren();
  const build = (parent, list) => {
    for (const item of list) {
      if (item.items) {
        const wrap = document.createElement("div");
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = item.label;
        const mark = document.createElement("span");
        mark.textContent = "›";
        button.append(mark);
        const sub = document.createElement("div");
        sub.className = "submenu";
        build(sub, item.items);
        button.addEventListener("click", (event) => {
          event.stopPropagation();
          wrap.classList.toggle("open");
        });
        wrap.append(button, sub);
        parent.append(wrap);
        continue;
      }
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = item.label;
      if (item.shortcut) {
        const shortcut = document.createElement("span");
        shortcut.className = "shortcut";
        shortcut.textContent = item.shortcut;
        button.append(shortcut);
      }
      button.addEventListener("click", (event) => {
        event.stopPropagation();
        closeMenu();
        item.run();
      });
      parent.append(button);
    }
  };
  build(menuEl, items);
  menuEl.hidden = false;
  const width = 280;
  const height = Math.min(440, 36 * 12);
  menuEl.style.left = `${Math.max(8, Math.min(x, window.innerWidth - width - 8))}px`;
  menuEl.style.top = `${Math.max(8, Math.min(y, window.innerHeight - height - 8))}px`;
}

function rewriteDuration(duration) {
  entry.duration = duration;
  const notes = selectedNotes();
  const places = notes.length ? notes : (selected() ? [selected()] : []);
  if (!places.length) {
    draw();
    return;
  }
  commit();
  for (const place of places) place.event.duration = duration;
  reflowFrom(score, staveId, Math.min(...places.map((place) => place.measureIndex)));
  remember();
  draw();
  statusEl.textContent = "Rythme modifié.";
}

function tieNotes(untie = false) {
  const notes = selectedNotes().filter((note) => !note.event.rest);
  const chosen = notes.length ? notes : (selected() && !selected().event.rest ? [selected()] : []);
  if (!chosen.length) {
    statusEl.textContent = "Sélectionnez les notes à lier.";
    return;
  }
  commit();
  if (untie) chosen.forEach((note) => { note.event.tie = false; });
  else if (chosen.length === 1) chosen[0].event.tie = true;
  else chosen.slice(0, -1).forEach((note) => { note.event.tie = true; });
  remember();
  draw();
  statusEl.textContent = untie ? "Liaisons retirées." : "Notes liées.";
}

function writingMenu() {
  const measureAt = menuMeasure;
  return [
    {
      label: "Mesures",
      items: [
        { label: "Insérer une mesure ici", run: () => insertHere(1) },
        { label: "Insérer 2 mesures ici", run: () => insertHere(2) },
        { label: "Insérer 4 mesures ici", run: () => insertHere(4) },
        { label: "Insérer 8 mesures ici", run: () => insertHere(8) },
        { label: "Ajouter une mesure à la fin", run: () => { commit(); addMeasure(score); remember(); draw(); statusEl.textContent = "Mesure ajoutée."; } },
        { label: "Supprimer cette mesure", run: () => { commit(); deleteMeasure(score, measureAt); selectedId = null; remember(); draw(); statusEl.textContent = "Mesure supprimée."; } },
      ],
    },
    { label: "Lier les notes", run: () => tieNotes(false) },
    { label: "Délier", run: () => tieNotes(true) },
    { label: "Coulé", run: () => toggleField("slur", true) },
    {
      label: "Rythme",
      items: [
        ...DURATIONS.map((item) => ({ label: item.label, run: () => rewriteDuration(item.id) })),
        { label: "Pointer", run: () => toggleDot() },
        { label: "Silence", run: () => write({ rest: true }) },
      ],
    },
    {
      label: "Tempo",
      items: [72, 84, 96, 108, 120, 132, 144].map((tempo) => ({
        label: `${tempo}`,
        run: () => { commit(); score.tempo = tempo; remember(); draw(); statusEl.textContent = `Tempo ${tempo}.`; },
      })),
    },
    {
      label: "Armure",
      items: KEYS.map(([id, label]) => ({
        label,
        run: () => { commit(); score.keySignature = id; remember(); draw(); statusEl.textContent = label; },
      })),
    },
    {
      label: "Chiffrage",
      items: METERS.map((meter) => ({
        label: meter,
        run: () => { commit(); setMeter(score, meter); remember(); draw(); statusEl.textContent = meter; },
      })),
    },
    {
      label: "Clé",
      items: CLEFS.map((clef) => ({
        label: clef.label,
        run: () => {
          const stave = currentStave();
          if (!stave) return;
          commit();
          stave.clef = clef.id;
          remember();
          draw();
          statusEl.textContent = `Clé de ${clef.label}.`;
        },
      })),
    },
    {
      label: "Nuance",
      items: DYNAMICS.map((dynamic) => ({
        label: dynamic,
        run: () => {
          entry.dynamic = dynamic;
          const place = selected();
          if (!place) { draw(); return; }
          commit();
          place.event.dynamic = dynamic;
          remember();
          draw();
        },
      })),
    },
    {
      label: "Signes",
      items: [
        ...ARTICULATIONS.map((item) => ({ label: item.label, run: () => toggleMark("articulations", item.id) })),
        ...ORNAMENTS.map((item) => ({ label: item.label, run: () => toggleField("ornament", item.id) })),
      ],
    },
    { label: "Paroles", run: () => document.querySelector("[data-cmd='lyrics']")?.click() },
    ...(allows("paroles") ? [
      { label: "Copier les paroles", run: () => copyLyrics() },
      { label: "Coller sur une autre ligne", run: () => pasteLyrics("line") },
      { label: "Coller sur les autres voix", run: () => pasteLyrics("voices") },
    ] : []),
    ...(allows("ecrire") ? [
      { label: "Fin de chant", run: () => finishSongLine() },
    ] : []),
    ...(allows("harmoniser") ? [
      { label: selection ? "Harmoniser la sélection" : "Harmoniser à 4 voix", run: () => runHarmony("harmonize") },
      { label: "Corriger l'harmonisation", run: () => runHarmony("correct") },
      ...(score.staves.some(isInstrumentStave) ? [{
        label: "Retirer les instruments",
        run: () => dropInstruments(null),
      }] : []),
      ...(isInstrumentStave(currentStave()) ? [{
        label: `Retirer ${currentStave().name}`,
        run: () => dropInstruments([currentStave().id]),
      }] : []),
      { label: selection ? "Effacer le chiffrage de la sélection" : "Effacer le chiffrage", run: () => eraseChords() },
    ] : []),
    ...(allows("importer") ? [
      { label: "Importer un PDF", run: () => pdfFileEl.click() },
      { label: "Importer un audio ou un MIDI", run: () => mediaFileEl.click() },
    ] : []),
    { label: "Toutes les portées", run: () => selectAllStaves() },
    { label: "Copier", shortcut: "Ctrl+C", run: () => copySelection() },
    { label: "Coller", shortcut: "Ctrl+V", run: () => pasteSelection() },
    { label: "Effacer", run: () => removeSelected() },
    { label: "Effacer les silences", run: () => eraseRests() },
    { label: "Annuler", run: () => undo() },
    { label: "Rétablir", run: () => redo() },
  ];
}

function insertHere(count) {
  commit();
  const at = insertMeasures(score, menuMeasure, count);
  cursor = { measureIndex: at, eventIndex: 0 };
  selectedId = null;
  selection = null;
  remember();
  draw();
  statusEl.textContent = count > 1 ? `${count} mesures insérées.` : "Mesure insérée.";
}

function scorePoint(svg, clientX, clientY) {
  const rect = svg.getBoundingClientRect();
  const box = svg.viewBox?.baseVal;
  const width = box?.width || Number(svg.getAttribute("width")) || rect.width || 1;
  const height = box?.height || Number(svg.getAttribute("height")) || rect.height || 1;
  return {
    x: (clientX - rect.left) * (rect.width ? width / rect.width : 1),
    y: (clientY - rect.top) * (rect.height ? height / rect.height : 1),
  };
}

function onContextMenu(event) {
  if (!score || !allows("ecrire")) return;
  event.preventDefault();
  const svg = scoreEl.querySelector("svg");
  menuMeasure = cursor.measureIndex;
  if (svg) {
    const point = scorePoint(svg, event.clientX, event.clientY);
    const hit = hitAt(hits, point.x, point.y);
    if (hit?.kind === "note") {
      follow(hit.id);
      menuMeasure = hit.measureIndex;
      draw();
    } else if (hit) {
      staveId = hit.staveId;
      menuMeasure = hit.measureIndex;
      const index = hit.slots.findIndex((slot) => slot.x > point.x);
      cursor = { measureIndex: hit.measureIndex, eventIndex: index === -1 ? hit.slots.length : index };
      selectedId = null;
      selectedMeasure = hit.measureIndex;
      selection = null;
      draw();
    }
  }
  openMenu(event.clientX, event.clientY, writingMenu());
}

function reportHarmony(message) {
  statusEl.textContent = message;
  const note = document.querySelector("#harmony-note");
  if (note) note.textContent = message;
}

function instrumentLineLabel(stave, lines) {
  const shared = lines.filter((item) => item.name === stave.name).length > 1;
  const clef = { treble: "clé de sol", bass: "clé de fa", alto: "clé d'ut" }[stave.clef];
  return shared && clef ? `${stave.name}, ${clef}` : stave.name;
}

function paintInstrumentLines() {
  if (!instrumentLineEl || !score) return;
  const previous = instrumentLineEl.value;
  const lines = score.staves.filter(isInstrumentStave);
  instrumentLineEl.replaceChildren();
  if (!lines.length) {
    const option = document.createElement("option");
    option.value = "";
    option.textContent = "Aucun instrument";
    instrumentLineEl.append(option);
    instrumentLineEl.disabled = true;
    return;
  }
  instrumentLineEl.disabled = false;
  for (const stave of lines) {
    const option = document.createElement("option");
    option.value = stave.id;
    option.textContent = instrumentLineLabel(stave, lines);
    instrumentLineEl.append(option);
  }
  instrumentLineEl.value = lines.some((stave) => stave.id === previous) ? previous : lines[0].id;
}

function paintInstrumentSystems(reset) {
  if (!instrumentSystemsEl || !score) return;
  const count = systemCount(score);
  const same = Number(instrumentSystemsEl.dataset.count) === count && instrumentSystemsEl.childElementCount === count;
  if (same && !reset) return;
  const current = systemIndex(score, cursor?.measureIndex || 0);
  instrumentSystemsEl.dataset.count = String(count);
  instrumentSystemsEl.replaceChildren();
  for (let number = 1; number <= count; number += 1) {
    const label = document.createElement("label");
    const box = document.createElement("input");
    box.type = "checkbox";
    box.value = String(number);
    box.checked = number === current;
    label.append(box, document.createTextNode(`Système ${number}`));
    instrumentSystemsEl.append(label);
  }
}

function chosenInstrumentSystems() {
  const scope = instrumentScopeEl?.value || "all";
  if (scope === "all") return null;
  if (scope === "current") return [systemIndex(score, cursor?.measureIndex || 0)];
  const picked = [...(instrumentSystemsEl?.querySelectorAll("input:checked") || [])].map((box) => Number(box.value));
  return picked;
}

function systemPhrase(systems) {
  if (!systems) return "sur tous les systèmes";
  if (systems.length === 1) return `sur le système ${systems[0]}`;
  return `sur les systèmes ${systems.join(", ")}`;
}

function instrumentSidePhrase(systems, side) {
  const before = side === "before";
  if (!systems) return before ? "avant tous les systèmes" : "après tous les systèmes";
  if (systems.length === 1) return before ? `avant le système ${systems[0]}` : `après le système ${systems[0]}`;
  return before
    ? `avant les systèmes ${systems.join(", ")}`
    : `après les systèmes ${systems.join(", ")}`;
}

function addInstrumentChoice() {
  if (!score || !allows("harmoniser")) return;
  const systems = chosenInstrumentSystems();
  if (Array.isArray(systems) && !systems.length) {
    reportHarmony("Choisissez un ou plusieurs systèmes.");
    return;
  }
  const place = document.querySelector("#instrument-place")?.value || "on";
  if (place === "before" || place === "after") {
    commit();
    const withPiano = Boolean(document.querySelector("#prelude-piano")?.checked);
    const placed = addInstrumentSide(score, instrumentAddEl?.value, systems, place, 4, withPiano);
    if (!placed) {
      past.pop();
      reportHarmony("Choisissez un instrument, ou un groupe d'instruments.");
      return;
    }
    staveId = placed.ids[0] || staveId;
    cursor = { measureIndex: placed.at, eventIndex: 0 };
    selectedId = null;
    selection = null;
    remember();
    draw();
    const names = placed.ids
      .map((id) => score.staves.find((stave) => stave.id === id))
      .filter(Boolean)
      .map((stave) => (stave.part === "piano" ? "Piano, clé de sol et clé de fa" : stave.name));
    const unique = names.filter((name, index) => names.indexOf(name) === index);
    const where = instrumentSidePhrase(systems, place);
    reportHarmony(unique.length > 1
      ? `Instruments ajoutés ${where} : ${unique.join(", ")}. Le chant reprend ensuite.`
      : `Instrument ajouté ${where} : ${unique[0]}. Le chant reprend ensuite.`);
    return;
  }
  commit();
  const ids = addInstruments(score, instrumentAddEl?.value, systems);
  if (!ids.length) {
    reportHarmony("Ces instruments sont déjà là. Les voix restent.");
    return;
  }
  staveId = ids[0];
  remember();
  draw();
  const names = ids.map((id) => score.staves.find((stave) => stave.id === id)?.name).filter(Boolean);
  const unique = names.filter((name, index) => names.indexOf(name) === index);
  const where = systemPhrase(systems);
  reportHarmony(unique.length > 1
    ? `Instruments ajoutés ${where} : ${unique.join(", ")}.`
    : `Instrument ajouté ${where} : ${unique[0]}.`);
}

function paintInterludeAfter() {
  const select = document.querySelector("#interlude-after");
  if (!select || !score) return;
  const previous = select.value;
  const current = String(systemIndex(score, cursor?.measureIndex || 0));
  select.replaceChildren();
  for (let number = 1; number <= systemCount(score); number += 1) {
    const option = document.createElement("option");
    option.value = String(number);
    option.textContent = `Après le système ${number}`;
    select.append(option);
  }
  const values = [...select.options].map((option) => option.value);
  select.value = values.includes(previous) ? previous : (values.includes(current) ? current : values[0] || "1");
}

function addInterludeChoice() {
  if (!score || !allows("harmoniser")) return;
  commit();
  const withPiano = Boolean(document.querySelector("#prelude-piano")?.checked);
  const after = Number(document.querySelector("#interlude-after")?.value) || systemIndex(score, cursor?.measureIndex || 0);
  const placed = addInterlude(score, instrumentAddEl?.value, after, 4, withPiano);
  if (!placed) {
    past.pop();
    reportHarmony("Choisissez un instrument, ou un groupe d'instruments.");
    return;
  }
  staveId = placed.ids[0] || staveId;
  cursor = { measureIndex: placed.at, eventIndex: 0 };
  selectedId = null;
  selection = null;
  remember();
  draw();
  const names = placed.ids
    .map((id) => score.staves.find((stave) => stave.id === id))
    .filter(Boolean)
    .map((stave) => (stave.part === "piano" ? "Piano, clé de sol et clé de fa" : stave.name));
  const unique = names.filter((name, index) => names.indexOf(name) === index);
  reportHarmony(`Intermède de ${placed.count} mesures après le système ${placed.after} : ${unique.join(", ")}. Les notes peuvent sortir de l'armure. Le chant reprend après.`);
}

function addPreludeChoice() {
  if (!score || !allows("harmoniser")) return;
  commit();
  const withPiano = Boolean(document.querySelector("#prelude-piano")?.checked);
  const perLine = clampPreludeLine(document.querySelector("#prelude-per-line")?.value);
  const placed = addPrelude(score, instrumentAddEl?.value, null, withPiano, perLine);
  if (!placed) {
    past.pop();
    reportHarmony("Choisissez un instrument, ou un groupe d'instruments.");
    return;
  }
  staveId = placed.ids[0] || staveId;
  cursor = { measureIndex: 0, eventIndex: 0 };
  selectedId = null;
  selection = null;
  remember();
  draw();
  const piano = placed.ids
    .map((id) => score.staves.find((stave) => stave.id === id))
    .filter((stave) => stave?.part === "piano");
  const names = placed.ids
    .map((id) => score.staves.find((stave) => stave.id === id))
    .filter((stave) => stave && stave.part !== "piano")
    .map((stave) => stave.name);
  if (piano.length) names.push("Piano, clé de sol et clé de fa");
  const unique = names.filter((name, index) => names.indexOf(name) === index);
  reportHarmony(unique.length > 1
    ? `Prélude de ${placed.count} mesures, ${score.preludePerLine} par ligne : ${unique.join(", ")}. Le chant commence après.`
    : `Prélude de ${placed.count} mesures, ${score.preludePerLine} par ligne : ${unique[0]}. Le chant commence après.`);
}

function borrowFromSong() {
  if (!score || !allows("ecrire")) return;
  const source = loadLibrary().find((item) => item.id === borrowScoreEl?.value);
  if (!source || source.id === score.id) {
    statusEl.textContent = "Choisissez un autre chant.";
    return;
  }
  const span = passageSpans(source).find((item) => item.id === borrowSpanEl?.value) || passageSpans(source)[0];
  if (!span) {
    statusEl.textContent = "Ce chant n'a pas de mesures à copier.";
    return;
  }
  commit();
  const placed = borrowInto(score, source, { from: span.from, to: span.to, at: cursor.measureIndex || 0 });
  if (!placed) {
    past.pop();
    statusEl.textContent = "Rien à insérer.";
    return;
  }
  cursor = { measureIndex: placed.at, eventIndex: 0 };
  selectedId = null;
  selection = null;
  remember();
  draw();
  const title = source.title || "Sans titre";
  statusEl.textContent = span.id === "all"
    ? `${title} inséré : ${placed.count} mesures, à partir de la mesure ${placed.at + 1}.`
    : `${span.label} de ${title} inséré à la mesure ${placed.at + 1}.`;
}

function paintRemovals() {
  if (!score) return;
  if (systemRemoveEl) {
    const previous = systemRemoveEl.value;
    const current = String(systemIndex(score, cursor?.measureIndex || 0));
    systemRemoveEl.replaceChildren();
    for (const span of passageSpans(score).filter((item) => item.id !== "all")) {
      const option = document.createElement("option");
      option.value = span.id.slice("system:".length);
      option.textContent = span.label;
      systemRemoveEl.append(option);
    }
    const values = [...systemRemoveEl.options].map((option) => option.value);
    systemRemoveEl.value = values.includes(previous) ? previous : (values.includes(current) ? current : values[0] || "");
    systemRemoveEl.disabled = score.measures.length <= 1;
  }
  if (staffRemoveEl) {
    const previous = staffRemoveEl.value;
    staffRemoveEl.replaceChildren();
    for (const stave of score.staves) {
      const option = document.createElement("option");
      option.value = stave.id;
      option.textContent = instrumentLineLabel(stave, score.staves);
      staffRemoveEl.append(option);
    }
    staffRemoveEl.value = score.staves.some((stave) => stave.id === previous) ? previous : (staveId || score.staves[0]?.id || "");
    staffRemoveEl.disabled = score.staves.length < 2;
  }
}

function dropSystem() {
  if (!score || !allows("ecrire")) return;
  const number = Number(systemRemoveEl?.value);
  if (!number) {
    statusEl.textContent = "Choisissez un système.";
    return;
  }
  commit();
  const removed = removeSystems(score, [number]);
  if (!removed) {
    past.pop();
    statusEl.textContent = "Le chant garde au moins une mesure.";
    return;
  }
  if (cursor.measureIndex >= score.measures.length) cursor.measureIndex = score.measures.length - 1;
  selectedId = null;
  selection = null;
  remember();
  draw();
  statusEl.textContent = removed > 1
    ? `Système ${number} retiré : ${removed} mesures.`
    : `Système ${number} retiré : 1 mesure.`;
}

function dropStaffLine() {
  if (!score || !allows("ecrire")) return;
  const id = staffRemoveEl?.value;
  const stave = score.staves.find((item) => item.id === id);
  if (!stave) {
    statusEl.textContent = "Choisissez une ligne de portée.";
    return;
  }
  if (score.staves.length < 2) {
    statusEl.textContent = "Le chant garde au moins une ligne de portée.";
    return;
  }
  commit();
  removeStave(score, stave.id);
  if (staveId === stave.id) staveId = score.staves[0].id;
  if (selectedId && !findLocation(score, selectedId)) selectedId = null;
  selection = null;
  remember();
  draw();
  statusEl.textContent = `Ligne retirée : ${instrumentLineLabel(stave, [stave])}.`;
}

function dropInstruments(ids) {
  if (!score || !allows("harmoniser")) return;
  const lines = score.staves.filter(isInstrumentStave);
  if (!lines.length) {
    reportHarmony("Aucun instrument à retirer. Les voix restent.");
    return;
  }
  const chosen = ids ? lines.filter((stave) => ids.includes(stave.id)) : lines;
  if (!chosen.length) {
    reportHarmony("Choisissez une ligne d'instrument. Les voix restent.");
    return;
  }
  commit();
  const result = removeInstrumentStaves(score, chosen.map((stave) => stave.id));
  if (!score.staves.some((stave) => stave.id === staveId)) staveId = score.staves[0].id;
  if (selectedId && !findLocation(score, selectedId)) selectedId = null;
  selection = null;
  remember();
  draw();
  const names = result.removed.map((stave) => instrumentLineLabel(stave, result.removed));
  const unique = names.filter((name, index) => names.indexOf(name) === index);
  reportHarmony(unique.length > 1
    ? `Lignes retirées : ${unique.join(", ")}. Les voix restent.`
    : `Ligne retirée : ${unique[0]}. Les voix restent.`);
}

function eraseChords() {
  if (!score || !allows("harmoniser")) return;
  const ids = selection ? harmonyEventIds() : null;
  if (Array.isArray(ids) && !ids.length) {
    reportHarmony("Ces notes n'ont pas de chiffrage.");
    return;
  }
  commit();
  const count = clearChords(score, ids);
  if (!count) {
    past.pop();
    reportHarmony("Aucun chiffrage à effacer.");
    return;
  }
  remember();
  draw();
  reportHarmony(count > 1
    ? `Chiffrage effacé sur ${count} notes. Les notes restent.`
    : "Chiffrage effacé. Les notes restent.");
}

function hideNotice() {
  const box = document.querySelector("#notice");
  if (box) box.hidden = true;
}

function showNotice(title, lines) {
  const box = document.querySelector("#notice");
  const heading = document.querySelector("#notice-title");
  const list = document.querySelector("#notice-list");
  if (!box || !heading || !list) {
    reportHarmony(title);
    return;
  }
  heading.textContent = title;
  list.replaceChildren();
  for (const line of lines || []) {
    const item = document.createElement("li");
    item.textContent = line;
    list.append(item);
  }
  box.hidden = false;
  reportHarmony(title);
}

function harmonyPlaces() {
  if (!score) return [];
  if (selection?.allStaves) {
    const span = measureSpan();
    if (!span) return [];
    const places = [];
    for (const stave of score.staves) {
      for (const note of staveNotes(score, stave.id)) {
        if (note.measureIndex < span.from || note.measureIndex > span.to) continue;
        places.push({ ...note, staveId: stave.id });
      }
    }
    return places;
  }
  if (selection?.staveId) {
    const notes = staveNotes(score, selection.staveId);
    const from = Math.min(selection.anchorIndex, selection.focusIndex);
    const to = Math.max(selection.anchorIndex, selection.focusIndex);
    if (from >= 0 && to < notes.length) {
      return notes.slice(from, to + 1).map((note) => ({ ...note, staveId: selection.staveId }));
    }
  }
  if (!selectedId) return [];
  const place = findLocation(score, selectedId);
  return place ? [place] : [];
}

function harmonyEventIds() {
  if (!score || (!selection && !selectedId)) return null;
  const sounding = harmonyPlaces().filter((note) => !note.event.rest && note.event.pitches?.length);
  if (!sounding.length) return [];
  const staffs = [...new Set(sounding.map((note) => note.staveId))]
    .map((id) => score.staves.find((stave) => stave.id === id))
    .filter(Boolean);
  const preferred = staffs.find((stave) => ["melody", "soprano", "solo"].includes(stave.part)) || staffs[0];
  return sounding.filter((note) => note.staveId === preferred.id).map((note) => note.event.id);
}

function runHarmony(kind) {
  if (!allows("harmoniser") || !score) return;
  const snapshot = cloneScore(score);
  let result;
  try {
    result = kind === "correct" ? correctHarmony(score) : harmonize(score, harmonyEventIds());
  } catch (error) {
    score = snapshot;
    console.error(error);
    draw();
    reportHarmony("Harmonisation impossible.");
    return;
  }
  if (!result.ok) {
    if (kind === "correct" && result.notice) showNotice(result.notice.title, result.notice.lines);
    else {
      hideNotice();
      reportHarmony(result.message);
    }
    return;
  }
  past.push(snapshot);
  if (past.length > 80) past.shift();
  future = [];
  if (!score.staves.some((item) => item.id === staveId)) staveId = score.staves[0].id;
  selectedId = null;
  selection = null;
  try {
    remember();
  } catch (error) {
    console.error(error);
  }
  draw();
  if (kind === "correct" && result.notice) {
    showNotice(result.notice.title, result.notice.lines);
    scoreEl.querySelector("[data-correction]")?.scrollIntoView({ block: "center", inline: "nearest" });
  } else {
    hideNotice();
    reportHarmony(result.message);
    const altoName = [...scoreEl.querySelectorAll("text")].find((node) => (
      ["Alt", "Alto"].includes((node.textContent || "").trim())
    ));
    altoName?.scrollIntoView({ block: "center", inline: "nearest" });
  }
}

function onClick(event) {
  const button = event.target.closest("[data-cmd]");
  if (!button) return;
  const gate = button.closest("[data-module]");
  if (gate && !gate.dataset.module.split(/\s+/).some((module) => allows(module))) return;
  const { cmd, value } = button.dataset;
  if (cmd === "import") { fileEl.click(); return; }
  if (cmd === "import-pdf") { pdfFileEl.click(); return; }
  if (cmd === "isolate-instruments") { isolate("instruments"); return; }
  if (cmd === "isolate-voices") { isolate("voices"); return; }
  if (!score) return;
  if (cmd === "duration") return setDuration(value);
  if (cmd === "neume") return setNeume(value);
  if (cmd === "dot") return cycleDots();
  if (cmd === "rest") return write({ rest: true });
  if (cmd === "tuplet") {
    tuplet = tuplet ? null : { notes: [] };
    draw();
    return;
  }
  if (cmd === "chord") {
    chordMode = !chordMode;
    markButtons();
    return;
  }
  if (cmd === "accidental") return applyAccidental(value);
  if (cmd === "octave") {
    entry.octave = clamp(entry.octave + Number(value), 1, 7);
    draw();
    return;
  }
  if (cmd === "pitch") return write({ pitch: nextPitch(value) });
  if (cmd === "articulation") return toggleMark("articulations", value);
  if (cmd === "ornament") return toggleField("ornament", value);
  if (cmd === "hairpin") return toggleField("hairpin", value);
  if (cmd === "tie") return toggleField("tie", true);
  if (cmd === "slur") return toggleField("slur", true);
  if (cmd === "repeat") return toggleBar(value === "start" ? "startRepeat" : "endRepeat");
  if (cmd === "bar") return setBar(value);
  if (cmd === "volta") return toggleVolta(Number(value));
  if (cmd === "lyrics") {
    score.showLyrics = !score.showLyrics;
    if (score.showLyrics) ensureLyricNote();
    remember();
    draw();
    if (score.showLyrics) {
      lyricEl.focus();
      lyricEl.select();
    }
    return;
  }
  if (cmd === "song-end") return finishSongLine();
  if (cmd === "writing") {
    if (!allows("paroles")) return;
    placingWriting = !placingWriting;
    if (placingWriting) pinStatus("Cliquez l'endroit du texte.");
    else {
      pinnedStatus = "";
      draw();
    }
    markButtons();
    return;
  }
  if (cmd === "lyric-style") {
    if (lyricStyleEl.hidden) openLyricStyle();
    else closeLyricStyle();
    return;
  }
  if (cmd === "cartouche") {
    if (!allows("paroles")) return;
    openCartouche();
    return;
  }
  if (cmd === "credit-style") {
    if (creditStyleEl?.hidden) openCreditStyle(creditKind);
    else closeCreditStyle();
    return;
  }
  if (cmd === "harmonize") return runHarmony("harmonize");
  if (cmd === "correct-harmony") return runHarmony("correct");
  if (cmd === "add-instruments") return addInstrumentChoice();
  if (cmd === "add-prelude") return addPreludeChoice();
  if (cmd === "add-interlude") return addInterludeChoice();
  if (cmd === "borrow") return borrowFromSong();
  if (cmd === "remove-instrument") return dropInstruments(instrumentLineEl?.value ? [instrumentLineEl.value] : []);
  if (cmd === "remove-instruments") return dropInstruments(null);
  if (cmd === "remove-system") return dropSystem();
  if (cmd === "remove-staff") return dropStaffLine();
  if (cmd === "clear-chords") return eraseChords();
  if (cmd === "combine") {
    commit();
    const result = combineVoices(score, staveId);
    if (result.mixed) {
      statusEl.textContent = "Réunissez deux portées de femmes, ou deux portées d'hommes.";
      return;
    }
    if (!result.women && !result.men) {
      statusEl.textContent = "Ajoutez une deuxième portée à réunir.";
      return;
    }
    staveId = result.staveId;
    selectedId = null;
    selection = null;
    cursor = { measureIndex: 0, eventIndex: 0 };
    remember();
    draw();
    const names = [result.women ? "voix de femmes" : "", result.men ? "voix d'hommes" : ""].filter(Boolean);
    statusEl.textContent = `Portée réunie : ${names.join(" et ")}.`;
    return;
  }
  if (cmd === "add-part") {
    commit();
    const value = document.querySelector("#part").value;
    const ids = value.startsWith("group:")
      ? addStaffGroup(score, value.slice("group:".length))
      : addPart(score, value);
    if (!ids.length) {
      statusEl.textContent = "Ces portées sont déjà là.";
      return;
    }
    staveId = ids[0];
    remember();
    draw();
    const names = ids.map((id) => score.staves.find((stave) => stave.id === id)?.name).filter(Boolean);
    statusEl.textContent = names.length === 1
      ? `Portée ajoutée : ${names[0]}.`
      : `Portées ajoutées : ${names.join(", ")}.`;
    return;
  }
  if (cmd === "add-stave") {
    commit();
    staveId = addStave(score, currentStave()?.clef === "bass" ? "treble" : "bass");
    remember();
    draw();
    return;
  }
  if (cmd === "remove-stave") {
    commit();
    removeStave(score, staveId);
    staveId = score.staves[0].id;
    remember();
    draw();
    return;
  }
  if (cmd === "add-measure") {
    commit();
    const atEnd = cursor.measureIndex === score.measures.length - 1
      && cursor.eventIndex >= (score.measures[cursor.measureIndex].events[staveId] || []).length;
    addMeasure(score);
    if (atEnd) cursor = { measureIndex: score.measures.length - 1, eventIndex: 0 };
    remember();
    draw();
    return;
  }
  if (cmd === "delete-measure") {
    commit();
    deleteMeasure(score, activeMeasureIndex());
    selectedId = null;
    remember();
    draw();
    return;
  }
  if (cmd === "all-staves") return selectAllStaves();
  if (cmd === "delete") return removeSelected();
  if (cmd === "clear-rests") return eraseRests();
  if (cmd === "undo") return undo();
  if (cmd === "redo") return redo();
  if (cmd === "example") { openScore(createExample()); return; }
  if (cmd === "export") return download(value);
}

function pitchIndexAt(x, y, target) {
  const direct = target?.closest?.(".vf-notehead");
  if (direct?.hasAttribute("data-pitch-index")) return Number(direct.getAttribute("data-pitch-index"));
  const scope = target?.closest?.("[data-note-id]") || document;
  const head = [...scope.querySelectorAll(".vf-notehead")].find((item) => {
    const box = item.getBoundingClientRect();
    return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
  });
  return head?.hasAttribute("data-pitch-index") ? Number(head.getAttribute("data-pitch-index")) : null;
}

function addNoteOnVoice(hit, y) {
  const place = findLocation(score, hit.id);
  if (!place || place.event.rest || !place.event.pitches.length || !hit.lineForY) {
    follow(hit.id);
    draw();
    return;
  }
  const clef = score.staves.find((item) => item.id === place.staveId)?.clef || "treble";
  const pitch = pitchFromNoteLine(5 - hit.lineForY(y), clef);
  if (entry.accidental) pitch.accidental = entry.accidental;
  commit();
  const index = addChordPitch(place.event, pitch, score.keySignature);
  follow(place.event.id);
  if (Number.isInteger(index) && index >= 0) selectedPitch = index;
  remember();
  draw();
  statusEl.textContent = "Note ajoutée sur la même voix.";
}

function onPiano(event) {
  const key = event.target.closest("[data-midi]");
  if (!key || !score) return;
  write({ pitch: pitchFromMidi(Number(key.dataset.midi)) });
}

function onScore(event) {
  advancedAfterFullMeasure = false;
  if (!allows("ecrire")) return;
  if (suppressScoreClick) {
    suppressScoreClick = false;
    return;
  }
  const svg = scoreEl.querySelector("svg");
  if (!svg || !score) return;
  const syllable = event.target?.closest?.("[data-lyric-row]");
  if (syllable) {
    score.lyricLine = Number(syllable.getAttribute("data-lyric-row")) || 1;
    score.showLyrics = true;
    follow(syllable.getAttribute("data-note-id"));
    draw();
    lyricEl.focus();
    lyricEl.select();
    return;
  }
  const point = scorePoint(svg, event.clientX, event.clientY);
  const x = point.x;
  const y = point.y;
  const writingNode = event.target?.closest?.("[data-writing-id]");
  const cartoucheNode = event.target?.closest?.("[data-cartouche]");
  const creditNode = event.target?.closest?.("[data-heading='title'], [data-heading='composer'], [data-heading='arranger']");
  if (placingWriting && allows("paroles")) {
    placeWriting(x, y);
    return;
  }
  if (cartoucheNode && allows("paroles")) {
    openCartouche();
    return;
  }
  if (creditNode && allows("ecrire")) {
    openCreditStyle(creditNode.getAttribute("data-heading"));
    return;
  }
  if (editingCartouche) closeCartoucheEdit();
  if (writingNode && allows("paroles")) {
    writingId = writingNode.getAttribute("data-writing-id");
    selectedId = null;
    selection = null;
    draw();
    writingEl.focus();
    writingEl.select();
    return;
  }
  const marked = event.target?.closest?.("[data-note-id]");
  const pitchIndex = pitchIndexAt(event.clientX, event.clientY, event.target);
  const markedHit = marked
    ? hits.find((item) => item.kind === "note" && item.id === marked.getAttribute("data-note-id"))
    : null;
  const hit = markedHit || hitAt(hits, x, y);
  if (!hit) return;
  scoreEl.focus();
  if (hit.kind === "note") {
    staveId = hit.staveId;
    selection = null;
    if (event.detail >= 2) {
      event.preventDefault();
      addNoteOnVoice(hit, y);
      return;
    }
    follow(hit.id);
    if (Number.isInteger(pitchIndex)) selectedPitch = pitchIndex;
    draw();
    if (score.showLyrics && !Number.isInteger(pitchIndex)) lyricEl.focus();
    else scoreEl.focus();
    return;
  }
  const index = hit.slots.findIndex((slot) => slot.x > x);
  staveId = hit.staveId;
  cursor = { measureIndex: hit.measureIndex, eventIndex: index === -1 ? hit.slots.length : index };
  selectedId = null;
  selectedMeasure = hit.measureIndex;
  selection = null;
  entry.pending = false;
  draw();
  showCaret();
  statusEl.textContent = `Mesure ${hit.measureIndex + 1} sélectionnée.`;
}

function onKey(event) {
  if (!score) return;
  if (pdfView) return;
  if (!menuEl.hidden) {
    closeMenu();
    if (event.key === "Escape") {
      event.preventDefault();
      return;
    }
  }
  if (event.key === "Escape" && editingCartouche) {
    event.preventDefault();
    closeCartoucheEdit();
    return;
  }
  if (event.key === "Escape" && creditStyleEl && !creditStyleEl.hidden) {
    event.preventDefault();
    closeCreditStyle();
    return;
  }
  if (event.target.matches("input, select, textarea")) return;
  if (event.key === "Escape" && placingWriting) {
    event.preventDefault();
    placingWriting = false;
    pinnedStatus = "";
    draw();
    return;
  }
  if (!allows("ecrire")) {
    if (score.showLyrics && allows("paroles") && (event.key === " " || event.key === "ArrowRight" || event.key === "-")) {
      event.preventDefault();
      if (event.key === "-") extendLyric();
      else stepLyric(1);
      return;
    }
    if (event.code === "Space" && allows("ecouter")) {
      event.preventDefault();
      if (player.state === "playing") player.pause();
      else player.resume();
    }
    return;
  }
  if ((event.ctrlKey || event.metaKey) && !event.altKey) {
    const command = event.key.toLowerCase();
    if (command === "a" && event.shiftKey) { event.preventDefault(); selectAllStaves(); return; }
    if (command === "a") { event.preventDefault(); selectAll(); return; }
    if (command === "c") { event.preventDefault(); copySelection(); return; }
    if (command === "x") { event.preventDefault(); copySelection(); removeSelected(); return; }
    if (command === "v") { event.preventDefault(); pasteSelection(); return; }
    if (command === "z") { event.preventDefault(); if (event.shiftKey) redo(); else undo(); return; }
    if (command === "y") { event.preventDefault(); redo(); return; }
  }
  const letter = event.key.toLowerCase();
  if ("abcdefg".includes(letter) && letter.length === 1) {
    event.preventDefault();
    write({ pitch: nextPitch(letter), chord: event.shiftKey });
    return;
  }
  if (event.key === ".") {
    event.preventDefault();
    toggleDot();
    return;
  }
  if (score.showLyrics && allows("paroles") && (event.key === " " || event.key === "ArrowRight")) {
    event.preventDefault();
    stepLyric(1);
    return;
  }
  if (score.showLyrics && allows("paroles") && event.key === "-") {
    event.preventDefault();
    extendLyric();
    return;
  }
  const digits = { 1: "w", 2: "h", 3: "q", 4: "8", 5: "16", 6: "32", 7: "64", 8: "128" };
  if (digits[event.key]) { event.preventDefault(); setDuration(digits[event.key]); return; }
  if (letter === "r") { event.preventDefault(); write({ rest: true }); return; }
  if (event.key === "ArrowUp") { event.preventDefault(); nudge(event.shiftKey ? 7 : 1, event.altKey); return; }
  if (event.key === "ArrowDown") { event.preventDefault(); nudge(event.shiftKey ? -7 : -1, event.altKey); return; }
  if (event.key === "ArrowLeft") { event.preventDefault(); moveCursor(-1, event.shiftKey); return; }
  if (event.key === "ArrowRight") { event.preventDefault(); moveCursor(1, event.shiftKey); return; }
  if (event.key === "Backspace" || event.key === "Delete") { event.preventDefault(); removeSelected(); return; }
  if (event.code === "Space" && allows("ecouter")) {
    event.preventDefault();
    if (player.state === "playing") player.pause();
    else player.resume();
    return;
  }
}

function write({ pitch = null, rest = false, chord = false, measureIndex = null, eventIndex = null, stave = null }) {
  if (!allows("ecrire")) return;
  player.stop(false);
  const targetStave = stave || staveId;
  if (chord && selectedId && !entry.neume) {
    const place = findLocation(score, selectedId);
    if (place && !place.event.rest && pitch) {
      commit();
      togglePitch(place.event, pitch, score.keySignature);
      remember();
      draw();
      return;
    }
  }
  if (chordMode && selectedId && pitch && measureIndex === null && !entry.neume) {
    const place = findLocation(score, selectedId);
    if (place && !place.event.rest) {
      commit();
      togglePitch(place.event, pitch, score.keySignature);
      remember();
      draw();
      return;
    }
  }
  let chantPitches = null;
  if (entry.neume && !rest && pitch) {
    const spec = NEUMES.find((item) => item.id === entry.neume);
    if (spec?.notes > 1) {
      if (!neumeDraft || neumeDraft.id !== spec.id) neumeDraft = { id: spec.id, need: spec.notes, pitches: [] };
      neumeDraft.pitches.push({ ...pitch });
      if (neumeDraft.pitches.length < spec.notes) {
        draw();
        return;
      }
      chantPitches = neumeDraft.pitches;
      neumeDraft = { id: spec.id, need: spec.notes, pitches: [] };
    } else if (spec) {
      chantPitches = [{ ...pitch }];
    }
  }
  const writtenMeasure = measureIndex ?? cursor.measureIndex ?? 0;
  const writtenStave = score.staves.find((item) => item.id === targetStave);
  if (writtenStave && !staveOnMeasure(writtenStave, writtenMeasure)) {
    statusEl.textContent = `Cet instrument n'est pas sur le système ${systemIndex(score, writtenMeasure)}.`;
    return;
  }
  const chant = chantPitches ? NEUMES.find((item) => item.id === entry.neume) : null;
  const note = makeEvent({
    rest,
    pitches: rest || !(chantPitches || pitch) ? [] : (chantPitches || [{ ...pitch }]),
    duration: chant ? (chant.free ? "h" : "q") : entry.duration,
    dots: chant ? 0 : entry.dots,
    dynamic: markDynamic(targetStave),
    ...(chant ? { neume: chant.id, free: Boolean(chant.free) } : {}),
  });
  if (tuplet && !rest && !note.neume) note.duration = tuplet.notes[0]?.duration || entry.duration;
  if (tuplet && tuplet.notes[0] && !note.neume) note.dots = tuplet.notes[0].dots;
  if (tuplet && !note.neume) {
    tuplet.notes.push(note);
    if (tuplet.notes.length < 3) {
      statusEl.textContent = `${tuplet.notes.length}/3`;
      return;
    }
    commit();
    const group = uid("t");
    let after = selectedId;
    let inserted = null;
    for (const item of tuplet.notes) {
      item.tupletGroup = group;
      if (measureIndex !== null && after === selectedId) {
        inserted = insertEvent(score, targetStave, measureIndex, eventIndex, item);
        after = inserted;
        measureIndex = null;
      } else {
        inserted = insertAfter(score, targetStave, after, item);
        after = inserted;
      }
    }
    placeCaretAfter(inserted);
    tuplet = null;
    remember();
    draw();
    return;
  }
  commit();
  let measure = measureIndex === null ? cursor.measureIndex : measureIndex;
  let at = measureIndex === null
    ? Math.min(cursor.eventIndex, (score.measures[measure]?.events[targetStave] || []).length)
    : eventIndex;
  if (selection?.allStaves) selection = null;
  const replacing = measureIndex === null ? selectedNotes() : [];
  if (replacing.length) {
    measure = replacing[0].measureIndex;
    at = replacing[0].eventIndex;
    deleteEvents(score, selection.staveId, replacing.map((item) => item.event.id));
    selection = null;
    at = Math.min(at, (score.measures[measure]?.events[targetStave] || []).length);
  }
  const inserted = insertEvent(score, targetStave, measure, at, note);
  placeCaretAfter(inserted);
  entry.pending = false;
  remember();
  draw();
  showCaret();
}

function previousPitch() {
  if (entry.pending && entry.step) {
    return { step: entry.step, octave: entry.octave, accidental: entry.accidental };
  }
  const notes = staveNotes(score, staveId);
  for (let index = noteIndexBefore(notes, cursor); index >= 0; index -= 1) {
    const event = notes[index].event;
    if (!event.rest && event.pitches.length) return event.pitches[0];
  }
  return null;
}

function nextPitch(step) {
  return closestPitch(step, entry.accidental, previousPitch(), score.keySignature);
}

function setDuration(duration) {
  entry.duration = duration;
  entry.neume = null;
  neumeDraft = null;
  draw();
}

function setNeume(id) {
  if (entry.neume === id) {
    entry.neume = null;
    neumeDraft = null;
  } else {
    const spec = NEUMES.find((item) => item.id === id);
    entry.neume = id;
    neumeDraft = spec && spec.notes > 1 ? { id, need: spec.notes, pitches: [] } : null;
    tuplet = null;
  }
  draw();
}

function cycleDots() {
  entry.dots = (entry.dots + 1) % 3;
  const place = selected();
  if (place) {
    const id = place.event.id;
    commit();
    place.event.dots = entry.dots;
    reflowFrom(score, place.staveId, place.measureIndex);
    follow(id);
    remember();
  }
  draw();
}

function toggleDot() {
  const place = selected();
  if (!place) {
    entry.dots = entry.dots ? 0 : 1;
    draw();
    return;
  }
  const id = place.event.id;
  commit();
  place.event.dots = place.event.dots ? 0 : 1;
  entry.dots = place.event.dots;
  reflowFrom(score, place.staveId, place.measureIndex);
  follow(id);
  remember();
  draw();
}

function applyAccidental(value) {
  entry.accidental = entry.accidental === value ? null : value;
  const place = selected();
  if (place && !place.event.rest && place.event.pitches.length) {
    commit();
    const pitch = place.event.pitches[place.event.pitches.length - 1];
    pitch.accidental = pitch.accidental === value ? null : value;
    remember();
  }
  draw();
}

function toggleMark(field, value) {
  const place = selected();
  if (!place) return;
  commit();
  const list = place.event[field];
  place.event[field] = list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
  remember();
  draw();
}

function toggleField(field, value) {
  const place = selected();
  if (!place) return;
  commit();
  place.event[field] = place.event[field] === value ? (typeof value === "boolean" ? false : null) : value;
  remember();
  draw();
}

function toggleBar(field) {
  commit();
  const measure = currentMeasure();
  measure[field] = !measure[field];
  remember();
  draw();
}

function setBar(value) {
  commit();
  const measure = currentMeasure();
  measure.endBar = measure.endBar === value ? "single" : value;
  remember();
  draw();
}

function toggleVolta(value) {
  commit();
  const measure = currentMeasure();
  measure.volta = measure.volta === value ? null : value;
  remember();
  draw();
}

function ensureLyricStyle() {
  const look = lyricLook(score);
  score.lyricStyle = {
    font: look.font,
    size: look.size,
    bold: look.bold,
    italic: look.italic,
    underline: look.underline,
    highlight: look.highlight,
    color: look.color,
  };
  return score.lyricStyle;
}

function fillLyricStyle() {
  lyricFamilyEl.replaceChildren();
  for (const font of LYRIC_FONTS) {
    const option = document.createElement("option");
    option.value = font.id;
    option.textContent = font.label;
    option.style.fontFamily = font.family;
    lyricFamilyEl.append(option);
  }
  const swatch = (parent, items, key, empty) => {
    parent.replaceChildren();
    for (const item of items) {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset[key] = item.id;
      button.title = item.label;
      button.setAttribute("aria-label", item.label);
      button.style.background = item.id || "#fffaf2";
      if (!item.id && empty) button.textContent = "∅";
      parent.append(button);
    }
  };
  swatch(document.querySelector("#lyric-highlight"), LYRIC_HIGHLIGHTS, "lyricHighlight", true);
  swatch(document.querySelector("#lyric-color"), LYRIC_COLORS, "lyricColor", false);
}

function openLyricStyle() {
  if (!score || !allows("paroles")) return;
  lyricStyleEl.hidden = false;
  lyricFontEl.setAttribute("aria-expanded", "true");
  paintLyricStyle();
  placeLyricStyle();
}

function closeLyricStyle() {
  lyricStyleEl.hidden = true;
  lyricFontEl.setAttribute("aria-expanded", "false");
}

function placeLyricStyle() {
  const rect = lyricFontEl.getBoundingClientRect();
  const width = lyricStyleEl.offsetWidth || 300;
  const height = lyricStyleEl.offsetHeight || 280;
  const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
  let top = rect.bottom + 8;
  if (top + height > window.innerHeight - 8) top = Math.max(8, window.innerHeight - height - 8);
  lyricStyleEl.style.left = `${left}px`;
  lyricStyleEl.style.top = `${top}px`;
}

function paintLyricStyle() {
  const look = lyricLook(score);
  lyricFamilyEl.value = look.font;
  lyricSizeEl.value = String(look.size);
  lyricSizeValueEl.textContent = String(look.size);
  lyricStyleEl.querySelector("[data-lyric-style='bold']").setAttribute("aria-pressed", String(look.bold));
  lyricStyleEl.querySelector("[data-lyric-style='italic']").setAttribute("aria-pressed", String(look.italic));
  lyricStyleEl.querySelector("[data-lyric-style='underline']").setAttribute("aria-pressed", String(look.underline));
  lyricStyleEl.querySelectorAll("[data-lyric-highlight]").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.lyricHighlight === look.highlight));
  });
  lyricStyleEl.querySelectorAll("[data-lyric-color]").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.lyricColor === look.color));
  });
  lyricPreviewEl.textContent = score?.measures ? "Au clair de la lune" : "Au clair de la lune";
  lyricPreviewEl.style.fontFamily = look.family;
  lyricPreviewEl.style.fontSize = `${Math.min(look.size, 32)}px`;
  lyricPreviewEl.style.fontWeight = look.bold ? "700" : "400";
  lyricPreviewEl.style.fontStyle = look.italic ? "italic" : "normal";
  lyricPreviewEl.style.textDecoration = look.underline ? "underline" : "none";
  lyricPreviewEl.style.color = look.color;
  lyricPreviewEl.style.background = look.highlight || "var(--paper)";
  lyricEl.style.fontFamily = look.family;
  lyricEl.style.fontWeight = look.bold ? "700" : "400";
  lyricEl.style.fontStyle = look.italic ? "italic" : "normal";
  lyricEl.style.color = look.color;
}

function fillCartoucheStyle() {
  if (!cartoucheFamilyEl) return;
  cartoucheFamilyEl.replaceChildren();
  for (const font of LYRIC_FONTS) {
    const option = document.createElement("option");
    option.value = font.id;
    option.textContent = font.label;
    option.style.fontFamily = font.family;
    cartoucheFamilyEl.append(option);
  }
  const swatch = (parent, items, key) => {
    if (!parent) return;
    parent.replaceChildren();
    for (const item of items) {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset[key] = item.id;
      button.title = item.label;
      button.setAttribute("aria-label", item.label);
      button.style.background = item.id;
      parent.append(button);
    }
  };
  swatch(document.querySelector("#cartouche-color"), LYRIC_COLORS, "cartoucheColor");
  swatch(document.querySelector("#cartouche-background"), CARTOUCHE_BACKGROUNDS, "cartoucheBackground");
  swatch(document.querySelector("#cartouche-border"), [...LYRIC_COLORS, { id: "#fffaf2", label: "Papier" }], "cartoucheBorder");
}

function openCartouche() {
  if (!score || !allows("paroles")) return;
  editingCartouche = true;
  writingId = null;
  placingWriting = false;
  closeLyricStyle();
  draw();
  cartoucheEl.hidden = false;
  placeCartoucheEditor();
  openCartoucheStyle();
  cartoucheEl.focus({ preventScroll: true });
  const oval = scoreEl.querySelector("[data-cartouche]");
  oval?.scrollIntoView({ block: "center", inline: "nearest" });
  placeCartoucheEditor();
  placeCartoucheStyle();
  statusEl.textContent = "Écrivez le texte du cartouche, puis réglez police, taille, couleurs et fond.";
}

function openCartoucheStyle() {
  if (!cartoucheStyleEl) return;
  cartoucheStyleEl.hidden = false;
  cartoucheOpenEl?.setAttribute("aria-expanded", "true");
  paintCartoucheStyle();
  placeCartoucheStyle();
}

function closeCartoucheStyle() {
  if (!cartoucheStyleEl) return;
  cartoucheStyleEl.hidden = true;
  cartoucheOpenEl?.setAttribute("aria-expanded", "false");
}

function closeCartoucheEdit() {
  const wasEditing = editingCartouche;
  editingCartouche = false;
  if (cartoucheEl) cartoucheEl.hidden = true;
  closeCartoucheStyle();
  if (wasEditing && score) {
    draw();
    scoreEl.querySelector("[data-cartouche]")?.scrollIntoView({ block: "center", inline: "nearest" });
  }
}

function placeCartoucheStyle() {
  if (!cartoucheStyleEl || !cartoucheOpenEl) return;
  const rect = cartoucheOpenEl.getBoundingClientRect();
  const width = cartoucheStyleEl.offsetWidth || 300;
  const height = cartoucheStyleEl.offsetHeight || 360;
  const buttonVisible = rect.bottom > 8 && rect.top < window.innerHeight - 8;
  const left = buttonVisible
    ? Math.max(8, Math.min(rect.left, window.innerWidth - width - 8))
    : Math.max(8, Math.round((window.innerWidth - width) / 2));
  let top = buttonVisible ? rect.bottom + 8 : 8;
  if (top + height > window.innerHeight - 8) top = Math.max(8, window.innerHeight - height - 8);
  cartoucheStyleEl.style.left = `${left}px`;
  cartoucheStyleEl.style.top = `${top}px`;
}

function placeCartoucheEditor() {
  if (!cartoucheEl || cartoucheEl.hidden) return;
  const hit = hits.find((item) => item.kind === "cartouche");
  const svg = scoreEl.querySelector("svg");
  if (!hit || !svg) return;
  const rect = svg.getBoundingClientRect();
  const box = svg.viewBox?.baseVal;
  const width = box?.width || Number(svg.getAttribute("width")) || rect.width || 1;
  const height = box?.height || Number(svg.getAttribute("height")) || rect.height || 1;
  const sx = rect.width / width;
  const sy = rect.height / height;
  const look = cartoucheLook(score);
  cartoucheEl.style.left = `${rect.left + (hit.x + hit.w * 0.14) * sx}px`;
  cartoucheEl.style.top = `${rect.top + (hit.y + hit.h * 0.18) * sy}px`;
  cartoucheEl.style.width = `${Math.max(80, hit.w * 0.72 * sx)}px`;
  cartoucheEl.style.height = `${Math.max(36, hit.h * 0.64 * sy)}px`;
  cartoucheEl.style.fontFamily = look.family;
  cartoucheEl.style.fontSize = `${Math.max(12, look.size * sy)}px`;
  cartoucheEl.style.fontWeight = look.bold ? "700" : "400";
  cartoucheEl.style.fontStyle = look.italic ? "italic" : "normal";
  cartoucheEl.style.textDecoration = look.underline ? "underline" : "none";
  cartoucheEl.style.color = look.color;
  cartoucheEl.style.textAlign = look.align;
}

function paintCartoucheStyle() {
  if (!score || !cartoucheStyleEl) return;
  const look = cartoucheLook(score);
  const range = currentCartoucheRange();
  const part = range.end > range.start ? cartoucheStyleAt(score, range.start) : look;
  const fond = range.end > range.start ? (part.highlight || look.background) : look.background;
  cartoucheFamilyEl.value = part.font;
  cartoucheSizeEl.value = String(part.size);
  cartoucheSizeValueEl.textContent = String(part.size);
  cartoucheStyleEl.querySelector("[data-cartouche-style='bold']")?.setAttribute("aria-pressed", String(part.bold));
  cartoucheStyleEl.querySelector("[data-cartouche-style='italic']")?.setAttribute("aria-pressed", String(part.italic));
  cartoucheStyleEl.querySelector("[data-cartouche-style='underline']")?.setAttribute("aria-pressed", String(part.underline));
  cartoucheStyleEl.querySelectorAll("[data-cartouche-align]").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.cartoucheAlign === look.align));
  });
  cartoucheStyleEl.querySelectorAll("[data-cartouche-color]").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.cartoucheColor === part.color));
  });
  cartoucheStyleEl.querySelectorAll("[data-cartouche-background]").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.cartoucheBackground === fond));
  });
  cartoucheStyleEl.querySelectorAll("[data-cartouche-border]").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.cartoucheBorder === look.border));
  });
  if (cartoucheColorPickEl) cartoucheColorPickEl.value = part.color;
  if (cartoucheBackgroundPickEl) cartoucheBackgroundPickEl.value = fond;
  if (cartoucheBorderPickEl) cartoucheBorderPickEl.value = look.border;
  cartouchePreviewEl.textContent = look.text.trim() || "Écrire ici";
  cartouchePreviewEl.style.fontFamily = look.family;
  cartouchePreviewEl.style.fontSize = `${Math.min(look.size, 28)}px`;
  cartouchePreviewEl.style.fontWeight = look.bold ? "700" : "400";
  cartouchePreviewEl.style.fontStyle = look.italic ? "italic" : "normal";
  cartouchePreviewEl.style.textDecoration = look.underline ? "underline" : "none";
  cartouchePreviewEl.style.color = look.color;
  cartouchePreviewEl.style.background = look.background;
  cartouchePreviewEl.style.borderColor = look.border;
  cartouchePreviewEl.style.textAlign = look.align;
  if (editingCartouche) placeCartoucheEditor();
  if (!cartoucheStyleEl.hidden) placeCartoucheStyle();
}

function fillCreditStyle() {
  if (!creditFamilyEl) return;
  creditFamilyEl.replaceChildren();
  for (const font of LYRIC_FONTS) {
    const option = document.createElement("option");
    option.value = font.id;
    option.textContent = font.label;
    option.style.fontFamily = font.family;
    creditFamilyEl.append(option);
  }
  const parent = document.querySelector("#credit-color");
  if (!parent) return;
  parent.replaceChildren();
  for (const item of LYRIC_COLORS) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.creditColor = item.id;
    button.title = item.label;
    button.setAttribute("aria-label", item.label);
    button.style.background = item.id;
    parent.append(button);
  }
  const backgrounds = document.querySelector("#credit-background");
  if (!backgrounds) return;
  backgrounds.replaceChildren();
  for (const item of [{ id: "", label: "Aucun" }, ...CARTOUCHE_BACKGROUNDS]) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.creditBackground = item.id;
    button.title = item.label;
    button.setAttribute("aria-label", item.label);
    button.style.background = item.id || "#fffaf2";
    backgrounds.append(button);
  }
}

function openCreditStyle(kind) {
  if (!score || !allows("ecrire") || !creditStyleEl) return;
  creditKind = kind === "arranger" || kind === "title" ? kind : "composer";
  closeLyricStyle();
  closeCartoucheStyle();
  creditStyleEl.hidden = false;
  creditFontEl?.setAttribute("aria-expanded", "true");
  paintCreditStyle();
  placeCreditStyle();
}

function closeCreditStyle() {
  if (!creditStyleEl) return;
  creditStyleEl.hidden = true;
  creditFontEl?.setAttribute("aria-expanded", "false");
}

function placeCreditStyle() {
  if (!creditStyleEl || !creditFontEl) return;
  const rect = creditFontEl.getBoundingClientRect();
  const width = creditStyleEl.offsetWidth || 300;
  const height = creditStyleEl.offsetHeight || 320;
  const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
  let top = rect.bottom + 8;
  if (top + height > window.innerHeight - 8) top = Math.max(8, window.innerHeight - height - 8);
  creditStyleEl.style.left = `${left}px`;
  creditStyleEl.style.top = `${top}px`;
}

function paintCreditFields() {
  if (!score) return;
  for (const [el, kind] of [[titleEl, "title"], [composerEl, "composer"], [arrangerEl, "arranger"]]) {
    const look = creditLook(score, kind);
    el.style.fontFamily = look.family;
    el.style.fontWeight = look.bold ? "700" : "400";
    el.style.fontStyle = look.italic ? "italic" : "normal";
    el.style.textDecoration = look.underline ? "underline" : "none";
    el.style.color = look.color;
    el.style.background = look.background || "";
  }
}

function paintCreditStyle() {
  if (!score || !creditStyleEl) return;
  const look = creditLook(score, creditKind);
  creditStyleEl.querySelectorAll("[data-credit-kind]").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.creditKind === creditKind));
  });
  creditFamilyEl.value = look.font;
  creditSizeEl.min = creditKind === "title" ? "14" : "10";
  creditSizeEl.max = creditKind === "title" ? "40" : "22";
  creditSizeEl.value = String(look.size);
  creditSizeValueEl.textContent = String(look.size);
  creditStyleEl.querySelector("[data-credit-style='bold']")?.setAttribute("aria-pressed", String(look.bold));
  creditStyleEl.querySelector("[data-credit-style='italic']")?.setAttribute("aria-pressed", String(look.italic));
  creditStyleEl.querySelector("[data-credit-style='underline']")?.setAttribute("aria-pressed", String(look.underline));
  creditStyleEl.querySelectorAll("[data-credit-color]").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.creditColor === look.color));
  });
  creditStyleEl.querySelectorAll("[data-credit-background]").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.creditBackground === look.background));
  });
  if (creditColorPickEl) creditColorPickEl.value = look.color;
  if (creditBackgroundPickEl) creditBackgroundPickEl.value = look.background || "#fffaf2";
  const sample = creditKind === "title"
    ? (score.title || "Titre")
    : creditKind === "arranger"
      ? (score.arranger || "Arrangement")
      : (score.composer || "Compositeur");
  creditPreviewEl.textContent = sample;
  creditPreviewEl.style.fontFamily = look.family;
  creditPreviewEl.style.fontSize = `${look.size}px`;
  creditPreviewEl.style.fontWeight = look.bold ? "700" : "400";
  creditPreviewEl.style.fontStyle = look.italic ? "italic" : "normal";
  creditPreviewEl.style.textDecoration = look.underline ? "underline" : "none";
  creditPreviewEl.style.color = look.color;
  creditPreviewEl.style.background = look.background || "transparent";
  paintCreditFields();
  if (!creditStyleEl.hidden) placeCreditStyle();
}

function fillLanguages() {
  languageEl.replaceChildren();
  let group = "";
  let host = null;
  for (const item of LANGUAGES) {
    if (item.group !== group) {
      group = item.group;
      host = document.createElement("optgroup");
      host.label = group;
      languageEl.append(host);
    }
    const option = document.createElement("option");
    option.value = item.id;
    option.textContent = item.label;
    host.append(option);
  }
}

function paintSingers() {
  const chosen = new Set(score?.singers || []);
  choirEl.querySelectorAll("[data-singer]").forEach((button) => {
    const on = button.dataset.singer === "all" ? chosen.size === SINGER_ORDER.length : chosen.has(button.dataset.singer);
    button.setAttribute("aria-pressed", String(on));
  });
  voicesOnlyEl.setAttribute("aria-pressed", String(Boolean(score?.voicesOnly)));
  if (neuralVoicesEl) {
    neuralVoicesEl.disabled = !neuralAvailable;
    neuralVoicesEl.setAttribute("aria-pressed", String(Boolean(neuralAvailable && score?.neuralVoices)));
  }
  paintVoiceMix();
}

function ensureVoiceRows() {
  if (voiceRowsEl.childElementCount) return;
  for (const id of SINGER_ORDER) {
    const row = document.createElement("div");
    row.className = "voice-row";
    const name = document.createElement("span");
    name.textContent = SINGERS[id].label;
    const input = document.createElement("input");
    input.type = "range";
    input.min = "0";
    input.max = "100";
    input.step = "1";
    input.dataset.voiceVolume = id;
    input.setAttribute("aria-label", `Volume ${SINGERS[id].label}`);
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.exportVoice = id;
    button.textContent = "MP3";
    button.title = `Exporter ${SINGERS[id].label} en MP3`;
    row.append(name, input, button);
    voiceRowsEl.append(row);
  }
}

function paintVoiceMix() {
  ensureVoiceRows();
  const mix = score?.singerMix || {};
  voiceRowsEl.querySelectorAll("[data-voice-volume]").forEach((input) => {
    if (document.activeElement === input) return;
    const value = Number(mix[input.dataset.voiceVolume]);
    input.value = String(Math.round((Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 1) * 100));
  });
}

function openVoiceMix() {
  if (!score || !allows("instruments")) return;
  closeInstrumentMix();
  voiceMixEl.hidden = false;
  voiceLevelsEl.setAttribute("aria-expanded", "true");
  paintVoiceMix();
  placeVoiceMix();
}

function closeVoiceMix() {
  voiceMixEl.hidden = true;
  voiceLevelsEl.setAttribute("aria-expanded", "false");
}

function placeVoiceMix() {
  placeFloating(voiceMixEl, voiceLevelsEl, 320, 360);
}

function paintInstrumentMix() {
  if (!instrumentMixEl || instrumentMixEl.hidden || !score) return;
  const groups = instrumentGroups(score);
  const signature = groups.map((group) => group.key).join("|");
  if (instrumentRowsEl.dataset.signature !== signature) {
    instrumentRowsEl.dataset.signature = signature;
    instrumentRowsEl.replaceChildren();
    if (!groups.length) {
      const empty = document.createElement("p");
      empty.textContent = "Cette partition n'a pas d'instrument.";
      instrumentRowsEl.append(empty);
    }
    for (const group of groups) {
      const row = document.createElement("div");
      row.className = "voice-row instrument-row";
      const name = document.createElement("span");
      name.textContent = group.name;
      const input = document.createElement("input");
      input.type = "range";
      input.min = "0";
      input.max = "100";
      input.step = "1";
      input.dataset.instrumentVolume = group.key;
      input.setAttribute("aria-label", `Volume ${group.name}`);
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.exportInstrument = group.key;
      button.textContent = "MP3";
      button.title = `Télécharger ${group.name} en MP3`;
      row.append(name, input, button);
      instrumentRowsEl.append(row);
    }
  }
  const mix = score.instrumentMix || {};
  instrumentRowsEl.querySelectorAll("[data-instrument-volume]").forEach((input) => {
    if (document.activeElement === input) return;
    const value = Number(mix[input.dataset.instrumentVolume]);
    input.value = String(Math.round((Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 1) * 100));
  });
}

function openInstrumentMix() {
  if (!score || !allows("instruments")) return;
  closeVoiceMix();
  instrumentMixEl.hidden = false;
  instrumentLevelsEl.setAttribute("aria-expanded", "true");
  paintInstrumentMix();
  placeFloating(instrumentMixEl, instrumentLevelsEl, 400, 420);
}

function closeInstrumentMix() {
  instrumentMixEl.hidden = true;
  instrumentLevelsEl.setAttribute("aria-expanded", "false");
}

function placeFloating(panel, anchor, fallbackWidth, fallbackHeight) {
  const rect = anchor.getBoundingClientRect();
  const width = panel.offsetWidth || fallbackWidth;
  const height = panel.offsetHeight || fallbackHeight;
  const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
  let top = rect.bottom + 8;
  if (top + height > window.innerHeight - 8) top = Math.max(8, window.innerHeight - height - 8);
  panel.style.left = `${left}px`;
  panel.style.top = `${top}px`;
}

function writtenVoices(score) {
  const found = new Set();
  for (const stave of score?.staves || []) {
    for (const voice of [1, 2]) {
      const id = singerIdFor(stave, voice);
      if (SINGERS[id]) found.add(id);
    }
  }
  const list = SINGER_ORDER.filter((id) => found.has(id));
  return list.length ? list : ["melody"];
}

async function exportVoices(ids, mixed, isolated = false) {
  if (!score || !allows("exporter")) return;
  if (voiceExporting) return;
  voiceExporting = true;
  const base = fileBase(score.title);
  const chosen = ids || ((score.singers || []).length ? score.singers : writtenVoices(score));
  const jobs = mixed ? [null, ...chosen] : chosen;
  let saved = 0;
  let voices = 0;
  try {
    for (const id of jobs) {
      const copy = cloneScore(score);
      copy.voicesOnly = true;
      copy.singers = id ? [id] : chosen;
      if (id) copy.singerMix = { [id]: 1 };
      const label = SINGERS[id]?.label || id;
      statusEl.textContent = id ? `Export de ${label}…` : "Export du chant…";
      const buffer = await new Performance().renderToBuffer(copy, "", true);
      if (!buffer) {
        if (!mixed) statusEl.textContent = `${label} ne chante pas dans ce morceau.`;
        continue;
      }
      saveFile(mp3Bytes(buffer), "audio/mpeg", id ? `${base}-${label}.mp3` : `${base}-chant.mp3`);
      saved += 1;
      if (id) voices += 1;
      await new Promise((resolve) => window.setTimeout(resolve, 250));
    }
    if (!saved) statusEl.textContent = "Ces voix ne chantent pas, ou le morceau dépasse douze minutes.";
    else if (mixed) statusEl.textContent = voices ? `Chant et ${voices} voix exportés en MP3.` : "Chant exporté en MP3.";
    else if (isolated) statusEl.textContent = voices > 1 ? "Voix isolées en MP3." : "Voix isolée en MP3.";
    else statusEl.textContent = voices > 1 ? "Voix exportées en MP3." : "Voix exportée en MP3.";
  } catch {
    statusEl.textContent = "Export MP3 impossible.";
  } finally {
    voiceExporting = false;
  }
}

function isolate(kind) {
  if (!allows("exporter")) return;
  if (voiceExporting) return;
  if (importedAudio && (!score || !score.staves?.length)) {
    isolateAudio(kind);
    return;
  }
  if (!score) {
    pinStatus(kind === "instruments"
      ? "Importez une partition d'accompagnement ou un audio pour isoler les instruments."
      : "Importez une partition ou un audio pour isoler les voix.");
    return;
  }
  commit();
  if (kind === "instruments") {
    const result = assignInstrumentStaves(score);
    remember();
    draw();
    const names = result.names.filter((name) => name !== "Piano");
    statusEl.textContent = names.length
      ? `Chaque instrument a sa portée : ${names.join(", ")}. Le piano garde deux portées, avec toutes ses notes.`
      : "Le piano garde deux portées, avec toutes ses notes.";
    return;
  }
  const written = assignVoiceStaves(score);
  remember();
  draw();
  statusEl.textContent = written.length
    ? "Soliste, soprano, alto, ténor et basse sont chacun sur leur portée."
    : "Ces voix sont déjà chacune sur leur portée.";
}

async function exportInstruments(keys) {
  if (!score || !allows("exporter")) return;
  if (voiceExporting) return;
  const chosen = new Set(keys || []);
  const groups = instrumentGroups(score).filter((group) => !keys || chosen.has(group.key));
  if (!groups.length) {
    pinStatus("Aucun instrument à télécharger.");
    return;
  }
  voiceExporting = true;
  const base = fileBase(score.title);
  const saved = [];
  try {
    for (const group of groups) {
      statusEl.textContent = `Téléchargement de ${group.name}…`;
      const copy = cloneScore(score);
      const ids = new Set(group.ids);
      copy.staves = copy.staves.filter((stave) => ids.has(stave.id));
      for (const measure of copy.measures) {
        const events = {};
        for (const id of ids) if (measure.events[id]) events[id] = measure.events[id];
        measure.events = events;
      }
      copy.singers = [];
      copy.voicesOnly = false;
      copy.playbackInstrument = "";
      copy.singerMix = {};
      copy.instrumentMix = { [group.key]: 1 };
      const buffer = await new Performance().renderToBuffer(copy, "", true);
      if (!buffer) continue;
      saveFile(mp3Bytes(buffer), "audio/mpeg", `${base}-${fileBase(group.name)}.mp3`);
      saved.push(group.name);
      await new Promise((resolve) => window.setTimeout(resolve, 250));
    }
    pinStatus(saved.length
      ? `Instruments téléchargés : ${saved.join(", ")}.`
      : "Ces instruments ne jouent pas, ou le morceau dépasse douze minutes.");
  } catch {
    pinStatus("Téléchargement impossible.");
  } finally {
    voiceExporting = false;
  }
}

async function isolateAudio(kind) {
  voiceExporting = true;
  const base = fileBase(String(importedAudio.name || "audio").replace(/\.[^.]+$/, ""));
  try {
    const tracks = kind === "instruments" ? instrumentTracks(importedAudio) : voiceTracks(importedAudio);
    if (!tracks.length) {
      pinStatus(kind === "instruments"
        ? "Cet audio ne laisse pas d'instrument à part."
        : "Cet audio ne laisse pas de voix à part.");
      return;
    }
    for (const track of tracks) {
      statusEl.textContent = `Isolement de ${track.name}…`;
      saveFile(mp3Bytes({
        numberOfChannels: track.channels.length,
        sampleRate: track.sampleRate,
        getChannelData: (index) => track.channels[index],
      }), "audio/mpeg", `${base}-${fileBase(track.name)}.mp3`);
      await new Promise((resolve) => window.setTimeout(resolve, 250));
    }
    const names = tracks.map((track) => track.name).join(", ");
    pinStatus(kind === "instruments" ? `Instruments isolés : ${names}.` : `Voix isolées : ${names}.`);
  } catch {
    pinStatus("Isolement impossible.");
  } finally {
    voiceExporting = false;
  }
}

function fillInstruments() {
  instrumentEl.replaceChildren();
  const auto = document.createElement("option");
  auto.value = "";
  auto.textContent = "Chaque portée";
  instrumentEl.append(auto);
  for (const [id, label] of INSTRUMENT_GROUPS) {
    if (id === "singers") continue;
    const group = document.createElement("optgroup");
    group.label = label;
    for (const item of INSTRUMENTS.filter((instrument) => instrument.group === id)) {
      const option = document.createElement("option");
      option.value = item.id;
      option.textContent = item.label;
      group.append(option);
    }
    instrumentEl.append(group);
  }
}

function ensureLyricNote() {
  if (selected()) return true;
  const notes = staveNotes(score, staveId);
  if (!notes.length) return false;
  const at = notes.findIndex((note) => (
    note.measureIndex > cursor.measureIndex
    || (note.measureIndex === cursor.measureIndex && note.eventIndex >= cursor.eventIndex)
  ));
  follow(notes[at >= 0 ? at : 0].event.id);
  return true;
}

function lyricNotes() {
  const place = selected();
  const voice = place?.event.voice || 1;
  return staveNotes(score, staveId).filter((note) => (note.event.voice || 1) === voice && !note.event.rest);
}

function stepLyric(direction) {
  const notes = lyricNotes();
  if (!notes.length) {
    statusEl.textContent = "Écrivez d'abord les notes, puis les paroles.";
    return;
  }
  const index = notes.findIndex((note) => note.event.id === selectedId);
  const next = notes[(index < 0 ? (direction > 0 ? -1 : notes.length) : index) + direction];
  if (!next) return;
  follow(next.event.id);
  draw();
  lyricEl.value = readLyric(next.event, activeLyricLine());
  lyricEl.focus();
  lyricEl.select();
}

function finishSongLine() {
  if (!score || !allows("ecrire")) return;
  const chosen = Number.isInteger(selectedMeasure) ? selectedMeasure : selected()?.measureIndex;
  const at = songEndMeasure(cursor, chosen, advancedAfterFullMeasure);
  commit();
  const ended = endSongLine(score, at);
  if (!ended) return;
  selectedId = null;
  selection = null;
  selectedMeasure = ended.at;
  cursor = { measureIndex: ended.next, eventIndex: 0 };
  advancedAfterFullMeasure = false;
  remember();
  draw();
  statusEl.textContent = `Saut de ligne. La double barre est à la fin de la ligne, et la mesure ${ended.next + 1} commence à la ligne suivante.`;
}

function extendLyric() {
  if (!ensureLyricNote()) {
    statusEl.textContent = "Écrivez d'abord les notes, puis les paroles.";
    return;
  }
  const text = lyricEl.value;
  const notes = lyricNotes();
  const index = notes.findIndex((note) => note.event.id === selectedId);
  const next = notes[index + 1];
  if (!next || !text) {
    if (next) stepLyric(1);
    return;
  }
  commit();
  writeLyric(next.event, activeLyricLine(), text);
  follow(next.event.id);
  remember();
  draw();
  lyricEl.value = text;
  lyricEl.focus();
  lyricEl.select();
}

function patchSelected(field, value) {
  const place = selected();
  if (!place) return;
  place.event[field] = value;
  remember();
  draw();
}

function removeWriting() {
  if (!score || !writingId || !allows("paroles")) return;
  commit();
  deleteWriting(score, writingId);
  writingId = null;
  remember();
  draw();
  statusEl.textContent = "Texte effacé.";
}

function placeWriting(x, y) {
  const frame = frameAt(hits, x, y);
  if (!frame || !score) return;
  commit();
  const item = addWriting(score, {
    text: "Texte",
    measure: frame.measureIndex,
    nx: (x - frame.x) / Math.max(1, frame.w),
    ny: y - frame.originY,
  });
  writingId = item.id;
  placingWriting = false;
  pinnedStatus = "";
  selectedId = null;
  selection = null;
  remember();
  draw();
  writingEl.focus();
  writingEl.select();
}

function chosenRestIds() {
  if (!score) return [];
  if (selection?.allStaves) {
    return passageNotes()
      .filter((note) => note.event.rest && !note.event.hidden)
      .map((note) => note.event.id);
  }
  const notes = selectedNotes();
  if (notes.length) {
    return notes.filter((note) => note.event.rest && !note.event.hidden).map((note) => note.event.id);
  }
  const place = selected();
  if (place?.event.rest && !place.event.hidden) return [place.event.id];
  if (selection || selectedId) return [];
  return null;
}

function eraseRests() {
  if (!score || !allows("ecrire")) return;
  const ids = chosenRestIds();
  if (Array.isArray(ids) && !ids.length) {
    statusEl.textContent = "Sélectionnez les silences à effacer.";
    return;
  }
  commit();
  const count = hideRests(score, null, ids);
  if (!count) {
    past.pop();
    statusEl.textContent = "Sélectionnez les silences à effacer.";
    return;
  }
  selection = null;
  selectedId = null;
  remember();
  draw();
  statusEl.textContent = count > 1
    ? `${count} silences effacés. Les autres notes restent en place.`
    : "Silence effacé. Les autres notes restent en place.";
}

function removeSelected() {
  if (writingId && (score?.writings || []).some((item) => item.id === writingId)) {
    removeWriting();
    return;
  }
  const restsOnly = chosenRestIds();
  if (Array.isArray(restsOnly) && restsOnly.length && (
    selection?.allStaves
      ? passageNotes().every((note) => note.event.rest)
      : (selectedNotes().length ? selectedNotes().every((note) => note.event.rest) : true)
  )) {
    eraseRests();
    return;
  }
  if (selection?.allStaves) {
    const span = measureSpan();
    if (!span) return;
    player.stop(false);
    commit();
    restMeasures(score, span.from, span.to);
    cursor = { measureIndex: span.from, eventIndex: 0 };
    selection = null;
    selectedId = null;
    remember();
    draw();
    statusEl.textContent = "Notes effacées. Les mesures restent en place.";
    return;
  }
  const notes = selectedNotes();
  if (notes.length) {
    player.stop(false);
    commit();
    const first = notes[0];
    restEvents(score, selection.staveId, notes.map((note) => note.event.id));
    staveId = selection.staveId;
    cursor = { measureIndex: first.measureIndex, eventIndex: first.eventIndex };
    selection = null;
    remember();
    draw();
    statusEl.textContent = "Notes effacées. Les autres notes restent en place.";
    return;
  }
  const place = selected();
  if (!place) return;
  const chordNote = pitchFocus();
  if (chordNote && chordNote.id === place.event.id && place.event.pitches.length > 1) {
    player.stop(false);
    commit();
    removeChordPitch(place.event, chordNote.index);
    selectedPitch = place.event.pitches.length > 1 ? Math.min(chordNote.index, place.event.pitches.length - 1) : null;
    remember();
    draw();
    statusEl.textContent = "Note retirée. L'autre note de l'accord reste en place.";
    return;
  }
  player.stop(false);
  commit();
  restEvents(score, place.staveId, [place.event.id]);
  cursor = { measureIndex: place.measureIndex, eventIndex: place.eventIndex };
  remember();
  draw();
  statusEl.textContent = "Note effacée. Les autres notes restent en place.";
}

function measureSpan(current = selection) {
  if (!current?.allStaves || !score?.measures.length) return null;
  const last = score.measures.length - 1;
  const from = Math.max(0, Math.min(current.anchorMeasure, current.focusMeasure, last));
  const to = Math.max(0, Math.min(Math.max(current.anchorMeasure, current.focusMeasure), last));
  return { from, to };
}

function passageNotes() {
  const span = measureSpan();
  if (!span) return [];
  const notes = [];
  for (const stave of score.staves) {
    for (const note of staveNotes(score, stave.id)) {
      if (note.measureIndex >= span.from && note.measureIndex <= span.to) notes.push(note);
    }
  }
  return notes;
}

function selectedNotes() {
  if (!selection || selection.allStaves || selection.staveId !== staveId) return [];
  const notes = staveNotes(score, selection.staveId);
  const from = Math.min(selection.anchorIndex, selection.focusIndex);
  const to = Math.max(selection.anchorIndex, selection.focusIndex);
  if (from < 0 || to >= notes.length) return [];
  return notes.slice(from, to + 1);
}

function selectionIds() {
  const notes = selection?.allStaves ? passageNotes() : selectedNotes();
  return new Set(notes.map((note) => note.event.id));
}

function activeLyricLine() {
  return Math.max(1, Number(score?.lyricLine) || 1);
}

function currentVoice() {
  return selected()?.event.voice || 1;
}

function paintLyricLines() {
  if (!lyricLineEl || !score) return;
  const voice = currentVoice();
  const used = Math.max(activeLyricLine(), nextLyricLine(score, staveId, voice) - 1, 1);
  const selectedValue = String(activeLyricLine());
  lyricLineEl.replaceChildren();
  for (let line = 1; line <= used; line += 1) {
    const option = document.createElement("option");
    option.value = String(line);
    option.textContent = `Ligne ${line}`;
    lyricLineEl.append(option);
  }
  const fresh = document.createElement("option");
  fresh.value = "new";
  fresh.textContent = "Nouvelle ligne";
  lyricLineEl.append(fresh);
  lyricLineEl.value = selectedValue;
}

function lyricIndexes() {
  const notes = voiceEventsOf();
  const chosen = selectedNotes().filter((note) => (note.event.voice || 1) === currentVoice() && !note.event.rest);
  if (chosen.length < 2 && !selection) return null;
  if (!chosen.length) return null;
  const ids = new Set(chosen.map((note) => note.event.id));
  const indexes = new Set();
  notes.forEach((event, index) => {
    if (ids.has(event.id)) indexes.add(index);
  });
  return indexes.size ? indexes : null;
}

function voiceEventsOf(id = staveId, voice = currentVoice()) {
  const notes = [];
  score.measures.forEach((measure) => {
    (measure.events[id] || []).forEach((event) => {
      if (!event.rest && (event.voice || 1) === voice) notes.push(event);
    });
  });
  return notes;
}

function copyLyrics() {
  if (!score || !allows("paroles")) return;
  const syllables = copyLyricLine(score, staveId, currentVoice(), activeLyricLine(), lyricIndexes());
  if (!syllables.some((item) => item.text)) {
    statusEl.textContent = "Aucune parole à copier sur cette ligne.";
    return;
  }
  clipboard = { kind: "lyrics", voice: currentVoice(), line: activeLyricLine(), syllables };
  const count = syllables.filter((item) => item.text).length;
  statusEl.textContent = count > 1 ? `${count} paroles copiées.` : "Parole copiée.";
}

function pasteLyrics(target) {
  if (!score || !allows("paroles")) return;
  if (clipboard?.kind !== "lyrics") copyLyrics();
  if (clipboard?.kind !== "lyrics") return;
  const voice = clipboard.voice || 1;
  if (target === "voices") {
    const others = score.staves.filter((stave) => stave.id !== staveId);
    if (!others.length) {
      statusEl.textContent = "Ajoutez une autre voix pour y coller les paroles.";
      return;
    }
    commit();
    score.showLyrics = true;
    let written = 0;
    for (const stave of others) {
      const destination = voiceEventsOf(stave.id, voice).length ? voice : 1;
      written += pasteLyricLine(score, stave.id, destination, clipboard.line, clipboard.syllables);
    }
    remember();
    draw();
    showLyricLine();
    statusEl.textContent = !written
      ? "Ces voix n'ont pas encore de notes pour les paroles."
      : others.length > 1
        ? `Paroles collées sur ${others.length} autres voix.`
        : "Paroles collées sur l'autre voix.";
    return;
  }
  commit();
  score.showLyrics = true;
  const line = target === "line" ? nextLyricLine(score, staveId, voice) : activeLyricLine();
  const written = pasteLyricLine(score, staveId, voice, line, clipboard.syllables);
  score.lyricLine = line;
  remember();
  draw();
  showLyricLine();
  if (!written) {
    statusEl.textContent = "Écrivez d'abord les notes, puis collez les paroles.";
    return;
  }
  statusEl.textContent = target === "line"
    ? `Paroles collées sur la ligne ${line} de cette voix.`
    : `Paroles collées sur la ligne ${line}.`;
}

function showLyricLine() {
  const line = String(score?.lyricLine || 1);
  window.requestAnimationFrame(() => {
    document.querySelector(`[data-lyric="${line}"]`)?.scrollIntoView({ block: "center", inline: "nearest" });
  });
}

function copySelection() {
  if (selection?.allStaves) {
    const span = measureSpan();
    if (!span) return;
    clipboard = capturePassage(score, span.from, span.to);
    const count = span.to - span.from + 1;
    statusEl.textContent = count > 1
      ? `${count} mesures copiées, toutes les portées.`
      : "Mesure copiée, toutes les portées.";
    return;
  }
  const notes = selectedNotes();
  const source = notes.length ? notes.map((note) => note.event) : (selected()?.event ? [selected().event] : []);
  if (!source.length) return;
  clipboard = { kind: "notes", events: cloneEvents(source) };
  statusEl.textContent = source.length > 1 ? `${source.length} notes copiées.` : "Note copiée.";
}

function pasteSelection() {
  if (!score || !clipboard) return;
  if (clipboard.kind === "passage") {
    commit();
    const at = selection?.allStaves ? measureSpan().to + 1 : cursor.measureIndex;
    const placed = pastePassage(score, at, clipboard);
    if (!placed) return;
    selection = {
      allStaves: true,
      staveId,
      anchorMeasure: placed.at,
      focusMeasure: placed.at + placed.count - 1,
    };
    cursor = { measureIndex: selection.focusMeasure, eventIndex: 0 };
    selectedId = null;
    remember();
    draw();
    statusEl.textContent = placed.count > 1
      ? `${placed.count} mesures collées sur toutes les portées.`
      : "Mesure collée sur toutes les portées.";
    return;
  }
  if (clipboard.kind === "lyrics") {
    pasteLyrics("here");
    return;
  }
  const events = clipboard.kind === "notes" ? clipboard.events : [];
  if (!events.length) return;
  commit();
  let measure = cursor.measureIndex;
  let at = cursor.eventIndex;
  const notes = selectedNotes();
  if (notes.length) {
    measure = notes[0].measureIndex;
    at = notes[0].eventIndex;
    deleteEvents(score, selection.staveId, notes.map((note) => note.event.id));
    staveId = selection.staveId;
    selection = null;
  }
  const list = score.measures[measure]?.events[staveId] || [];
  const ids = insertEvents(score, staveId, measure, Math.min(at, list.length), events);
  const placed = staveNotes(score, staveId);
  const indexes = ids.map((id) => placed.findIndex((note) => note.event.id === id)).filter((index) => index >= 0);
  if (indexes.length) {
    selection = { staveId, anchorIndex: Math.min(...indexes), focusIndex: Math.max(...indexes) };
    const last = placed[Math.max(...indexes)];
    cursor = { measureIndex: last.measureIndex, eventIndex: last.eventIndex + 1 };
  }
  remember();
  draw();
}

function selectAll() {
  const notes = staveNotes(score, staveId);
  if (!notes.length) return;
  selection = { staveId, anchorIndex: 0, focusIndex: notes.length - 1 };
  const last = notes[notes.length - 1];
  cursor = { measureIndex: last.measureIndex, eventIndex: last.eventIndex + 1 };
  draw();
}

function selectAllStaves() {
  let anchor = cursor.measureIndex;
  let focus = cursor.measureIndex;
  if (selection?.allStaves) {
    anchor = selection.anchorMeasure;
    focus = selection.focusMeasure;
  } else if (selection) {
    const notes = selectedNotes();
    if (notes.length) {
      anchor = notes[0].measureIndex;
      focus = notes[notes.length - 1].measureIndex;
    }
  }
  selection = { allStaves: true, staveId, anchorMeasure: anchor, focusMeasure: focus };
  cursor = { measureIndex: Math.max(anchor, focus), eventIndex: 0 };
  draw();
}

function extendSelection(direction) {
  if (selection?.allStaves) {
    const next = selection.focusMeasure + direction;
    if (next < 0 || next >= score.measures.length) return;
    selection = { ...selection, focusMeasure: next };
    cursor = { measureIndex: next, eventIndex: 0 };
    return;
  }
  const notes = staveNotes(score, staveId);
  if (!notes.length) return;
  if (!selection || selection.staveId !== staveId) {
    const current = noteIndexBefore(notes, cursor);
    if (current < 0) {
      const next = stepCursor(score, staveId, cursor, direction);
      if (next.extend) return;
      cursor = { measureIndex: next.measureIndex, eventIndex: next.eventIndex };
      const landed = noteIndexBefore(staveNotes(score, staveId), cursor);
      if (landed < 0) return;
      selection = { staveId, anchorIndex: landed, focusIndex: landed };
      return;
    }
    const nextIndex = current + direction;
    if (nextIndex < 0 || nextIndex >= notes.length) {
      selection = { staveId, anchorIndex: current, focusIndex: current };
      return;
    }
    selection = { staveId, anchorIndex: current, focusIndex: nextIndex };
    const note = notes[nextIndex];
    cursor = { measureIndex: note.measureIndex, eventIndex: note.eventIndex + 1 };
    return;
  }
  const nextIndex = selection.focusIndex + direction;
  if (nextIndex < 0 || nextIndex >= notes.length) return;
  selection = { ...selection, focusIndex: nextIndex };
  const note = notes[nextIndex];
  cursor = { measureIndex: note.measureIndex, eventIndex: note.eventIndex + 1 };
}

let drag = null;

function pointerPoint(event) {
  const svg = scoreEl.querySelector("svg");
  if (!svg) return null;
  return scorePoint(svg, event.clientX, event.clientY);
}

function indexFromHit(hit, x) {
  const notes = staveNotes(score, hit.staveId);
  if (hit.kind === "note") return notes.findIndex((note) => note.event.id === hit.id);
  const slot = hit.slots.findIndex((item) => item.x > x);
  const eventIndex = slot === -1 ? hit.slots.length : slot;
  let found = -1;
  notes.forEach((note, index) => {
    const reached = note.measureIndex < hit.measureIndex
      || (note.measureIndex === hit.measureIndex && note.eventIndex < eventIndex);
    if (reached || (note.measureIndex === hit.measureIndex && note.eventIndex === eventIndex)) found = index;
  });
  return found;
}

function onPointerDown(event) {
  pinnedStatus = "";
  if (event.button !== 0 || event.shiftKey || !score) return;
  if (placingWriting) return;
  const writing = event.target?.closest?.("[data-writing-id]");
  if (writing && allows("paroles")) {
    drag = {
      kind: "writing",
      id: writing.getAttribute("data-writing-id"),
      x: event.clientX,
      y: event.clientY,
      moved: false,
    };
    return;
  }
  const point = pointerPoint(event);
  if (!point) return;
  const hit = hitAt(hits, point.x, point.y);
  if (!hit) return;
  drag = {
    staveId: hit.staveId,
    index: indexFromHit(hit, point.x),
    measureIndex: hit.measureIndex,
    x: event.clientX,
    y: event.clientY,
    moved: false,
  };
}

function onPointerMove(event) {
  if (!drag || !score) return;
  if (drag.kind === "writing") {
    if (!drag.moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 5) return;
    const point = pointerPoint(event);
    if (!point) return;
    const frame = frameAt(hits, point.x, point.y);
    if (!frame) return;
    if (!drag.moved) commit();
    drag.moved = true;
    writingId = drag.id;
    moveWriting(score, drag.id, {
      measure: frame.measureIndex,
      nx: (point.x - frame.x) / Math.max(1, frame.w),
      ny: point.y - frame.originY,
    });
    draw();
    return;
  }
  if (!drag.moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 5) return;
  const point = pointerPoint(event);
  if (!point) return;
  const hit = hitAt(hits, point.x, point.y);
  if (!hit) return;
  if (hit.staveId !== drag.staveId) {
    drag.moved = true;
    const from = Math.min(drag.measureIndex, hit.measureIndex);
    const to = Math.max(drag.measureIndex, hit.measureIndex);
    staveId = drag.staveId;
    selection = { allStaves: true, staveId: drag.staveId, anchorMeasure: from, focusMeasure: to };
    cursor = { measureIndex: to, eventIndex: 0 };
    draw();
    return;
  }
  if (drag.index < 0) return;
  drag.moved = true;
  const focusIndex = indexFromHit(hit, point.x);
  if (focusIndex < 0) return;
  staveId = drag.staveId;
  selection = { staveId, anchorIndex: drag.index, focusIndex };
  const notes = staveNotes(score, staveId);
  const note = notes[focusIndex];
  cursor = { measureIndex: note.measureIndex, eventIndex: note.eventIndex + 1 };
  draw();
}

function onPointerUp() {
  if (!drag) return;
  if (drag.kind === "writing" && drag.moved) remember();
  suppressScoreClick = drag.moved;
  drag = null;
}

function nudge(delta, chromatic = false) {
  const range = selectedNotes();
  const place = selected();
  const chosen = range.length ? range : (place ? [place] : []);
  const targets = chosen.filter((note) => !note.event.rest && note.event.pitches.length);
  const move = (pitch) => (chromatic ? stepSemitone(pitch, delta, score.keySignature) : stepPitch(pitch, delta));
  if (!chosen.length) {
    const base = previousPitch() || { step: entry.step || "c", octave: entry.octave, accidental: null };
    const next = move(base);
    entry.step = next.step;
    entry.octave = next.octave;
    entry.accidental = chromatic ? next.accidental : null;
    entry.pending = true;
    draw();
    return;
  }
  if (!targets.length) return;
  if (!range.length && place && Number.isInteger(selectedPitch) && place.event.pitches[selectedPitch]) {
    commit();
    if (chromatic) {
      const pitch = place.event.pitches[selectedPitch];
      const next = stepSemitone(pitch, delta, score.keySignature);
      pitch.step = next.step;
      pitch.octave = next.octave;
      pitch.accidental = next.accidental;
    } else selectedPitch = shiftPitch(place.event, selectedPitch, delta, score.keySignature);
    remember();
    draw();
    const pitch = Number.isInteger(selectedPitch) ? place.event.pitches[selectedPitch] : null;
    const name = SOLFEGE.find(([step]) => step === pitch?.step)?.[1];
    statusEl.textContent = chromatic ? "Note déplacée d'un demi-ton, hors armure si besoin." : (name ? `${name} déplacée.` : "Note déplacée.");
    return;
  }
  selectedPitch = null;
  commit();
  for (const note of targets) {
    if (!chromatic) shiftEvent(score, note.event.id, delta);
    else {
      note.event.pitches = note.event.pitches.map((pitch) => stepSemitone(pitch, delta, score.keySignature));
    }
  }
  remember();
  draw();
  if (chromatic) statusEl.textContent = "Notes déplacées d'un demi-ton, hors armure si besoin.";
}

function moveCursor(direction, extend = false) {
  if (extend) {
    extendSelection(direction);
    draw();
    scoreEl.querySelector("[data-caret]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
    return;
  }
  if (selection?.allStaves) {
    const span = measureSpan();
    selection = null;
    selectedId = null;
    cursor = {
      measureIndex: direction > 0 ? span.to : span.from,
      eventIndex: direction > 0 ? (score.measures[span.to].events[staveId] || []).length : 0,
    };
  }
  const notes = staveNotes(score, staveId);
  let current = -1;
  if (selection && selection.staveId === staveId) {
    current = direction > 0
      ? Math.max(selection.anchorIndex, selection.focusIndex)
      : Math.min(selection.anchorIndex, selection.focusIndex);
  } else if (selectedId) {
    current = notes.findIndex((note) => note.event.id === selectedId);
  }
  const nextIndex = neighborNote(notes, cursor, current, direction);
  if (nextIndex >= 0) {
    follow(notes[nextIndex].event.id);
    draw();
    showCaret();
    return;
  }
  selection = null;
  selectedId = null;
  entry.pending = false;
  advancedAfterFullMeasure = false;
  const next = stepCursor(score, staveId, cursor, direction);
  if (next.extend) {
    commit();
    addMeasure(score);
    cursor = { measureIndex: score.measures.length - 1, eventIndex: 0 };
    remember();
  } else {
    cursor = { measureIndex: next.measureIndex, eventIndex: next.eventIndex };
  }
  clampCursor();
  draw();
  scoreEl.querySelector("[data-caret]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
}

function follow(eventId) {
  advancedAfterFullMeasure = false;
  const place = findLocation(score, eventId);
  if (!place) return;
  staveId = place.staveId;
  cursor = { measureIndex: place.measureIndex, eventIndex: place.eventIndex + 1 };
  selectedId = eventId;
  selectedMeasure = place.measureIndex;
  selectedPitch = null;
  selection = null;
  entry.pending = false;
}

function placeCaretAfter(eventId) {
  const place = findLocation(score, eventId);
  if (!place) return;
  staveId = place.staveId;
  const next = insertionAfter(score, staveId, eventId);
  if (next) cursor = { measureIndex: next.measureIndex, eventIndex: next.eventIndex };
  advancedAfterFullMeasure = Boolean(next && next.measureIndex > place.measureIndex);
  selectedId = null;
  selectedPitch = null;
  selection = null;
}

function showCaret() {
  scoreEl.querySelector("[data-caret]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
}

function clampCursor() {
  if (!score?.measures.length) return;
  cursor.measureIndex = Math.max(0, Math.min(cursor.measureIndex, score.measures.length - 1));
  const list = score.measures[cursor.measureIndex].events[staveId] || [];
  cursor.eventIndex = Math.max(0, Math.min(cursor.eventIndex, list.length));
  if (selectedId && !findLocation(score, selectedId)) {
    selectedId = null;
    selectedPitch = null;
  }
  if (Number.isInteger(selectedMeasure) && (selectedMeasure < 0 || selectedMeasure >= score.measures.length)) {
    selectedMeasure = null;
  }
  if (Number.isInteger(selectedPitch)) {
    const place = selected();
    if (!place || !place.event.pitches[selectedPitch]) selectedPitch = null;
  }
}

function pitchFocus() {
  if (!Number.isInteger(selectedPitch) || !selectedId) return null;
  const place = selected();
  if (!place || place.event.pitches.length < 2 || !place.event.pitches[selectedPitch]) return null;
  return { id: selectedId, index: selectedPitch };
}

function currentStave() {
  return score?.staves.find((item) => item.id === staveId) || score?.staves[0] || null;
}

function activeMeasureIndex() {
  if (selection?.allStaves) {
    const span = measureSpan();
    if (span) return span.to;
  }
  if (Number.isInteger(selectedMeasure)) return selectedMeasure;
  const place = selected();
  if (place) return place.measureIndex;
  return cursor?.measureIndex || 0;
}

function currentMeasure() {
  const index = Math.max(0, Math.min(score.measures.length - 1, activeMeasureIndex()));
  return score.measures[index];
}

function selected() {
  return selectedId ? findLocation(score, selectedId) : null;
}

function allEvents(id) {
  return score.measures.flatMap((measure) => measure.events[id] || []);
}

function markDynamic(targetStave) {
  const events = allEvents(targetStave);
  let last = "mf";
  for (const event of events) if (event.dynamic) last = event.dynamic;
  return last === entry.dynamic ? null : entry.dynamic;
}

function commit() {
  past.push(cloneScore(score));
  if (past.length > 80) past.shift();
  future = [];
}

function undo() {
  advancedAfterFullMeasure = false;
  if (!past.length) return;
  future.push(cloneScore(score));
  score = past.pop();
  restoreCursor();
}

function redo() {
  advancedAfterFullMeasure = false;
  if (!future.length) return;
  past.push(cloneScore(score));
  score = future.pop();
  restoreCursor();
}

function restoreCursor() {
  if (!score.staves.some((item) => item.id === staveId)) staveId = score.staves[0].id;
  if (selection?.allStaves) {
    const last = score.measures.length - 1;
    selection.anchorMeasure = Math.max(0, Math.min(selection.anchorMeasure, last));
    selection.focusMeasure = Math.max(0, Math.min(selection.focusMeasure, last));
  }
  if (selectedId && !findLocation(score, selectedId)) {
    selectedId = null;
    selectedPitch = null;
  }
  clampCursor();
  remember();
  draw();
}

function remember() {
  score.updated = Date.now();
  const scores = loadLibrary();
  const next = cloneScore(score);
  const index = scores.findIndex((item) => item.id === score.id);
  if (index >= 0) scores[index] = next;
  else scores.unshift(next);
  saveLibrary(scores.slice(0, 30));
  paintSongs();
  queueAccountSave();
}

let accountTimer = 0;

function queueAccountSave() {
  window.clearTimeout(accountTimer);
  accountTimer = window.setTimeout(() => {
    accountSync.then(() => uploadAccount(false)).catch(() => {});
  }, 700);
}

function closedIds() {
  try {
    const data = JSON.parse(localStorage.getItem(CLOSED) || "[]");
    return new Set(Array.isArray(data) ? data.filter((id) => typeof id === "string" && id) : []);
  } catch {
    return new Set();
  }
}

function isClosed(id) {
  return Boolean(id) && closedIds().has(id);
}

function setClosed(id, closed) {
  if (!id) return;
  const ids = closedIds();
  if (closed) ids.add(id);
  else ids.delete(id);
  localStorage.setItem(CLOSED, JSON.stringify([...ids].slice(-60)));
}

function openScores() {
  return loadLibrary().filter((item) => item.id && !isClosed(item.id));
}

function loadLibrary() {
  try {
    const data = JSON.parse(localStorage.getItem(LIBRARY) || "[]");
    return Array.isArray(data) ? data.filter(isScore) : [];
  } catch {
    return [];
  }
}

function quotaExceeded(error) {
  return error?.name === "QuotaExceededError" || error?.code === 22 || error?.code === 1014;
}

function saveLibrary(scores) {
  let kept = Array.isArray(scores) ? scores.slice(0, 30) : [];
  while (kept.length) {
    try {
      localStorage.setItem(LIBRARY, JSON.stringify(kept));
      return kept;
    } catch (error) {
      if (!quotaExceeded(error)) return [];
      kept = kept.slice(0, -1);
    }
  }
  try {
    localStorage.removeItem(LIBRARY);
  } catch {
    /* Le chant ouvert reste en mémoire même si le navigateur refuse d'écrire. */
  }
  return [];
}

function worthKeeping(item) {
  if (!isScore(item)) return false;
  if (noteCount(item) > 0) return true;
  const title = String(item.title || "").trim();
  return Boolean(title) && title !== "Nouvelle chanson";
}

async function saveAccount() {
  await accountSync;
  if (score) remember();
  await uploadAccount(true);
}

async function uploadAccount(announce) {
  const scores = loadLibrary().filter(worthKeeping).slice(0, 30);
  if (!scores.length) {
    if (announce) pinStatus("Rien à sauvegarder pour l'instant.");
    return;
  }
  if (announce) pinStatus("Sauvegarde…");
  try {
    const response = await fetch("/api/scores", {
      method: "PUT",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scores }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (announce) pinStatus(payload.error || "Sauvegarde impossible.");
      return;
    }
    if (!announce) return;
    const count = payload.saved || scores.length;
    pinStatus(`${count} partition${count > 1 ? "s" : ""} sauvegardée${count > 1 ? "s" : ""} sur votre compte. Elles suivent votre connexion, même sur un autre ordinateur.`);
  } catch {
    if (announce) pinStatus("Sauvegarde impossible.");
  }
}

async function openSaved() {
  const dialog = document.querySelector("#scores-dialog");
  const list = document.querySelector("#score-list");
  const note = document.querySelector("#scores-note");
  list.replaceChildren();
  note.textContent = "Chargement…";
  dialog.showModal();
  try {
    const response = await fetch("/api/scores", { credentials: "same-origin" });
    if (!response.ok) {
      note.textContent = "La connexion est nécessaire pour retrouver les partitions.";
      return;
    }
    const { scores } = await response.json();
    note.textContent = scores.length
      ? "Choisissez une partition pour la modifier."
      : "Aucune partition sauvegardée. Écrivez, puis touchez Sauvegarder.";
    for (const item of scores || []) {
      const row = document.createElement("li");
      const label = document.createElement("span");
      const when = item.updated ? new Date(item.updated).toLocaleString("fr") : "";
      label.textContent = when ? `${item.title || "Sans titre"} · ${when}` : (item.title || "Sans titre");
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = "Ouvrir";
      button.addEventListener("click", () => openSavedScore(item.id, dialog));
      row.append(label, button);
      list.append(row);
    }
  } catch {
    note.textContent = "Les partitions sauvegardées sont inaccessibles.";
  }
}

async function openSavedScore(id, dialog) {
  const response = await fetch(`/api/scores/${encodeURIComponent(id)}`, { credentials: "same-origin" });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !isScore(payload.score)) {
    pinStatus("Cette partition ne peut pas être ouverte.");
    return;
  }
  saveLibrary(mergeScores(loadLibrary(), [payload.score]));
  dialog.close();
  openScore(payload.score);
  pinStatus(`${payload.score.title || "Partition"} ouverte. Vous pouvez la modifier.`);
}

async function restoreAccount() {
  try {
    const response = await fetch("/api/scores", { credentials: "same-origin" });
    if (!response.ok) return;
    const { scores } = await response.json();
    if (!scores?.length) return;
    const local = loadLibrary();
    const incoming = [];
    for (const item of scores) {
      const have = local.find((entry) => entry.id === item.id);
      if (have && Number(have.updated || 0) >= Number(item.updated || 0)) continue;
      const full = await fetch(`/api/scores/${encodeURIComponent(item.id)}`, { credentials: "same-origin" });
      if (!full.ok) continue;
      const payload = await full.json();
      if (isScore(payload.score)) {
        separateVoices(payload.score);
        incoming.push(payload.score);
      }
    }
    const useful = mergeScores(local, incoming).filter(worthKeeping).slice(0, 30);
    if (!useful.length) return;
    saveLibrary(useful);
    const reopen = useful.find((item) => !isClosed(item.id));
    if ((!score || !worthKeeping(score)) && reopen) openScore(reopen);
    else paintSongs();
  } catch {
    /* la bibliothèque de ce navigateur reste utilisable */
  }
}

function noteCount(value) {
  let count = 0;
  for (const measure of value?.measures || []) {
    for (const stave of value?.staves || []) {
      for (const event of measure.events?.[stave.id] || []) {
        if (!event.rest && (event.pitches || []).length) count += 1;
      }
    }
  }
  return count;
}

function pinStatus(text) {
  pinnedStatus = text;
  statusEl.textContent = text;
  statusEl.scrollIntoView({ block: "nearest" });
}

function readChosen(file) {
  const blob = file.slice(0, file.size, file.type || "application/octet-stream");
  return blob.arrayBuffer().then((buffer) => new Uint8Array(buffer)).catch(() => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  }));
}

async function receiveMedia(input) {
  const file = input.files?.[0];
  if (!file) return;
  if (!allows("importer")) {
    input.value = "";
    pinStatus("L'import n'est pas ouvert pour ce compte.");
    return;
  }
  const name = file.name;
  const lower = name.toLowerCase();
  const midi = lower.endsWith(".mid") || lower.endsWith(".midi") || file.type === "audio/midi" || file.type === "audio/mid";
  pinStatus("Lecture du fichier…");
  let bytes;
  try {
    bytes = await readChosen(file);
  } catch {
    input.value = "";
    pinStatus("Le fichier n'a pas pu être lu. Choisissez-le encore.");
    return;
  }
  input.value = "";
  if (midi) {
    try {
      const data = await importDocument(name, bytes);
      data.id = uid("p");
      const notes = noteCount(data);
      openScore(data);
      pinStatus(notes
        ? `MIDI importé : ${data.title || name}, ${notes} note${notes > 1 ? "s" : ""}.`
        : "Le MIDI ne contient aucune note.");
    } catch {
      pinStatus("MIDI illisible. Le chant en cours est conservé.");
    }
    return;
  }
  try {
    const context = new AudioContext();
    const copy = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    const buffer = await context.decodeAudioData(copy);
    const channels = [];
    for (let index = 0; index < buffer.numberOfChannels; index += 1) {
      channels.push(buffer.getChannelData(index).slice());
    }
    await context.close();
    importedAudio = { name, sampleRate: buffer.sampleRate, channels };
    pinStatus(`Audio importé : ${name}. Isolez les instruments ou les voix.`);
  } catch {
    pinStatus("Choisissez un fichier audio ou MIDI.");
  }
}

async function receiveFile(input) {
  const file = input.files?.[0];
  if (!file) return;
  if (!allows("importer")) {
    input.value = "";
    pinStatus("L'import n'est pas ouvert pour ce compte.");
    return;
  }
  const name = file.name;
  pinStatus("Lecture du fichier…");
  let bytes;
  try {
    bytes = await readChosen(file);
  } catch {
    input.value = "";
    pinStatus("Le fichier n'a pas pu être lu. Choisissez-le encore.");
    return;
  }
  input.value = "";
  await new Promise((resolve) => setTimeout(resolve, 20));
  let data;
  try {
    data = await importDocument(name, bytes);
  } catch (error) {
    if (error?.message === "pdf") showImportedPdf(name, bytes);
    else pinStatus("Fichier illisible. Le chant en cours est conservé.");
    return;
  }
  data.id = uid("p");
  const notes = noteCount(data);
  openScore(data);
  pinStatus(notes
    ? `Partition importée : ${data.title || "sans titre"}, ${notes} note${notes > 1 ? "s" : ""}.`
    : "Le fichier ne contient aucune note.");
  revealScore();
}

async function takeInbox() {
  if (!allows("importer") || !globalThis.indexedDB) return;
  let record;
  try {
    record = await new Promise((resolve, reject) => {
      const request = indexedDB.open("lutrin-inbox", 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains("files")) request.result.createObjectStore("files");
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const store = request.result.transaction("files", "readwrite").objectStore("files");
        const get = store.get("pdf");
        get.onerror = () => reject(get.error);
        get.onsuccess = () => {
          if (get.result) store.delete("pdf");
          resolve(get.result);
        };
      };
    });
  } catch {
    return;
  }
  if (!record?.bytes) return;
  const name = record.name || "partition.pdf";
  const bytes = new Uint8Array(record.bytes);
  let data;
  try {
    data = await importDocument(name, bytes);
  } catch (error) {
    if (error?.message === "pdf") showImportedPdf(name, bytes);
    else pinStatus("Fichier illisible. Le chant en cours est conservé.");
    return;
  }
  data.id = uid("p");
  const notes = noteCount(data);
  openScore(data);
  pinStatus(notes
    ? `Partition importée : ${data.title || "sans titre"}, ${notes} note${notes > 1 ? "s" : ""}.`
    : "Le fichier ne contient aucune note.");
  revealScore();
}

function fileBase(value) {
  return String(value || "partition").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "partition";
}

function saveFile(data, type, name) {
  const blob = new Blob([data], { type });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  URL.revokeObjectURL(link.href);
}

async function download(kind) {
  if (!allows("exporter")) return;
  const base = fileBase(score.title);
  if (kind === "midi") {
    saveFile(exportMidi(score), "audio/midi", `${base}.mid`);
    return;
  }
  if (kind === "mp3") {
    exportVoices(null, true);
    return;
  }
  if (kind === "pdf") {
    const host = document.createElement("div");
    host.setAttribute("aria-hidden", "true");
    host.style.cssText = "position:fixed;left:-12000px;top:0;width:1120px;";
    document.body.append(host);
    try {
      renderScore(host, score, { width: 1120, compact: true });
      const svg = host.querySelector("svg");
      if (!svg) {
        statusEl.textContent = "PDF impossible";
        return;
      }
      const file = attachScore(await renderScorePdf(svg), exportMusicXml(score), exportJson(score));
      saveFile(file, "application/pdf", `${base}.pdf`);
      statusEl.textContent = "PDF enregistré en portrait, avec quatre mesures par ligne. Il pourra être réimporté, modifié et écouté.";
    } catch {
      statusEl.textContent = "PDF impossible";
    } finally {
      host.remove();
    }
    return;
  }
  const file = {
    json: [exportJson(score), "application/json", `${base}.json`],
    abc: [exportAbc(score), "text/vnd.abc", `${base}.abc`],
    xml: [exportMusicXml(score), "application/vnd.recordare.musicxml+xml", `${base}.musicxml`],
  }[kind];
  saveFile(file[0], file[1], file[2]);
}

function markButtons() {
  document.querySelectorAll("[data-cmd='duration']").forEach((button) => {
    button.setAttribute("aria-pressed", String(!entry.neume && button.dataset.value === entry.duration));
  });
  document.querySelectorAll("[data-cmd='neume']").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.value === entry.neume));
  });
  document.querySelectorAll("[data-cmd='accidental']").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.value === entry.accidental));
  });
  document.querySelector("[data-cmd='chord']")?.setAttribute("aria-pressed", String(chordMode));
  document.querySelector("[data-cmd='tuplet']")?.setAttribute("aria-pressed", String(Boolean(tuplet)));
  document.querySelector("[data-cmd='dot']")?.setAttribute("aria-pressed", String(entry.dots > 0));
  document.querySelector("[data-cmd='lyrics']")?.setAttribute("aria-pressed", String(Boolean(score?.showLyrics)));
  document.querySelector("[data-cmd='writing']")?.setAttribute("aria-pressed", String(placingWriting));
  document.querySelector("[data-cmd='cartouche']")?.setAttribute("aria-pressed", String(editingCartouche));
  document.querySelector("[data-cmd='all-staves']")?.setAttribute("aria-pressed", String(Boolean(selection?.allStaves)));
  const harmonyButton = document.querySelector("[data-cmd='harmonize']");
  if (harmonyButton) {
    harmonyButton.title = selection
      ? "Harmoniser seulement les notes sélectionnées"
      : "Harmoniser la mélodie à quatre voix, avec solo, cordes et piano";
  }
  const chordClear = document.querySelector("[data-cmd='clear-chords']");
  if (chordClear) {
    chordClear.title = selection
      ? "Effacer le chiffrage des notes sélectionnées. Les notes restent."
      : "Effacer le chiffrage des harmonisations. Les notes restent.";
  }
  metronomeEl.setAttribute("aria-pressed", String(Boolean(score?.metronome)));
  loopEl.setAttribute("aria-pressed", String(Boolean(score?.loop)));
}

function paintPiano() {
  pianoEl.replaceChildren();
  const keys = [];
  for (let midi = 48; midi <= 84; midi += 1) keys.push({ midi, black: [1, 3, 6, 8, 10].includes(midi % 12) });
  const whites = keys.filter((key) => !key.black);
  const width = 100 / whites.length;
  whites.forEach((key, index) => pianoEl.appendChild(pianoKey(key, index * width, width, false)));
  keys.filter((key) => key.black).forEach((key) => {
    const index = whites.findIndex((white) => white.midi > key.midi);
    pianoEl.appendChild(pianoKey(key, index * width - width * 0.3, width * 0.6, true));
  });
}

function pianoKey(key, left, width, black) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `key ${black ? "black" : "white"}${activeMidis.has(key.midi) ? " on" : ""}`;
  button.dataset.midi = String(key.midi);
  button.style.left = `${left}%`;
  button.style.width = `${width}%`;
  button.setAttribute("aria-label", NAMES[key.midi % 12] + (Math.floor(key.midi / 12) - 1));
  return button;
}

let noteIndex = new Map();
let litNotes = new Set();
let playingPaint = "";

function indexNotes() {
  noteIndex = new Map();
  const svg = scoreEl.querySelector("svg");
  if (!svg) return;
  svg.querySelectorAll("[data-note-id]").forEach((element) => {
    const id = element.getAttribute("data-note-id");
    if (id && !noteIndex.has(id)) noteIndex.set(id, element);
  });
  svg.querySelectorAll("[id]").forEach((element) => {
    const id = element.id.startsWith("vf-") ? element.id.slice(3) : element.id;
    if (id && !noteIndex.has(id)) noteIndex.set(id, element);
  });
}

const PLAY_FILL = "#6e221e";

function colorNote(id, fill, bold = false) {
  const element = noteIndex.get(id);
  if (!element) return;
  element.querySelectorAll("path").forEach((path) => {
    path.setAttribute("fill", fill);
    path.setAttribute("stroke", fill);
    if (bold) {
      if (!path.hasAttribute("data-play-stroke")) {
        path.setAttribute("data-play-stroke", path.getAttribute("stroke-width") || "");
      }
      const base = Number(path.getAttribute("data-play-stroke"));
      path.setAttribute("stroke-width", String((Number.isFinite(base) && base > 0 ? base : 0.8) + 1.6));
      path.setAttribute("stroke-linejoin", "round");
    } else if (path.hasAttribute("data-play-stroke")) {
      const previous = path.getAttribute("data-play-stroke");
      if (previous) path.setAttribute("stroke-width", previous);
      else path.removeAttribute("stroke-width");
      path.removeAttribute("data-play-stroke");
    }
  });
}

function restingFill(id) {
  if (id === selectedId) return "#8c2f2a";
  if (noteIndex.get(id)?.getAttribute("data-correction")) return "#2458a6";
  return "#221c16";
}

function paintPlaying(ids, midis) {
  activeMidis = midis;
  const key = `${ids.join(",")}|${[...midis].join(",")}|${selectedId || ""}`;
  if (key === playingPaint && noteIndex.size) {
    return;
  }
  playingPaint = key;
  if (scoreEl.querySelector("svg") && score) {
    if (!noteIndex.size) indexNotes();
    const active = new Set(ids);
    for (const id of litNotes) {
      if (!active.has(id)) colorNote(id, restingFill(id));
    }
    for (const id of active) colorNote(id, PLAY_FILL, true);
    litNotes = active;
  }
  pianoEl.querySelectorAll("[data-midi]").forEach((keyEl) => {
    keyEl.classList.toggle("on", midis.has(Number(keyEl.dataset.midi)));
  });
}

function pitchFromMidi(midi) {
  const name = NAMES[((midi % 12) + 12) % 12];
  const octave = Math.floor(midi / 12) - 1;
  if (name.length === 1) return { step: name, octave, accidental: null };
  return { step: name[0], octave, accidental: "#" };
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

document.querySelector("#play").addEventListener("click", () => {
  if (!allows("ecouter") || !score) return;
  if (player.starting) return;
  if (portPianoScore(score)) {
    remember();
    draw();
  }
  player.prime();
  if (player.state !== "paused") {
    statusEl.textContent = score.neuralVoices && neuralAvailable
      ? "Préparation des voix neuronales…"
      : "Préparation de la lecture…";
  }
  const job = player.state === "paused" ? player.resume() : player.play(score, 0);
  Promise.resolve(job).then(() => {
    if (player.muted) statusEl.textContent = "Le volume est à zéro.";
    else if (player.blocked || (player.state === "playing" && player.context?.state !== "running" && player.output?.paused)) statusEl.textContent = "Le navigateur bloque le son. Touchez Jouer encore.";
    else if (player.state !== "playing") statusEl.textContent = "Aucune note à jouer.";
    else statusEl.textContent = "Lecture…";
  }).catch(() => {
    statusEl.textContent = "Lecture impossible.";
  });
});
document.querySelector("#pause").addEventListener("click", () => { if (allows("ecouter")) player.pause(); });
document.querySelector("#stop").addEventListener("click", () => { if (allows("ecouter")) player.stop(true); });
