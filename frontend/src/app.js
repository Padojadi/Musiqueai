import { Performance } from "./playback.js";
import { transcribe } from "./sing.js";
import { hitAt, renderScore } from "./render.js";
import {
  addMeasure,
  addPart,
  addStave,
  cloneScore,
  createExample,
  createScore,
  deleteEvent,
  deleteMeasure,
  exportAbc,
  exportMusicXml,
  findLocation,
  insertAfter,
  insertEvent,
  isScore,
  makeEvent,
  reflowFrom,
  removeStave,
  setMeter,
  shiftEvent,
  stepCursor,
  togglePitch,
  uid,
} from "./score.js";
import {
  ARTICULATIONS,
  CLEFS,
  DURATIONS,
  DYNAMICS,
  INSTRUMENTS,
  KEYS,
  METERS,
  PARTS,
  PART_GROUPS,
  ORNAMENTS,
  SOLFEGE,
  pitchFromNoteLine,
} from "./theory.js";

const LIBRARY = "lutrin.library.v1";
const NAMES = ["c", "c#", "d", "d#", "e", "f", "f#", "g", "g#", "a", "a#", "b"];
const player = new Performance();
player.volume = 0.9;

const libraryEl = document.querySelector("#library");
const scoreEl = document.querySelector("#score");
const pianoEl = document.querySelector("#piano");
const statusEl = document.querySelector("#status");
const titleEl = document.querySelector("#title");
const composerEl = document.querySelector("#composer");
const tempoEl = document.querySelector("#tempo");
const instrumentEl = document.querySelector("#instrument");
const metronomeEl = document.querySelector("#metronome");
const loopEl = document.querySelector("#loop");
const volumeEl = document.querySelector("#volume");
const clefEl = document.querySelector("#clef");
const keyEl = document.querySelector("#key");
const meterEl = document.querySelector("#meter");
const staveEl = document.querySelector("#stave");
const dynamicEl = document.querySelector("#dynamic");
const lyricEl = document.querySelector("#lyric");
const chordEl = document.querySelector("#chord");
const fileEl = document.querySelector("#file");

let score = null;
let staveId = null;
let selectedId = null;
let cursor = { measureIndex: 0, eventIndex: 0 };
let hits = [];
let past = [];
let future = [];
let activeMidis = new Set();
let chordMode = false;
let tuplet = null;
let hearing = null;
const entry = { duration: "q", dots: 0, accidental: null, octave: 4, dynamic: "mf" };

fillSelect(instrumentEl, INSTRUMENTS.map((item) => [item.id, item.label]));
fillSelect(clefEl, CLEFS.map((item) => [item.id, { treble: "𝄞", bass: "𝄢", alto: "𝄡", tenor: "𝄡", percussion: "♩" }[item.id] || item.label]));
fillSelect(keyEl, KEYS.map(([id]) => [id, id]));
fillSelect(meterEl, METERS.map((meter) => [meter, meter]));
fillSelect(dynamicEl, DYNAMICS.map((mark) => [mark, mark]));
fillParts();
const durationGlyph = {'w': '𝅝', 'h': '𝅗𝅥', 'q': '♩', '8': '♪', '16': '♬', '32': '𝅘𝅥𝅯', '64': '𝅘𝅥𝅰', '128': '𝅘𝅥𝅱'};
const accidentalGlyph = {'#': '♯', 'b': '♭', 'n': '♮', '##': '𝄪', 'bb': '𝄫'};
buildButtons("#durations", DURATIONS.map((item) => ({ cmd: "duration", value: item.id, label: durationGlyph[item.id], title: item.label })));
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
player.onstop = () => {
  activeMidis = new Set();
  paintPlaying([], activeMidis);
  if (score) draw();
};

document.querySelector("#write-score").addEventListener("click", () => openScore(createScore()));
document.querySelector("#mic").addEventListener("click", toggleMic);
document.body.addEventListener("click", onClick);
pianoEl.addEventListener("click", onPiano);
scoreEl.addEventListener("click", onScore);
document.addEventListener("keydown", onKey);
titleEl.addEventListener("input", () => { score.title = titleEl.value; remember(); });
composerEl.addEventListener("input", () => { score.composer = composerEl.value; remember(); });
tempoEl.addEventListener("change", () => {
  commit();
  score.tempo = clamp(Number(tempoEl.value) || 96, 36, 240);
  remember();
  draw();
});
instrumentEl.addEventListener("change", () => { score.instrument = instrumentEl.value; remember(); });
metronomeEl.addEventListener("click", () => { score.metronome = !score.metronome; remember(); markButtons(); });
loopEl.addEventListener("click", () => { score.loop = !score.loop; remember(); markButtons(); });
volumeEl.addEventListener("input", () => {
  player.volume = Number(volumeEl.value);
  if (player.master) player.master.gain.value = player.volume;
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
lyricEl.addEventListener("input", () => patchSelected("lyric", lyricEl.value));
chordEl.addEventListener("input", () => patchSelected("chord", chordEl.value));
fileEl.addEventListener("change", async () => {
  const file = fileEl.files?.[0];
  fileEl.value = "";
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!isScore(data)) throw new Error("fichier");
    openScore(data);
  } catch {
    statusEl.textContent = "Fichier illisible.";
  }
});
libraryEl.addEventListener("change", () => {
  const next = loadLibrary().find((item) => item.id === libraryEl.value);
  if (next && next.id !== score?.id) openScore(next);
});
window.addEventListener("resize", () => { if (score) draw(); });

boot();


function fillParts() {
  const select = document.querySelector("#part");
  select.replaceChildren();
  const choir = document.createElement("optgroup");
  choir.label = "Chœur";
  const complete = document.createElement("option");
  complete.value = "choir";
  complete.textContent = "Quatre voix";
  choir.append(complete);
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

function paintLibrary() {
  const scores = loadLibrary();
  const current = libraryEl.value;
  libraryEl.replaceChildren();
  for (const item of scores) {
    const option = document.createElement("option");
    option.value = item.id;
    option.textContent = item.title || "Sans titre";
    libraryEl.appendChild(option);
  }
  if (score && scores.some((item) => item.id === score.id)) libraryEl.value = score.id;
  else if (scores.some((item) => item.id === current)) libraryEl.value = current;
}

function boot() {
  const scores = loadLibrary();
  openScore(scores[0] || createScore());
}

function openScore(next) {
  player.stop(false);
  score = cloneScore(next);
  if (!score.id) score.id = uid("p");
  staveId = score.staves[0].id;
  selectedId = null;
  cursor = { measureIndex: 0, eventIndex: 0 };
  past = [];
  future = [];
  tuplet = null;
  chordMode = false;
  syncForm();
  remember();
  draw();
  scoreEl.focus({ preventScroll: true });
}

function syncForm() {
  setControl(titleEl, score.title || "");
  setControl(composerEl, score.composer || "");
  setControl(tempoEl, String(score.tempo));
  instrumentEl.value = score.instrument;
  metronomeEl.setAttribute("aria-pressed", String(Boolean(score.metronome)));
  loopEl.setAttribute("aria-pressed", String(Boolean(score.loop)));
  paintLibrary();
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
  const place = selected();
  setControl(lyricEl, place?.event.lyric || "");
  setControl(chordEl, place?.event.chord || "");
}

function setControl(element, value) {
  if (document.activeElement === element) return;
  if (element.value !== value) element.value = value;
}

function draw() {
  clampCursor();
  syncForm();
  try {
    hits = renderScore(scoreEl, score, {
      selectedId,
      cursor: { ...cursor, staveId },
      width: scoreEl.clientWidth,
    });
  } catch (error) {
    statusEl.textContent = "Portée illisible.";
    console.error(error);
    return;
  }
  paintPiano();
  markButtons();
  statusEl.textContent = hearing ? "●" : tuplet ? `${tuplet.notes.length}/3` : "";
}

async function toggleMic() {
  if (!score) return;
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
  follow(after);
  remember();
  draw();
}

function onClick(event) {
  const button = event.target.closest("[data-cmd]");
  if (!button || !score) return;
  const { cmd, value } = button.dataset;
  if (cmd === "duration") return setDuration(value);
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
  if (cmd === "pitch") return write({ pitch: { step: value, octave: entry.octave, accidental: entry.accidental } });
  if (cmd === "articulation") return toggleMark("articulations", value);
  if (cmd === "ornament") return toggleField("ornament", value);
  if (cmd === "hairpin") return toggleField("hairpin", value);
  if (cmd === "tie") return toggleField("tie", true);
  if (cmd === "slur") return toggleField("slur", true);
  if (cmd === "repeat") return toggleBar(value === "start" ? "startRepeat" : "endRepeat");
  if (cmd === "bar") return setBar(value);
  if (cmd === "volta") return toggleVolta(Number(value));
  if (cmd === "add-part") {
    commit();
    const ids = addPart(score, document.querySelector("#part").value);
    if (!ids.length) return;
    staveId = ids[0];
    remember();
    draw();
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
    deleteMeasure(score, selected()?.measureIndex || 0);
    selectedId = null;
    remember();
    draw();
    return;
  }
  if (cmd === "delete") return removeSelected();
  if (cmd === "undo") return undo();
  if (cmd === "redo") return redo();
  if (cmd === "example") { openScore(createExample()); return; }
  if (cmd === "export") return download(value);
  if (cmd === "import") fileEl.click();
}

function onPiano(event) {
  const key = event.target.closest("[data-midi]");
  if (!key || !score) return;
  write({ pitch: pitchFromMidi(Number(key.dataset.midi)) });
}

function onScore(event) {
  const svg = scoreEl.querySelector("svg");
  if (!svg || !score) return;
  const rect = svg.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;
  const hit = hitAt(hits, x, y);
  if (!hit) return;
  if (hit.kind === "note") {
    staveId = hit.staveId;
    if (event.shiftKey) {
      const staveHit = hits.find((item) => item.kind === "stave" && item.staveId === hit.staveId && item.measureIndex === hit.measureIndex);
      const place = findLocation(score, hit.id);
      if (staveHit && place && !place.event.rest) {
        commit();
        togglePitch(place.event, clickedPitch(staveHit, y), score.keySignature);
        selectedId = hit.id;
        remember();
        draw();
        return;
      }
    }
    follow(hit.id);
    draw();
    return;
  }
  const pitch = clickedPitch(hit, y);
  const index = hit.slots.findIndex((slot) => slot.x > x);
  write({ pitch, measureIndex: hit.measureIndex, eventIndex: index === -1 ? hit.slots.length : index, stave: hit.staveId });
}

function onKey(event) {
  if (!score) return;
  if (event.target.matches("input, select, textarea")) return;
  const letter = event.key.toLowerCase();
  if ("abcdefg".includes(letter) && letter.length === 1) {
    event.preventDefault();
    write({
      pitch: { step: letter, octave: entry.octave, accidental: entry.accidental },
      chord: event.shiftKey,
    });
    return;
  }
  const digits = { 1: "w", 2: "h", 3: "q", 4: "8", 5: "16", 6: "32", 7: "64", 8: "128" };
  if (digits[event.key]) { event.preventDefault(); setDuration(digits[event.key]); return; }
  if (letter === "r") { event.preventDefault(); write({ rest: true }); return; }
  if (event.key === "ArrowUp") { event.preventDefault(); nudge(event.shiftKey ? 7 : 1); return; }
  if (event.key === "ArrowDown") { event.preventDefault(); nudge(event.shiftKey ? -7 : -1); return; }
  if (event.key === "ArrowLeft") { event.preventDefault(); moveCursor(-1); return; }
  if (event.key === "ArrowRight") { event.preventDefault(); moveCursor(1); return; }
  if (event.key === "Backspace" || event.key === "Delete") { event.preventDefault(); removeSelected(); return; }
  if (event.code === "Space") {
    event.preventDefault();
    if (player.state === "playing") player.pause();
    else player.resume();
    return;
  }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
    event.preventDefault();
    if (event.shiftKey) redo();
    else undo();
  }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "y") {
    event.preventDefault();
    redo();
  }
}

function write({ pitch = null, rest = false, chord = false, measureIndex = null, eventIndex = null, stave = null }) {
  player.stop(false);
  const targetStave = stave || staveId;
  if (chord && selectedId) {
    const place = findLocation(score, selectedId);
    if (place && !place.event.rest && pitch) {
      commit();
      togglePitch(place.event, pitch, score.keySignature);
      remember();
      draw();
      return;
    }
  }
  if (chordMode && selectedId && pitch && measureIndex === null) {
    const place = findLocation(score, selectedId);
    if (place && !place.event.rest) {
      commit();
      togglePitch(place.event, pitch, score.keySignature);
      remember();
      draw();
      return;
    }
  }
  const note = makeEvent({
    rest,
    pitches: rest || !pitch ? [] : [{ ...pitch }],
    duration: entry.duration,
    dots: entry.dots,
    dynamic: markDynamic(targetStave),
  });
  if (tuplet && !rest) note.duration = tuplet.notes[0]?.duration || entry.duration;
  if (tuplet && tuplet.notes[0]) note.dots = tuplet.notes[0].dots;
  if (tuplet) {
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
    follow(inserted);
    tuplet = null;
    remember();
    draw();
    return;
  }
  commit();
  const measure = measureIndex === null ? cursor.measureIndex : measureIndex;
  const at = measureIndex === null
    ? Math.min(cursor.eventIndex, (score.measures[measure]?.events[targetStave] || []).length)
    : eventIndex;
  const inserted = insertEvent(score, targetStave, measure, at, note);
  follow(inserted);
  remember();
  draw();
}

function setDuration(duration) {
  entry.duration = duration;
  const place = selected();
  if (!place) { draw(); return; }
  const id = place.event.id;
  commit();
  place.event.duration = duration;
  reflowFrom(score, place.staveId, place.measureIndex);
  follow(id);
  remember();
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

function patchSelected(field, value) {
  const place = selected();
  if (!place) return;
  place.event[field] = value;
  remember();
  draw();
}

function removeSelected() {
  const place = selected();
  if (!place) return;
  player.stop(false);
  commit();
  deleteEvent(score, place.event.id);
  cursor = { measureIndex: place.measureIndex, eventIndex: place.eventIndex };
  remember();
  draw();
}

function nudge(delta) {
  const place = selected();
  if (!place || place.event.rest) {
    entry.octave = clamp(entry.octave + Math.sign(delta), 1, 7);
    draw();
    return;
  }
  const id = selectedId;
  commit();
  shiftEvent(score, id, delta);
  follow(id);
  remember();
  draw();
}

function moveCursor(direction) {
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
  const place = findLocation(score, eventId);
  if (!place) return;
  staveId = place.staveId;
  cursor = { measureIndex: place.measureIndex, eventIndex: place.eventIndex + 1 };
  selectedId = eventId;
}

function clampCursor() {
  if (!score?.measures.length) return;
  cursor.measureIndex = Math.max(0, Math.min(cursor.measureIndex, score.measures.length - 1));
  const list = score.measures[cursor.measureIndex].events[staveId] || [];
  cursor.eventIndex = Math.max(0, Math.min(cursor.eventIndex, list.length));
  selectedId = cursor.eventIndex > 0 ? list[cursor.eventIndex - 1].id : null;
}

function currentStave() {
  return score?.staves.find((item) => item.id === staveId) || score?.staves[0] || null;
}

function currentMeasure() {
  return score.measures[selected()?.measureIndex || 0];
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

function clickedPitch(hit, y) {
  const pitch = pitchFromNoteLine(5 - hit.lineForY(y), hit.clef);
  pitch.accidental = entry.accidental;
  entry.octave = pitch.octave;
  return pitch;
}

function commit() {
  past.push(cloneScore(score));
  if (past.length > 80) past.shift();
  future = [];
}

function undo() {
  if (!past.length) return;
  future.push(cloneScore(score));
  score = past.pop();
  restoreCursor();
}

function redo() {
  if (!future.length) return;
  past.push(cloneScore(score));
  score = future.pop();
  restoreCursor();
}

function restoreCursor() {
  if (!score.staves.some((item) => item.id === staveId)) staveId = score.staves[0].id;
  if (selectedId && !findLocation(score, selectedId)) selectedId = null;
  clampCursor();
  remember();
  draw();
}

function remember() {
  const scores = loadLibrary().filter((item) => item.id !== score.id);
  scores.unshift(cloneScore(score));
  saveLibrary(scores.slice(0, 30));
}

function loadLibrary() {
  try {
    const data = JSON.parse(localStorage.getItem(LIBRARY) || "[]");
    return Array.isArray(data) ? data.filter(isScore) : [];
  } catch {
    return [];
  }
}

function saveLibrary(scores) {
  localStorage.setItem(LIBRARY, JSON.stringify(scores));
}

function download(kind) {
  const base = (score.title || "partition").replace(/[^\p{L}\p{N}]+/gu, "-");
  const file = {
    json: [JSON.stringify(score, null, 2), "application/json", `${base}.json`],
    abc: [exportAbc(score), "text/vnd.abc", `${base}.abc`],
    xml: [exportMusicXml(score), "application/vnd.recordare.musicxml+xml", `${base}.musicxml`],
  }[kind];
  const blob = new Blob([file[0]], { type: file[1] });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = file[2];
  link.click();
  URL.revokeObjectURL(link.href);
}

function markButtons() {
  document.querySelectorAll("[data-cmd='duration']").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.value === entry.duration));
  });
  document.querySelectorAll("[data-cmd='accidental']").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.value === entry.accidental));
  });
  document.querySelector("[data-cmd='chord']")?.setAttribute("aria-pressed", String(chordMode));
  document.querySelector("[data-cmd='tuplet']")?.setAttribute("aria-pressed", String(Boolean(tuplet)));
  document.querySelector("[data-cmd='dot']")?.setAttribute("aria-pressed", String(entry.dots > 0));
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

function paintPlaying(ids, midis) {
  activeMidis = midis;
  const svg = scoreEl.querySelector("svg");
  if (svg && score) {
    const active = new Set(ids);
    for (const measure of score.measures) {
      for (const stave of score.staves) {
        for (const event of measure.events[stave.id] || []) {
          const element = svg.querySelector(`[id="${event.id}"], [id="vf-${event.id}"]`);
          if (!element) continue;
          const fill = active.has(event.id) ? "#1f6b4a" : event.id === selectedId ? "#8c2f2a" : "#221c16";
          element.querySelectorAll("path").forEach((path) => {
            path.setAttribute("fill", fill);
            path.setAttribute("stroke", fill);
          });
        }
      }
    }
  }
  pianoEl.querySelectorAll("[data-midi]").forEach((key) => {
    key.classList.toggle("on", midis.has(Number(key.dataset.midi)));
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
  if (!score) return;
  if (player.state === "paused") player.resume();
  else player.play(score, 0);
});
document.querySelector("#pause").addEventListener("click", () => player.pause());
document.querySelector("#stop").addEventListener("click", () => player.stop(true));
