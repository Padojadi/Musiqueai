import {
  PARTS,
  STAFF_GROUPS,
  beatUnits,
  eventUnits,
  measureUnits,
  midiOf,
  signatureMap,
  stepPitch,
} from "./theory.js";

let counter = 0;

export function uid(prefix = "n") {
  counter += 1;
  return `${prefix}${Date.now().toString(36)}${counter.toString(36)}`;
}

export function makeEvent(partial = {}) {
  return {
    id: uid("e"),
    rest: false,
    duration: "q",
    dots: 0,
    tupletGroup: null,
    tie: false,
    slur: false,
    ornament: null,
    dynamic: null,
    hairpin: null,
    lyric: "",
    chord: "",
    ...partial,
    pitches: (partial.pitches || []).map((pitch) => ({ ...pitch })),
    articulations: [...(partial.articulations || [])],
    verses: Array.isArray(partial.verses) ? partial.verses.map((line) => String(line || "")) : [],
  };
}

export function readLyric(event, line = 1) {
  const index = Math.max(1, Number(line) || 1) - 1;
  if (!event) return "";
  if (index === 0) return event.lyric || "";
  return event.verses?.[index - 1] || "";
}

function lyricHold(text) {
  return /^[-–—_]+$/.test(String(text || "").trim());
}

/** Syllabe que les chanteurs disent. Un tiret prolonge la voyelle précédente. */
export function lyricToSing(score, event) {
  if (!event) return "";
  const line = Math.max(1, Number(score?.lyricLine) || 1);
  const chosen = readLyric(event, line);
  if (lyricHold(chosen)) return String(chosen).trim();
  if (String(chosen || "").trim()) return String(chosen).trim();
  if (lyricHold(event.lyric)) return String(event.lyric).trim();
  if (String(event.lyric || "").trim()) return String(event.lyric).trim();
  for (const verse of event.verses || []) {
    if (lyricHold(verse)) return String(verse).trim();
    if (String(verse || "").trim()) return String(verse).trim();
  }
  return "";
}

/** Syllabe chantée. Une portée sans texte prend la syllabe dite au même moment par une autre voix. */
export function lyricAt(score, event, others = []) {
  const own = lyricToSing(score, event);
  if (String(own || "").trim() && !lyricHold(own)) return own;
  if (lyricHold(own)) return own;
  for (const other of others) {
    const text = lyricToSing(score, other);
    if (String(text || "").trim() && !lyricHold(text)) return text;
  }
  return "";
}

export function writeLyric(event, line, text) {
  const index = Math.max(1, Number(line) || 1) - 1;
  const value = text == null ? "" : String(text);
  if (index === 0) {
    event.lyric = value;
    return;
  }
  if (!Array.isArray(event.verses)) event.verses = [];
  while (event.verses.length < index) event.verses.push("");
  event.verses[index - 1] = value;
}

export function voiceEvents(score, staveId, voice = 1) {
  const notes = [];
  score.measures.forEach((measure) => {
    (measure.events[staveId] || []).forEach((event) => {
      if (event.rest || (event.voice || 1) !== voice) return;
      notes.push(event);
    });
  });
  return notes;
}

export function lyricDepth(score) {
  let depth = score?.showLyrics ? 1 : 0;
  for (const stave of score?.staves || []) {
    for (const measure of score.measures || []) {
      for (const event of measure.events[stave.id] || []) {
        let lines = event.lyric ? 1 : 0;
        (event.verses || []).forEach((text, index) => {
          if (text) lines = Math.max(lines, index + 2);
        });
        depth = Math.max(depth, lines);
      }
    }
  }
  return depth;
}

export function copyLyricLine(score, staveId, voice, line, indexes = null) {
  return voiceEvents(score, staveId, voice).flatMap((event, index) => {
    if (indexes && !indexes.has(index)) return [];
    return [{ index, text: readLyric(event, line) }];
  });
}

export function pasteLyricLine(score, staveId, voice, line, syllables) {
  const notes = voiceEvents(score, staveId, voice);
  let written = 0;
  for (const item of syllables || []) {
    const event = notes[item.index];
    if (!event) continue;
    writeLyric(event, line, item.text);
    written += 1;
  }
  return written;
}

export function nextLyricLine(score, staveId, voice) {
  let used = 0;
  for (const event of voiceEvents(score, staveId, voice)) {
    if (event.lyric) used = Math.max(used, 1);
    (event.verses || []).forEach((text, index) => {
      if (text) used = Math.max(used, index + 2);
    });
  }
  return used + 1;
}

/** Mesure à terminer. Après une mesure pleine, le curseur est déjà passé à la suivante. */
export function songEndMeasure(cursor, selectedMeasure, advanced) {
  if (Number.isInteger(selectedMeasure)) return selectedMeasure;
  const at = Math.max(0, Math.round(Number(cursor?.measureIndex) || 0));
  if (advanced && (cursor?.eventIndex || 0) === 0 && at > 0) return at - 1;
  return at;
}

/** Saut de ligne : la mesure suivante commence à la ligne suivante, et la double barre passe à la fin de la ligne. */
export function endSongLine(score, measureIndex) {
  if (!score?.measures?.length) return null;
  const at = Math.max(0, Math.min(score.measures.length - 1, Math.round(Number(measureIndex) || 0)));
  const last = score.measures.length - 1;
  if (last !== at && score.measures[last].endBar === "final") score.measures[last].endBar = "single";
  score.measures[at].endBar = "final";
  const breaks = new Set((score.lineBreaks || []).map((value) => Math.round(Number(value))).filter((value) => Number.isInteger(value)));
  breaks.add(at);
  score.lineBreaks = [...breaks].filter((value) => value >= 0 && value < score.measures.length).sort((a, b) => a - b);
  if (at >= score.measures.length - 1) addMeasure(score);
  return { at, next: at + 1 };
}

export function blankMeasure(score) {
  const events = {};
  for (const stave of score.staves) events[stave.id] = [];
  return {
    id: uid("m"),
    startRepeat: false,
    endRepeat: false,
    endBar: "single",
    volta: null,
    events,
  };
}

const VOICE_FACE = {
  solo: { name: "Soliste", short: "Sol" },
  soprano: { name: "Soprano", short: "Sop" },
  alto: { name: "Alto", short: "Alt" },
  tenor: { name: "Tenor", short: "Ten" },
  "bass-voice": { name: "Basse", short: "Bas" },
};

const NUMBERED_VOICES = [
  { name: "Soliste", short: "Sol", part: "solo", instrument: "solo", group: "solo" },
  { name: "Soprano", short: "Sop", part: "soprano", instrument: "soprano", group: "choir" },
  { name: "Alto", short: "Alt", part: "alto", instrument: "alto", group: "choir" },
  { name: "Tenor", short: "Ten", part: "tenor", instrument: "tenor", group: "choir" },
  { name: "Basse", short: "Bas", part: "bass-voice", instrument: "bass", group: "choir" },
];

/** Remplace Lutrin1…5 et l'abréviation lutr par Soliste, Soprano, Alto, Tenor et Basse. */
export function nameVoices(score) {
  if (!score?.staves) return score;
  for (const stave of score.staves) {
    const face = VOICE_FACE[stave.part];
    if (face) {
      if ((stave.choir || 1) > 1) continue;
      stave.name = face.name;
      stave.short = face.short;
      continue;
    }
    const numbered = String(stave.name || "").match(/lutrin\s*(\d+)\s*$/i);
    if (numbered) {
      const index = Number(numbered[1]);
      const voice = NUMBERED_VOICES[index - 1];
      if (voice) {
        Object.assign(stave, voice);
      } else if (/^lutr$/i.test(stave.short || "")) {
        stave.name = `Portée ${index}`;
        stave.short = `P${index}`;
      }
      continue;
    }
    const bare = /^lutrin$/i.test(String(stave.name || "").trim())
      || (/^lutr$/i.test(String(stave.short || "").trim()) && !String(stave.name || "").trim());
    if (bare) {
      stave.name = "Mélodie";
      stave.short = "";
      stave.part = stave.part || "melody";
      if (!stave.instrument || stave.instrument === "piano") stave.instrument = "melody";
    }
  }
  return score;
}

export function createScore() {
  const staveId = uid("s");
  const score = {
    id: uid("p"),
    title: "Nouvelle chanson",
    composer: "",
    arranger: "",
    tempo: 96,
    timeSignature: "4/4",
    keySignature: "C",
    instrument: "piano",
    language: "fr",
    metronome: false,
    loop: false,
    staves: [{ id: staveId, clef: "treble", name: "Mélodie", instrument: "melody", part: "melody" }],
    measures: [],
  };
  for (let i = 0; i < 16; i += 1) score.measures.push(blankMeasure(score));
  return score;
}

export function measureUsed(events) {
  const complete = completeTupletGroups(events);
  return events.reduce((sum, event) => sum + eventUnits(event, complete.has(event.tupletGroup)), 0);
}

/** Déplace le point d'insertion. `extend` demande une mesure quand la dernière est pleine. */
export function stepCursor(score, staveId, cursor, direction) {
  const last = Math.max(0, score.measures.length - 1);
  let measureIndex = Math.max(0, Math.min(cursor.measureIndex || 0, last));
  let list = score.measures[measureIndex].events[staveId] || [];
  let eventIndex = Math.max(0, Math.min(cursor.eventIndex || 0, list.length));
  if (direction < 0) {
    if (eventIndex > 0) eventIndex -= 1;
    else if (measureIndex > 0) {
      measureIndex -= 1;
      eventIndex = (score.measures[measureIndex].events[staveId] || []).length;
    }
    return { measureIndex, eventIndex, extend: false };
  }
  if (eventIndex < list.length) {
    return { measureIndex, eventIndex: eventIndex + 1, extend: false };
  }
  const full = measureUsed(list) >= measureUnits(score.timeSignature);
  if (list.length > 0 && !full) {
    return { measureIndex, eventIndex, extend: false };
  }
  if (measureIndex < last) {
    return { measureIndex: measureIndex + 1, eventIndex: 0, extend: false };
  }
  return { measureIndex, eventIndex, extend: full };
}

/** Emplacement où écrire la note qui suit celle qui vient d'être posée. */
export function insertionAfter(score, staveId, eventId) {
  const place = findLocation(score, eventId);
  if (!place || place.staveId !== staveId) return null;
  const list = score.measures[place.measureIndex].events[staveId] || [];
  const atEnd = place.eventIndex + 1 >= list.length;
  const full = measureUsed(list) >= measureUnits(score.timeSignature);
  if (atEnd && full && place.measureIndex < score.measures.length - 1) {
    return { measureIndex: place.measureIndex + 1, eventIndex: 0 };
  }
  return { measureIndex: place.measureIndex, eventIndex: place.eventIndex + 1 };
}

function groupCounts(events) {
  const counts = new Map();
  for (const event of events) {
    if (!event.tupletGroup) continue;
    counts.set(event.tupletGroup, (counts.get(event.tupletGroup) || 0) + 1);
  }
  return counts;
}

export function completeTupletGroups(events) {
  const counts = groupCounts(events);
  const complete = new Set();
  for (const [id, count] of counts) {
    if (count === 3) complete.add(id);
  }
  return complete;
}

function chunkEvents(events) {
  const counts = groupCounts(events);
  const chunks = [];
  let index = 0;
  while (index < events.length) {
    const group = events[index].tupletGroup;
    if (group && counts.get(group) === 3) {
      const grouped = [];
      while (
        index < events.length
        && events[index].tupletGroup === group
        && grouped.length < 3
      ) {
        grouped.push(events[index]);
        index += 1;
      }
      chunks.push({ events: grouped, tuplet: true });
    } else {
      chunks.push({ events: [events[index]], tuplet: false });
      index += 1;
    }
  }
  return chunks;
}

function chunkUnits(chunk) {
  return chunk.events.reduce((sum, event) => sum + eventUnits(event, chunk.tuplet), 0);
}

export function ensureMeasure(score, index) {
  while (score.measures.length <= index) score.measures.push(blankMeasure(score));
  return score.measures[index];
}

export function reflowFrom(score, staveId, start) {
  const collected = [];
  for (let index = start; index < score.measures.length; index += 1) {
    const list = score.measures[index].events[staveId] || [];
    collected.push(...list);
    score.measures[index].events[staveId] = [];
  }
  const capacity = measureUnits(score.timeSignature);
  let measureIndex = start;
  let used = 0;
  for (const chunk of chunkEvents(collected)) {
    const size = chunkUnits(chunk);
    if (used > 0 && used + size > capacity) {
      measureIndex += 1;
      used = 0;
    }
    const measure = ensureMeasure(score, measureIndex);
    if (!measure.events[staveId]) measure.events[staveId] = [];
    measure.events[staveId].push(...chunk.events);
    used += size;
  }
}

export function reflowAll(score) {
  for (const stave of score.staves) reflowFrom(score, stave.id, 0);
}

export function findLocation(score, eventId) {
  for (let measureIndex = 0; measureIndex < score.measures.length; measureIndex += 1) {
    const measure = score.measures[measureIndex];
    for (const stave of score.staves) {
      const list = measure.events[stave.id] || [];
      const eventIndex = list.findIndex((event) => event.id === eventId);
      if (eventIndex >= 0) {
        return { staveId: stave.id, measureIndex, eventIndex, event: list[eventIndex] };
      }
    }
  }
  return null;
}

export function insertEvent(score, staveId, measureIndex, eventIndex, event) {
  const measure = ensureMeasure(score, measureIndex);
  if (!measure.events[staveId]) measure.events[staveId] = [];
  const list = measure.events[staveId];
  const at = Math.max(0, Math.min(eventIndex, list.length));
  list.splice(at, 0, event);
  reflowFrom(score, staveId, measureIndex);
  return event.id;
}

export function insertAfter(score, staveId, eventId, event) {
  if (!eventId) return insertEvent(score, staveId, 0, 0, event);
  const place = findLocation(score, eventId);
  if (!place || place.staveId !== staveId) {
    return insertEvent(score, staveId, 0, 0, event);
  }
  return insertEvent(score, staveId, place.measureIndex, place.eventIndex + 1, event);
}

export function staveNotes(score, staveId) {
  const notes = [];
  score.measures.forEach((measure, measureIndex) => {
    (measure.events[staveId] || []).forEach((event, eventIndex) => {
      notes.push({ measureIndex, eventIndex, event });
    });
  });
  return notes;
}

export function noteIndexBefore(notes, caret) {
  let found = -1;
  notes.forEach((note, index) => {
    const before = note.measureIndex < caret.measureIndex
      || (note.measureIndex === caret.measureIndex && note.eventIndex < caret.eventIndex);
    if (before) found = index;
  });
  return found;
}

/** Note suivante ou précédente. `selectedIndex` vaut -1 quand seule la barre d'insertion est posée. */
export function neighborNote(notes, cursor, selectedIndex, direction) {
  if (!notes.length) return -1;
  if (selectedIndex >= 0) {
    const next = selectedIndex + direction;
    return next >= 0 && next < notes.length ? next : -1;
  }
  if (direction > 0) {
    return notes.findIndex((note) => (
      note.measureIndex > cursor.measureIndex
      || (note.measureIndex === cursor.measureIndex && note.eventIndex >= cursor.eventIndex)
    ));
  }
  return noteIndexBefore(notes, cursor);
}

export function cloneEvents(events) {
  const groups = new Map();
  return events.map((event) => {
    const copy = makeEvent(event);
    copy.id = uid("e");
    if (!event.tupletGroup) return copy;
    const count = events.filter((item) => item.tupletGroup === event.tupletGroup).length;
    if (count !== 3) {
      copy.tupletGroup = null;
      return copy;
    }
    if (!groups.has(event.tupletGroup)) groups.set(event.tupletGroup, uid("t"));
    copy.tupletGroup = groups.get(event.tupletGroup);
    return copy;
  });
}

function silenceEvent(event) {
  event.rest = true;
  event.placeholder = true;
  event.hidden = false;
  event.pitches = [];
  event.lyric = "";
  event.verses = [];
  event.chord = "";
  event.articulations = [];
  event.ornament = null;
  event.dynamic = null;
  event.hairpin = null;
  event.tie = false;
  event.slur = false;
  delete event.correction;
  delete event.neume;
  delete event.free;
}

/** Remplace les notes par des silences de même durée, sans déplacer les suivantes. */
export function restEvents(score, staveId, ids) {
  const idSet = new Set(ids);
  let count = 0;
  for (const measure of score.measures) {
    for (const event of measure.events[staveId] || []) {
      if (!idSet.has(event.id)) continue;
      silenceEvent(event);
      count += 1;
    }
  }
  return count;
}

/** Vide les notes des mesures choisies et laisse ces mesures à leur place. */
export function restMeasures(score, from, to) {
  const start = Math.max(0, Math.min(from, to, score.measures.length - 1));
  const end = Math.max(0, Math.min(Math.max(from, to), score.measures.length - 1));
  for (let index = start; index <= end; index += 1) {
    for (const list of Object.values(score.measures[index].events || {})) {
      for (const event of list || []) silenceEvent(event);
    }
  }
  return end - start + 1;
}

/** Cache les silences demandés. Sans liste, seulement ceux qui ont remplacé une note. Les autres notes ne bougent pas. */
export function hideRests(score, staveId, ids = null) {
  const wanted = ids ? new Set(ids) : null;
  let count = 0;
  for (const measure of score.measures) {
    const lists = staveId ? [measure.events[staveId]] : Object.values(measure.events || {});
    for (const list of lists) {
      for (const event of list || []) {
        if (!event?.rest || event.hidden) continue;
        if (wanted ? !wanted.has(event.id) : !event.placeholder) continue;
        event.hidden = true;
        count += 1;
      }
    }
  }
  return count;
}

export function deleteEvents(score, staveId, ids) {
  const idSet = new Set(ids);
  let start = score.measures.length;
  for (let measureIndex = 0; measureIndex < score.measures.length; measureIndex += 1) {
    const list = score.measures[measureIndex].events[staveId];
    if (!list) continue;
    const next = list.filter((event) => !idSet.has(event.id));
    if (next.length === list.length) continue;
    start = Math.min(start, measureIndex);
    score.measures[measureIndex].events[staveId] = next;
  }
  if (start === score.measures.length) return null;
  const remaining = score.measures.flatMap((measure) => measure.events[staveId] || []);
  const counts = new Map();
  for (const event of remaining) {
    if (event.tupletGroup) counts.set(event.tupletGroup, (counts.get(event.tupletGroup) || 0) + 1);
  }
  for (const event of remaining) {
    if (event.tupletGroup && counts.get(event.tupletGroup) !== 3) event.tupletGroup = null;
  }
  reflowFrom(score, staveId, start);
  return start;
}

export function insertEvents(score, staveId, measureIndex, eventIndex, events) {
  if (!events.length) return [];
  const measure = ensureMeasure(score, measureIndex);
  if (!measure.events[staveId]) measure.events[staveId] = [];
  const copies = cloneEvents(events);
  const at = Math.max(0, Math.min(eventIndex, measure.events[staveId].length));
  measure.events[staveId].splice(at, 0, ...copies);
  reflowFrom(score, staveId, measureIndex);
  return copies.map((event) => event.id);
}

export function deleteEvent(score, eventId) {
  const place = findLocation(score, eventId);
  if (!place) return null;
  const list = score.measures[place.measureIndex].events[place.staveId];
  const event = list[place.eventIndex];
  if (event.tupletGroup) {
    const group = event.tupletGroup;
    for (const measure of score.measures) {
      for (const item of measure.events[place.staveId] || []) {
        if (item.tupletGroup === group) item.tupletGroup = null;
      }
    }
  }
  list.splice(place.eventIndex, 1);
  reflowFrom(score, place.staveId, place.measureIndex);
  const next = list[place.eventIndex] || list[place.eventIndex - 1] || null;
  return next ? next.id : null;
}

export function sortPitches(pitches, keySignature) {
  return [...pitches].sort((a, b) => midiOf(a, keySignature) - midiOf(b, keySignature));
}

/** Retire une seule note d'un accord et laisse les autres. */
export function removeChordPitch(event, index) {
  if (!event || event.rest || !Array.isArray(event.pitches) || event.pitches.length < 2) return false;
  if (!Number.isInteger(index) || index < 0 || index >= event.pitches.length) return false;
  event.pitches.splice(index, 1);
  return true;
}

export function togglePitch(event, pitch, keySignature) {
  const same = event.pitches.findIndex((item) => (
    item.step === pitch.step
    && item.octave === pitch.octave
    && (item.accidental || null) === (pitch.accidental || null)
  ));
  if (same >= 0) {
    if (event.pitches.length === 1) return event;
    event.pitches.splice(same, 1);
  } else {
    event.pitches.push({ ...pitch });
  }
  event.pitches = sortPitches(event.pitches, keySignature);
  event.rest = false;
  return event;
}

function samePitch(left, right) {
  return left.step === right.step
    && left.octave === right.octave
    && (left.accidental || null) === (right.accidental || null);
}

function placePitch(event, pitch, keySignature) {
  event.pitches.push(pitch);
  event.pitches = sortPitches(event.pitches, keySignature);
  return event.pitches.indexOf(pitch);
}

/** Ajoute une hauteur sur la même voix. Si elle y est déjà, la suivante, du même côté. */
export function addChordPitch(event, pitch, keySignature) {
  if (!event || event.rest || !event.pitches?.length) return null;
  const wanted = { step: pitch.step, octave: pitch.octave, accidental: pitch.accidental || null };
  if (!event.pitches.some((item) => samePitch(item, wanted))) return placePitch(event, wanted, keySignature);
  const midis = event.pitches.map((item) => midiOf(item, keySignature));
  const top = event.pitches[midis.indexOf(Math.max(...midis))];
  const bottom = event.pitches[midis.indexOf(Math.min(...midis))];
  const upward = midiOf(wanted, keySignature) >= (midiOf(top, keySignature) + midiOf(bottom, keySignature)) / 2;
  let cursor = upward ? top : bottom;
  for (let step = 0; step < 16; step += 1) {
    cursor = stepPitch(cursor, upward ? 1 : -1);
    const next = { step: cursor.step, octave: cursor.octave, accidental: null };
    if (!event.pitches.some((item) => item.step === next.step && item.octave === next.octave)) {
      return placePitch(event, next, keySignature);
    }
  }
  return null;
}

/** Monte ou descend une seule hauteur de l'accord, et dit où elle se trouve ensuite. */
export function shiftPitch(event, index, delta, keySignature) {
  const pitch = event.pitches[index];
  if (!pitch) return null;
  const next = stepPitch(pitch, delta);
  pitch.step = next.step;
  pitch.octave = next.octave;
  pitch.accidental = next.accidental;
  event.pitches = sortPitches(event.pitches, keySignature);
  const moved = event.pitches.indexOf(pitch);
  return moved >= 0 ? moved : null;
}

export function shiftEvent(score, eventId, delta) {
  const place = findLocation(score, eventId);
  if (!place || place.event.rest || !place.event.pitches.length) return;
  place.event.pitches = place.event.pitches.map((pitch) => stepPitch(pitch, delta));
}

export function addStave(score, clef = "bass") {
  const stave = {
    id: uid("s"),
    clef,
    name: clef === "bass" ? "Basse" : "Portée",
    rank: 5,
  };
  score.staves.push(stave);
  for (const measure of score.measures) measure.events[stave.id] = [];
  return stave.id;
}

const CHOIR = ["soprano", "alto", "tenor", "bass-voice"];
const CHOIR_VOICE = new Set(CHOIR);

export function addPart(score, partId) {
  if (partId === "choir") {
    const missing = CHOIR.filter((id) => !score.staves.some((stave) => stave.part === id));
    const chosen = missing.length ? missing : CHOIR;
    return chosen.flatMap((id) => addPart(score, id));
  }
  const part = PARTS.find((item) => item.id === partId);
  if (!part) return [];
  const count = score.staves.filter((stave) => stave.part === part.id).length;
  const suffix = count ? ` ${count + 1}` : "";
  const specs = part.staves || [{ clef: part.clef, short: part.short }];
  const created = specs.map((spec, index) => ({
    id: uid("s"),
    clef: spec.clef,
    name: `${part.label}${suffix}`,
    short: `${spec.short}${count ? count + 1 : ""}`,
    group: part.group,
    instrument: part.instrument,
    part: part.id,
    rank: part.rank + index * 0.1,
  }));
  const index = score.staves.findIndex((stave) => (stave.rank ?? 5) > created[0].rank);
  if (index === -1) score.staves.push(...created);
  else score.staves.splice(index, 0, ...created);
  for (const measure of score.measures) {
    for (const stave of created) measure.events[stave.id] = [];
  }
  return created.map((stave) => stave.id);
}

function choirNumbers(score) {
  const numbers = new Set();
  for (const stave of score.staves) {
    if (!CHOIR_VOICE.has(stave.part)) continue;
    numbers.add(stave.choir || 1);
  }
  return [...numbers].sort((a, b) => a - b);
}

function choirHas(score, number, partId) {
  return score.staves.some((stave) => (
    stave.part === partId && (number === 1 ? !stave.choir || stave.choir === 1 : stave.choir === number)
  ));
}

function nextChoirRank(score) {
  const voiceRanks = score.staves
    .filter((stave) => !isInstrumentStave(stave) && stave.rank != null)
    .map((stave) => stave.rank);
  return (voiceRanks.length ? Math.max(...voiceRanks) : 50) + 1;
}

function shiftRanksFrom(score, floor, count) {
  const until = floor + count;
  const blocking = score.staves.filter((stave) => stave.rank != null && stave.rank >= floor && stave.rank < until);
  if (!blocking.length) return;
  const shift = until - Math.min(...blocking.map((stave) => stave.rank));
  for (const stave of score.staves) {
    if (stave.rank != null && stave.rank >= floor) stave.rank += shift;
  }
}

function insertByRank(score, stave) {
  const index = score.staves.findIndex((item) => (item.rank ?? 5) > stave.rank);
  if (index === -1) score.staves.push(stave);
  else score.staves.splice(index, 0, stave);
}

function addChoirBlock(score, parts, choirNumber) {
  if (choirNumber <= 1) return parts.flatMap((part) => addPart(score, part.id));
  const existing = score.staves.filter((stave) => stave.choir === choirNumber);
  const floor = existing.length
    ? Math.max(...existing.map((stave) => stave.rank ?? 0)) + 1
    : nextChoirRank(score);
  shiftRanksFrom(score, floor, parts.length);
  const created = parts.map((part, index) => ({
    id: uid("s"),
    clef: part.clef,
    name: `Chœur ${choirNumber} · ${part.label}`,
    short: `${part.short}${choirNumber}`,
    group: "choir",
    instrument: part.instrument,
    part: part.id,
    choir: choirNumber,
    rank: floor + index,
  }));
  for (const stave of created) insertByRank(score, stave);
  for (const measure of score.measures) {
    for (const stave of created) measure.events[stave.id] = [];
  }
  return created.map((stave) => stave.id);
}

/** Ajoute un groupe de chœur, une famille d'instruments, ou toutes les portées manquantes. */
export function addStaffGroup(score, groupId) {
  const group = STAFF_GROUPS.find((item) => item.id === groupId);
  if (!group) return [];
  const parts = group.parts.map((id) => PARTS.find((item) => item.id === id)).filter(Boolean);
  if (group.ensemble) {
    const ids = [];
    if (!score.staves.some((stave) => stave.part === "solo")) ids.push(...addPart(score, "solo"));
    const missingChoir = CHOIR.filter((id) => !choirHas(score, 1, id));
    ids.push(...missingChoir.flatMap((id) => addPart(score, id)));
    ids.push(...addStaffGroup(score, "instruments"));
    return ids;
  }
  if (!group.choir) {
    const missing = parts.filter((part) => !score.staves.some((stave) => stave.part === part.id));
    return missing.flatMap((part) => addPart(score, part.id));
  }
  const numbers = choirNumbers(score);
  if (group.always) {
    const next = numbers.length ? numbers[numbers.length - 1] + 1 : 1;
    return addChoirBlock(score, parts, next);
  }
  for (const number of numbers) {
    const missing = parts.filter((part) => !choirHas(score, number, part.id));
    if (!missing.length) continue;
    if (number === 1) return missing.flatMap((part) => addPart(score, part.id));
    return addChoirBlock(score, missing, number);
  }
  const next = numbers.length ? numbers[numbers.length - 1] + 1 : 1;
  return addChoirBlock(score, parts, next);
}

const VOICE_PAIRS = [
  { upper: "soprano", lower: "alto", name: "Voix de femmes", short: "Femmes", clef: "treble", part: "women" },
  { upper: "tenor", lower: "bass-voice", name: "Voix d'hommes", short: "Hommes", clef: "bass", part: "men" },
];

function mergeStaves(score, upper, lower, spec) {
  for (const measure of score.measures) {
    const top = measure.events[upper.id] || [];
    const bottom = measure.events[lower.id] || [];
    for (const event of top) event.voice = 1;
    for (const event of bottom) event.voice = 2;
    measure.events[upper.id] = [...top, ...bottom];
    delete measure.events[lower.id];
  }
  upper.name = spec.name;
  upper.short = spec.short;
  upper.clef = spec.clef;
  upper.part = spec.part;
  upper.group = "choir";
  upper.instrument = upper.instrument || "voice";
  score.staves = score.staves.filter((stave) => stave.id !== lower.id);
  return upper.id;
}

/** Réunit soprano et alto, puis ténor et basse. Sinon les deux portées voisines de même clé. */
export function combineVoices(score, staveId) {
  let women = null;
  let men = null;
  for (const pair of VOICE_PAIRS) {
    const upper = score.staves.find((stave) => stave.part === pair.upper);
    const lower = score.staves.find((stave) => stave.part === pair.lower);
    if (!upper || !lower) continue;
    const kept = mergeStaves(score, upper, lower, pair);
    if (pair.part === "women") women = kept;
    else men = kept;
  }
  if (women || men) return { women, men, staveId: women || men };
  const index = Math.max(0, score.staves.findIndex((stave) => stave.id === staveId));
  const current = score.staves[index];
  const neighbor = score.staves[index + 1] || score.staves[index - 1];
  if (!current || !neighbor) return { women: null, men: null, staveId };
  const treble = current.clef !== "bass" && neighbor.clef !== "bass";
  const bass = current.clef === "bass" && neighbor.clef === "bass";
  if (!treble && !bass) return { women: null, men: null, staveId, mixed: true };
  const upper = score.staves.indexOf(current) < score.staves.indexOf(neighbor) ? current : neighbor;
  const lower = upper === current ? neighbor : current;
  const spec = treble
    ? { name: "Voix de femmes", short: "Femmes", clef: "treble", part: "women" }
    : { name: "Voix d'hommes", short: "Hommes", clef: "bass", part: "men" };
  const kept = mergeStaves(score, upper, lower, spec);
  return { women: treble ? kept : null, men: bass ? kept : null, staveId: kept };
}

const SPLIT_PARTS = {
  women: ["soprano", "alto"],
  men: ["tenor", "bass-voice"],
};

/** Rend au soprano, à l'alto, au ténor et à la basse les voix qui avaient été réunies. */
export function separateVoices(score) {
  if (!score?.staves?.length) return false;
  let changed = false;
  const staves = [];
  for (const stave of score.staves) {
    const pair = SPLIT_PARTS[stave.part];
    if (!pair) {
      staves.push(stave);
      continue;
    }
    changed = true;
    const upper = PARTS.find((part) => part.id === pair[0]);
    const lowerPart = PARTS.find((part) => part.id === pair[1]);
    const lower = {
      id: uid("s"),
      name: lowerPart.label,
      short: lowerPart.short,
      clef: lowerPart.clef,
      instrument: lowerPart.instrument,
      part: lowerPart.id,
      group: "choir",
      rank: lowerPart.rank,
    };
    Object.assign(stave, {
      name: upper.label,
      short: upper.short,
      clef: upper.clef,
      instrument: upper.instrument,
      part: upper.id,
      group: "choir",
      rank: upper.rank,
    });
    for (const measure of score.measures || []) {
      if (!measure.events) measure.events = {};
      const events = measure.events[stave.id] || [];
      const kept = [];
      const moved = [];
      for (const event of events) {
        if (Number(event.voice) === 2) moved.push(event);
        else kept.push(event);
        delete event.voice;
      }
      measure.events[stave.id] = kept;
      measure.events[lower.id] = moved;
    }
    staves.push(stave, lower);
  }
  if (changed) score.staves = staves;
  return changed;
}

export function removeStave(score, staveId) {
  if (score.staves.length < 2) return;
  score.staves = score.staves.filter((stave) => stave.id !== staveId);
  for (const measure of score.measures) delete measure.events[staveId];
}

const VOICE_PARTS = new Set(["melody", "soprano", "alto", "tenor", "bass-voice", "women", "men", "solo"]);

/** Une ligne d'orchestre ou d'accompagnement. Les voix et le soliste n'en font pas partie. */
export function isInstrumentStave(stave) {
  if (!stave) return false;
  if (stave.group === "choir" || stave.group === "solo" || VOICE_PARTS.has(stave.part)) return false;
  return stave.group === "orchestra" || stave.group === "accompaniment";
}

/** Retire des lignes d'instruments. Sans liste, retire toutes. Une voix passée dans la liste est ignorée. */
export function removeInstrumentStaves(score, staveIds = null) {
  const wanted = staveIds ? new Set(staveIds) : null;
  const dropping = score.staves.filter((stave) => (
    isInstrumentStave(stave) && (!wanted || wanted.has(stave.id))
  ));
  const kept = score.staves.filter((stave) => !dropping.includes(stave));
  if (!dropping.length || !kept.length) {
    return { removed: [], kept: score.staves.map((stave) => stave.id) };
  }
  const dropIds = new Set(dropping.map((stave) => stave.id));
  score.staves = kept;
  for (const measure of score.measures) {
    for (const id of dropIds) delete measure.events[id];
  }
  return {
    removed: dropping.map((stave) => ({
      id: stave.id,
      name: stave.name,
      part: stave.part,
      clef: stave.clef,
    })),
    kept: kept.map((stave) => stave.id),
  };
}

/** Efface le chiffrage (I, V, ii…). `eventIds` limite l'effacement. Les notes restent. */
export function clearChords(score, eventIds = null) {
  const wanted = eventIds ? new Set(eventIds) : null;
  let count = 0;
  for (const measure of score.measures) {
    for (const list of Object.values(measure.events || {})) {
      for (const event of list || []) {
        if (!event?.chord) continue;
        if (wanted && !wanted.has(event.id)) continue;
        event.chord = "";
        count += 1;
      }
    }
  }
  return count;
}

export function addMeasure(score) {
  score.measures.push(blankMeasure(score));
}

export function insertMeasures(score, index, count = 1) {
  const at = Math.max(0, Math.min(index, score.measures.length));
  const blanks = [];
  for (let step = 0; step < Math.max(1, count); step += 1) blanks.push(blankMeasure(score));
  score.measures.splice(at, 0, ...blanks);
  shiftWritings(score, at, blanks.length);
  shiftSpans(score, at, blanks.length);
  shiftLineBreaks(score, at, blanks.length);
  if (score.preludeMeasures && at < score.preludeMeasures) score.preludeMeasures += blanks.length;
  return at;
}

/** Mesures entières, toutes les portées, prêtes à être recollées plus loin. */
export function capturePassage(score, from, to) {
  const start = Math.max(0, Math.min(from, to));
  const end = Math.min(score.measures.length - 1, Math.max(from, to));
  if (end < start) return { kind: "passage", measures: [] };
  return {
    kind: "passage",
    measures: score.measures.slice(start, end + 1).map((measure) => ({
      startRepeat: measure.startRepeat,
      endRepeat: measure.endRepeat,
      endBar: measure.endBar,
      volta: measure.volta,
      events: Object.fromEntries(score.staves.map((stave) => [
        stave.id,
        (measure.events[stave.id] || []).map((event) => makeEvent(event)),
      ])),
    })),
  };
}

/** Un système à copier compte quatre mesures, la ligne habituelle. */
export const BORROW_SYSTEM = 4;

/** Toute la partition, puis chaque système, quatre mesures ou moins après une fin de chant. */
export function passageSpans(score) {
  const total = score?.measures?.length || 0;
  const last = Math.max(0, total - 1);
  const spans = [{ id: "all", label: "Toute la partition", from: 0, to: last }];
  scoreLines(score, BORROW_SYSTEM).forEach((line, index) => {
    if (!line.count) return;
    const from = line.from;
    const to = Math.min(last, line.from + line.count - 1);
    spans.push({
      id: `system:${index + 1}`,
      label: `Système ${index + 1} · mesures ${from + 1} à ${to + 1}`,
      from,
      to,
    });
  });
  return spans;
}

function sameBorrowedStave(target, source) {
  if ((target.part || "") !== (source.part || "")) return false;
  if (target.clef && source.clef && target.clef !== source.clef) return false;
  return true;
}

function looseStave(score, stave) {
  const id = uid("s");
  const copy = {
    id,
    clef: stave.clef || "treble",
    name: stave.name || "Portée",
    short: stave.short || "",
    instrument: stave.instrument || "piano",
    part: stave.part || "",
    group: stave.group || "",
    rank: stave.rank,
  };
  score.staves.push(copy);
  for (const measure of score.measures) {
    if (!measure.events) measure.events = {};
    measure.events[id] = [];
  }
  return copy;
}

/** Relie chaque portée source à une portée du chant, et crée celles qui manquent. */
function alignBorrowedStaves(target, source) {
  const used = new Set();
  const map = new Map();
  for (const stave of source.staves || []) {
    const match = target.staves.find((item) => !used.has(item.id) && sameBorrowedStave(item, stave));
    if (match) {
      used.add(match.id);
      map.set(stave.id, match.id);
      continue;
    }
    const known = PARTS.find((item) => item.id === stave.part);
    if (known) {
      const before = new Set(target.staves.map((item) => item.id));
      addPart(target, known.id);
      const created = target.staves.filter((item) => !before.has(item.id));
      const chosen = created.find((item) => !used.has(item.id) && item.clef === stave.clef)
        || created.find((item) => !used.has(item.id));
      if (chosen) {
        used.add(chosen.id);
        map.set(stave.id, chosen.id);
        continue;
      }
    }
    const created = looseStave(target, stave);
    used.add(created.id);
    map.set(stave.id, created.id);
  }
  return map;
}

/** Insère un autre chant, ou l'un de ses systèmes, dans le chant déjà ouvert. */
export function borrowInto(target, source, { from = 0, to = null, at = 0 } = {}) {
  if (!isScore(target) || !isScore(source) || target === source || !source.measures?.length) return null;
  const start = Math.max(0, Math.min(from, source.measures.length - 1));
  const end = Math.max(start, Math.min(to == null ? source.measures.length - 1 : to, source.measures.length - 1));
  const map = alignBorrowedStaves(target, source);
  const atIndex = insertMeasures(target, at, end - start + 1);
  for (let offset = 0; offset <= end - start; offset += 1) {
    const origin = source.measures[start + offset];
    const measure = target.measures[atIndex + offset];
    measure.startRepeat = Boolean(origin.startRepeat);
    measure.endRepeat = Boolean(origin.endRepeat);
    measure.endBar = origin.endBar || "single";
    measure.volta = origin.volta ?? null;
    for (const stave of source.staves) {
      const dest = map.get(stave.id);
      if (!dest) continue;
      measure.events[dest] = cloneEvents(origin.events?.[stave.id] || []);
    }
  }
  if (!Array.isArray(target.writings)) target.writings = [];
  for (const writing of source.writings || []) {
    const place = Number(writing.measure) || 0;
    if (place < start || place > end) continue;
    target.writings.push(clampWriting(target, {
      id: uid("w"),
      text: writing.text,
      measure: atIndex + (place - start),
      nx: writing.nx,
      ny: writing.ny,
    }));
  }
  return { at: atIndex, count: end - start + 1, staves: map.size };
}

/** Numéro de système d'une mesure. Une fin de chant peut raccourcir la ligne. */
export function systemIndex(score, measureIndex) {
  const lines = scoreLines(score, BORROW_SYSTEM);
  const at = Math.max(0, Math.round(Number(measureIndex) || 0));
  const found = lines.findIndex((line) => at >= line.from && at < line.from + Math.max(1, line.count));
  return found >= 0 ? found + 1 : Math.max(1, lines.length);
}

export function systemCount(score) {
  return Math.max(1, scoreLines(score, BORROW_SYSTEM).filter((line) => line.count > 0).length);
}

export function spansForSystems(score, systems) {
  const lines = scoreLines(score, BORROW_SYSTEM);
  return [...(systems || [])].flatMap((number) => {
    const line = lines[Math.round(Number(number)) - 1];
    if (!line?.count) return [];
    return [{ from: line.from, to: line.from + line.count - 1 }];
  });
}

/** Une portée sans `spans` est sur tous les systèmes. `to` vide : jusqu'à la fin. */
export function staveOnMeasure(stave, measureIndex) {
  if (!stave?.spans) return true;
  return stave.spans.some((span) => (
    measureIndex >= span.from && (span.to == null || measureIndex <= span.to)
  ));
}

function spanEnd(span) {
  return span.to == null ? Number.POSITIVE_INFINITY : span.to;
}

function mergeSpans(spans) {
  const ordered = spans
    .map((span) => ({ from: span.from, to: span.to == null ? null : span.to }))
    .filter((span) => spanEnd(span) >= span.from)
    .sort((a, b) => a.from - b.from || spanEnd(a) - spanEnd(b));
  const merged = [];
  for (const span of ordered) {
    const last = merged[merged.length - 1];
    if (last && span.from <= spanEnd(last) + 1) {
      last.to = last.to == null || span.to == null ? null : Math.max(last.to, span.to);
    } else merged.push({ ...span });
  }
  return merged;
}

function coversSpans(stave, spans) {
  if (!spans) return !stave.spans;
  if (!stave.spans) return true;
  return spans.every((span) => stave.spans.some((have) => (
    have.from <= span.from && spanEnd(have) >= spanEnd(span)
  )));
}

function instancesOf(score, partId) {
  const groups = [];
  for (const stave of score.staves.filter((item) => item.part === partId)) {
    const last = groups[groups.length - 1];
    if (last && last[0].name === stave.name) last.push(stave);
    else groups.push([stave]);
  }
  return groups;
}

function placeInstrument(score, partId, spans, duplicate) {
  const open = instancesOf(score, partId).find((group) => !coversSpans(group[0], spans));
  if (open) {
    if (!spans) {
      for (const stave of open) delete stave.spans;
    } else if (open[0].spans) {
      const merged = mergeSpans([...open[0].spans, ...spans]);
      for (const stave of open) stave.spans = merged.map((span) => ({ ...span }));
    }
    return open.map((stave) => stave.id);
  }
  if (instancesOf(score, partId).length && !duplicate) return [];
  const ids = addPart(score, partId);
  if (spans) {
    const copy = spans.map((span) => ({ ...span }));
    for (const id of ids) {
      const stave = score.staves.find((item) => item.id === id);
      if (stave) stave.spans = copy.map((span) => ({ ...span }));
    }
  }
  return ids;
}

/** Ajoute un instrument, ou un groupe, sur les systèmes demandés. `systems` vide : tous. */
export function addInstruments(score, choice, systems = null, measureSpan = null) {
  const value = String(choice || "");
  let partIds = [];
  let duplicate = true;
  if (value.startsWith("group:")) {
    const group = STAFF_GROUPS.find((item) => item.id === value.slice("group:".length));
    if (!group || group.choir || group.ensemble) return [];
    partIds = group.parts;
    duplicate = false;
  } else {
    const part = PARTS.find((item) => item.id === value);
    if (!part || part.group === "choir" || part.group === "solo") return [];
    partIds = [part.id];
  }
  const wanted = Array.isArray(systems) && systems.length
    ? [...new Set(systems.map((number) => Math.round(Number(number))).filter((number) => number >= 1))]
    : null;
  const spans = measureSpan
    ? [{ from: measureSpan.from, to: measureSpan.to }]
    : wanted ? spansForSystems(score, wanted) : null;
  return partIds.flatMap((partId) => placeInstrument(score, partId, spans, duplicate));
}

function shiftLineBreaks(score, at, count) {
  if (!score.lineBreaks?.length) return;
  score.lineBreaks = score.lineBreaks.map((index) => (index >= at ? index + count : index));
}

function dropLineBreaks(score, start, count) {
  if (!score.lineBreaks?.length) return;
  const end = start + count;
  score.lineBreaks = score.lineBreaks
    .filter((index) => index < start || index >= end)
    .map((index) => (index >= end ? index - count : index));
  if (!score.lineBreaks.length) delete score.lineBreaks;
}

function shiftSpans(score, at, count) {
  for (const stave of score.staves) {
    if (!stave.spans) continue;
    for (const span of stave.spans) {
      if (span.from >= at) {
        span.from += count;
        if (span.to != null) span.to += count;
      } else if (span.to == null || span.to >= at) {
        if (span.to != null) span.to += count;
      }
    }
  }
}

function dropSpans(score, start, count) {
  const end = start + count;
  const oldLast = score.measures.length + count - 1;
  const newLast = score.measures.length - 1;
  for (const stave of score.staves) {
    if (!stave.spans) continue;
    const kept = [];
    let open = false;
    for (const span of stave.spans) {
      if (span.to == null) open = true;
      const until = span.to == null ? oldLast : span.to;
      for (let index = span.from; index <= until; index += 1) {
        if (index >= start && index < end) continue;
        kept.push(index < start ? index : index - count);
      }
    }
    stave.spans = mergeSpans(kept.map((index) => ({ from: index, to: index })));
    const tail = stave.spans[stave.spans.length - 1];
    if (open && tail && tail.to >= newLast) tail.to = null;
  }
}

function preludeParts(choice) {
  const value = String(choice || "");
  if (value.startsWith("group:")) {
    const group = STAFF_GROUPS.find((item) => item.id === value.slice("group:".length));
    if (!group || group.choir || group.ensemble) return [];
    return group.parts;
  }
  const part = PARTS.find((item) => item.id === value);
  if (!part || part.group === "choir" || part.group === "solo") return [];
  return [part.id];
}

export function clampPreludeLine(value) {
  const count = Math.round(Number(value) || BORROW_SYSTEM);
  return Math.max(1, Math.min(8, count));
}

/** Lignes du chant. Le prélude garde son propre nombre de mesures par ligne. */
export function scoreLines(score, songPerLine) {
  const total = score?.measures?.length || 0;
  const prelude = Math.max(0, Math.min(total, Math.round(Number(score?.preludeMeasures) || 0)));
  const preludeLine = score?.preludePerLine ? clampPreludeLine(score.preludePerLine) : songPerLine;
  const lines = [];
  const breaks = new Set((score?.lineBreaks || [])
    .map((value) => Math.round(Number(value)))
    .filter((value) => Number.isInteger(value) && value >= 0 && value < total));
  let index = 0;
  const push = (limit, per) => {
    const width = Math.max(1, per || 1);
    while (index < limit) {
      let count = 0;
      while (index + count < limit && count < width) {
        count += 1;
        if (breaks.has(index + count - 1)) break;
      }
      lines.push({ from: index, count });
      index += count;
    }
  };
  if (prelude > 0) push(prelude, preludeLine);
  push(total, songPerLine);
  if (!lines.length) lines.push({ from: 0, count: 0 });
  return lines;
}

/** Insère un prélude au début. Le chant déjà écrit commence après. */
export function addPrelude(score, choice, measures = null, withPiano = false, perLine = BORROW_SYSTEM) {
  const parts = preludeParts(choice);
  if (!parts.length && !withPiano) return null;
  const line = clampPreludeLine(perLine);
  const count = Math.max(line, Math.round(Number(measures) || BORROW_SYSTEM));
  const before = Number(score.preludeMeasures) || 0;
  insertMeasures(score, 0, count);
  score.preludeMeasures = before + count;
  score.preludePerLine = line;
  for (const stave of score.staves) {
    if (!stave.spans) stave.spans = [{ from: count, to: null }];
  }
  const span = { from: 0, to: count - 1 };
  const ids = parts.length ? addInstruments(score, choice, null, span) : [];
  const pianoAlready = parts.includes("piano") || choice === "group:accompaniment";
  if (withPiano && !pianoAlready) ids.push(...addInstruments(score, "piano", null, span));
  return { ids, count };
}

function hideMeasures(stave, from, to) {
  if (!stave.spans) {
    const spans = [];
    if (from > 0) spans.push({ from: 0, to: from - 1 });
    spans.push({ from: to + 1, to: null });
    stave.spans = spans;
    return;
  }
  const next = [];
  for (const span of stave.spans) {
    const end = span.to == null ? Number.POSITIVE_INFINITY : span.to;
    if (end < from || span.from > to) {
      next.push({ from: span.from, to: span.to });
      continue;
    }
    if (span.from < from) next.push({ from: span.from, to: from - 1 });
    if (end > to) next.push({ from: to + 1, to: span.to });
  }
  stave.spans = mergeSpans(next);
}

function chosenSystems(score, systems) {
  const total = systemCount(score);
  if (!Array.isArray(systems) || !systems.length) {
    return Array.from({ length: total }, (_, index) => index + 1);
  }
  return [...new Set(systems
    .map((number) => Math.round(Number(number)))
    .filter((number) => number >= 1 && number <= total))].sort((a, b) => a - b);
}

/** Insère des mesures d'instruments. Les portées déjà là se taisent sur ce passage. */
function insertInstrumentMeasures(score, choice, at, measures, withPiano) {
  const parts = preludeParts(choice);
  if (!parts.length && !withPiano) return null;
  const count = Math.max(1, Math.min(8, Math.round(Number(measures) || BORROW_SYSTEM)));
  const known = new Set(score.staves.map((stave) => stave.id));
  const start = insertMeasures(score, at, count);
  for (const stave of score.staves) {
    if (known.has(stave.id)) hideMeasures(stave, start, start + count - 1);
  }
  const span = { from: start, to: start + count - 1 };
  const ids = parts.length ? addInstruments(score, choice, null, span) : [];
  const pianoAlready = parts.includes("piano") || choice === "group:accompaniment";
  if (withPiano && !pianoAlready) ids.push(...addInstruments(score, "piano", null, span));
  return { ids, count, at: start };
}

/** Insère un intermède d'instruments entre deux systèmes. Le chant reprend après. */
export function addInterlude(score, choice, afterSystem = 1, measures = null, withPiano = false) {
  const systems = systemCount(score);
  const after = Math.max(1, Math.min(systems, Math.round(Number(afterSystem) || 1)));
  const span = spansForSystems(score, [after])[0];
  const at = span ? span.to + 1 : score.measures.length;
  const placed = insertInstrumentMeasures(score, choice, at, measures, withPiano);
  if (!placed) return null;
  return { ...placed, after };
}

/**
 * Ajoute un ou plusieurs instruments avant ou après un système, ou un groupe de systèmes.
 * `systems` vide : tous les systèmes. Avant : devant le premier. Après : derrière le dernier.
 */
export function addInstrumentSide(score, choice, systems, side, measures = null, withPiano = false) {
  const chosen = chosenSystems(score, systems);
  if (!chosen.length) return null;
  const before = side === "before";
  const anchor = before ? chosen[0] : chosen[chosen.length - 1];
  const span = spansForSystems(score, [anchor])[0];
  if (!span) return null;
  const at = before ? span.from : span.to + 1;
  const placed = insertInstrumentMeasures(score, choice, at, measures, withPiano);
  if (!placed) return null;
  return { ...placed, side: before ? "before" : "after", system: anchor, systems: chosen };
}

/** Insère le passage à la mesure demandée, sans écraser ce qui suit. */
export function pastePassage(score, measureIndex, passage) {
  if (!passage?.measures?.length) return null;
  const at = insertMeasures(score, measureIndex, passage.measures.length);
  passage.measures.forEach((source, offset) => {
    const measure = score.measures[at + offset];
    measure.startRepeat = Boolean(source.startRepeat);
    measure.endRepeat = Boolean(source.endRepeat);
    measure.endBar = source.endBar || "single";
    measure.volta = source.volta ?? null;
    for (const stave of score.staves) {
      const events = source.events?.[stave.id];
      if (!events?.length) continue;
      measure.events[stave.id] = cloneEvents(events);
    }
  });
  return { at, count: passage.measures.length };
}

export function deleteMeasures(score, from, to) {
  const start = Math.max(0, Math.min(from, to, score.measures.length - 1));
  const end = Math.max(0, Math.min(Math.max(from, to), score.measures.length - 1));
  const count = end - start + 1;
  if (count >= score.measures.length) {
    score.measures.splice(0, score.measures.length, blankMeasure(score));
    score.writings = [];
    delete score.preludeMeasures;
    delete score.preludePerLine;
    delete score.lineBreaks;
    return 0;
  }
  score.measures.splice(start, count);
  dropWritings(score, start, count);
  dropSpans(score, start, count);
  dropLineBreaks(score, start, count);
  shrinkPrelude(score, start, count);
  return start;
}

/** Retire les mesures des systèmes demandés. Le chant garde au moins une mesure. */
export function removeSystems(score, systems) {
  const last = (score?.measures?.length || 0) - 1;
  if (last < 0) return 0;
  const ranges = spansForSystems(score, systems || [])
    .map((span) => ({ from: span.from, to: Math.min(span.to, last) }))
    .filter((span) => span.from <= last && span.to >= span.from)
    .sort((a, b) => b.from - a.from);
  const doomed = new Set();
  for (const range of ranges) {
    for (let index = range.from; index <= range.to; index += 1) doomed.add(index);
  }
  if (!doomed.size || doomed.size >= score.measures.length) return 0;
  let removed = 0;
  for (const range of ranges) {
    const before = score.measures.length;
    deleteMeasures(score, range.from, Math.min(range.to, score.measures.length - 1));
    removed += before - score.measures.length;
  }
  return removed;
}

export function deleteMeasure(score, measureIndex) {
  if (score.measures.length < 2) return;
  const index = Math.max(0, Math.min(measureIndex, score.measures.length - 1));
  score.measures.splice(index, 1);
  dropWritings(score, index, 1);
  dropSpans(score, index, 1);
  dropLineBreaks(score, index, 1);
  shrinkPrelude(score, index, 1);
}

function shrinkPrelude(score, start, count) {
  if (!score.preludeMeasures || start >= score.preludeMeasures) return;
  const cut = Math.min(start + count, score.preludeMeasures) - start;
  score.preludeMeasures = Math.max(0, score.preludeMeasures - cut);
  if (!score.preludeMeasures) delete score.preludePerLine;
}

function clampWriting(score, item) {
  const last = Math.max(0, (score.measures || []).length - 1);
  item.measure = Math.max(0, Math.min(last, Math.round(Number(item.measure) || 0)));
  item.nx = Math.max(0, Math.min(1, Number(item.nx) || 0));
  item.ny = Math.max(-120, Math.min(520, Number(item.ny) || 0));
  item.text = String(item.text ?? "Texte").slice(0, 240);
  return item;
}

/** Un texte libre, distinct des paroles, ancré à une mesure. */
export function addWriting(score, place = {}) {
  if (!Array.isArray(score.writings)) score.writings = [];
  const item = clampWriting(score, {
    id: uid("w"),
    text: place.text || "Texte",
    measure: place.measure,
    nx: place.nx,
    ny: place.ny,
  });
  score.writings.push(item);
  return item;
}

export function moveWriting(score, id, place = {}) {
  const item = (score.writings || []).find((writing) => writing.id === id);
  if (!item) return null;
  if (place.measure != null) item.measure = place.measure;
  if (place.nx != null) item.nx = place.nx;
  if (place.ny != null) item.ny = place.ny;
  return clampWriting(score, item);
}

export function writeWriting(score, id, text) {
  const item = (score.writings || []).find((writing) => writing.id === id);
  if (!item) return null;
  item.text = text;
  return clampWriting(score, item);
}

export function deleteWriting(score, id) {
  const before = (score.writings || []).length;
  score.writings = (score.writings || []).filter((writing) => writing.id !== id);
  return score.writings.length !== before;
}

const CARTOUCHE_FONTS = ["Literata", "Georgia", "Garamond", "Palatino", "Outfit", "Caveat", "Courier"];
const CARTOUCHE_ALIGNS = ["left", "center", "right"];

function hexColor(value, fallback) {
  const text = String(value || "").trim();
  return /^#[0-9a-fA-F]{6}$/.test(text) ? text.toLowerCase() : fallback;
}

const CARTOUCHE_RUN_KEYS = ["font", "size", "bold", "italic", "underline", "color", "highlight"];

/** Cartouche ovale du bas de partition, avec son texte et son style. */
export function defaultCartouche() {
  return {
    text: "",
    font: "Literata",
    size: 18,
    bold: false,
    italic: true,
    underline: false,
    align: "center",
    color: "#221c16",
    background: "#fffaf2",
    border: "#8c2f2a",
    runs: [],
  };
}

function cartoucheBaseStyle(item) {
  return {
    font: item.font,
    size: item.size,
    bold: item.bold,
    italic: item.italic,
    underline: item.underline,
    color: item.color,
    highlight: "",
  };
}

function cleanRunStyle(raw, fallback) {
  const item = raw && typeof raw === "object" ? raw : {};
  return {
    font: CARTOUCHE_FONTS.includes(item.font) ? item.font : fallback.font,
    size: Math.max(12, Math.min(36, Math.round(Number(item.size) || fallback.size))),
    bold: item.bold == null ? fallback.bold : Boolean(item.bold),
    italic: item.italic == null ? fallback.italic : Boolean(item.italic),
    underline: item.underline == null ? fallback.underline : Boolean(item.underline),
    color: hexColor(item.color, fallback.color),
    highlight: item.highlight ? hexColor(item.highlight, "") : "",
  };
}

function sameRunStyle(left, right) {
  return CARTOUCHE_RUN_KEYS.every((key) => left[key] === right[key]);
}

function stylesOfRuns(runs, text, fallback) {
  const styles = [];
  for (const run of Array.isArray(runs) ? runs : []) {
    const style = cleanRunStyle(run, fallback);
    const piece = String(run?.text ?? "");
    for (let index = 0; index < piece.length && styles.length < text.length; index += 1) styles.push(style);
  }
  while (styles.length < text.length) styles.push({ ...fallback });
  return styles;
}

function runsFromStyles(text, styles, fallback) {
  const runs = [];
  for (let index = 0; index < text.length; index += 1) {
    const style = styles[index] || fallback;
    const last = runs[runs.length - 1];
    if (last && sameRunStyle(last, style)) last.text += text[index];
    else runs.push({ text: text[index], ...style });
  }
  return runs;
}

function remapCartoucheRuns(oldText, newText, runs, fallback) {
  const oldStyles = stylesOfRuns(runs, oldText, fallback);
  let prefix = 0;
  while (prefix < oldText.length && prefix < newText.length && oldText[prefix] === newText[prefix]) prefix += 1;
  let suffix = 0;
  while (
    suffix < oldText.length - prefix
    && suffix < newText.length - prefix
    && oldText[oldText.length - 1 - suffix] === newText[newText.length - 1 - suffix]
  ) suffix += 1;
  const insertStyle = oldStyles[prefix - 1] || oldStyles[prefix] || fallback;
  const nextStyles = [];
  for (let index = 0; index < prefix; index += 1) nextStyles.push(oldStyles[index]);
  const inserted = newText.length - prefix - suffix;
  for (let index = 0; index < inserted; index += 1) nextStyles.push({ ...insertStyle });
  for (let index = 0; index < suffix; index += 1) nextStyles.push(oldStyles[oldText.length - suffix + index]);
  return runsFromStyles(newText, nextStyles, fallback);
}

export function cartoucheOf(score) {
  const base = defaultCartouche();
  const raw = score?.cartouche && typeof score.cartouche === "object" ? score.cartouche : {};
  const item = {
    text: String(raw.text ?? "").slice(0, 1200),
    font: CARTOUCHE_FONTS.includes(raw.font) ? raw.font : base.font,
    size: Math.max(12, Math.min(36, Math.round(Number(raw.size) || base.size))),
    bold: Boolean(raw.bold),
    italic: raw.italic == null ? base.italic : Boolean(raw.italic),
    underline: Boolean(raw.underline),
    align: CARTOUCHE_ALIGNS.includes(raw.align) ? raw.align : base.align,
    color: hexColor(raw.color, base.color),
    background: hexColor(raw.background, base.background),
    border: hexColor(raw.border, base.border),
    runs: [],
  };
  const fallback = cartoucheBaseStyle(item);
  item.runs = runsFromStyles(item.text, stylesOfRuns(raw.runs, item.text, fallback), fallback);
  return item;
}

export function cartoucheStyleAt(score, index) {
  const item = cartoucheOf(score);
  const fallback = cartoucheBaseStyle(item);
  if (!item.text) return fallback;
  const at = Math.max(0, Math.min(item.text.length - 1, Math.round(Number(index) || 0)));
  return stylesOfRuns(item.runs, item.text, fallback)[at] || fallback;
}

export function ensureCartouche(score) {
  score.cartouche = cartoucheOf(score);
  return score.cartouche;
}

export function writeCartouche(score, text) {
  const item = ensureCartouche(score);
  const next = String(text ?? "").slice(0, 1200);
  const fallback = cartoucheBaseStyle(item);
  item.runs = remapCartoucheRuns(item.text, next, item.runs, fallback);
  item.text = next;
  return item;
}

export function styleCartouche(score, patch = {}) {
  const current = cartoucheOf(score);
  const next = cartoucheOf({ cartouche: { ...current, ...patch, runs: current.runs } });
  const textPatch = {};
  for (const key of CARTOUCHE_RUN_KEYS) {
    if (key === "highlight") continue;
    if (key in patch) textPatch[key] = next[key];
  }
  if (Object.keys(textPatch).length) {
    const fallback = cartoucheBaseStyle(next);
    const styles = stylesOfRuns(current.runs, current.text, cartoucheBaseStyle(current)).map((style) => cleanRunStyle({ ...style, ...textPatch }, fallback));
    next.runs = runsFromStyles(next.text, styles, fallback);
  } else {
    next.runs = current.runs;
  }
  score.cartouche = next;
  return score.cartouche;
}

export function styleCartoucheSelection(score, start, end, patch = {}) {
  const from = Math.max(0, Math.round(Number(start) || 0));
  const to = Math.max(from, Math.round(Number(end) || 0));
  if (to <= from) return styleCartouche(score, patch);
  const item = ensureCartouche(score);
  const fallback = cartoucheBaseStyle(item);
  const styles = stylesOfRuns(item.runs, item.text, fallback);
  const textPatch = {};
  for (const key of CARTOUCHE_RUN_KEYS) {
    if (key in patch) textPatch[key] = patch[key];
  }
  if ("background" in patch && !("highlight" in patch)) textPatch.highlight = patch.background;
  for (let index = from; index < Math.min(to, styles.length); index += 1) {
    styles[index] = cleanRunStyle({ ...styles[index], ...textPatch }, fallback);
  }
  item.runs = runsFromStyles(item.text, styles, fallback);
  if ("align" in patch) item.align = CARTOUCHE_ALIGNS.includes(patch.align) ? patch.align : item.align;
  if ("border" in patch) item.border = hexColor(patch.border, item.border);
  score.cartouche = cartoucheOf({ cartouche: item });
  return score.cartouche;
}

const CREDIT_KINDS = ["title", "composer", "arranger"];

/** Style du titre, du compositeur et de l'arrangement. */
export function defaultCreditStyle(kind = "composer") {
  if (kind === "title") {
    return {
      font: "Georgia",
      size: 22,
      bold: false,
      italic: false,
      underline: false,
      color: "#221c16",
      background: "",
    };
  }
  return {
    font: "Georgia",
    size: 13,
    bold: false,
    italic: false,
    underline: false,
    color: "#221c16",
    background: "",
  };
}

function creditLookOf(raw, kind) {
  const base = defaultCreditStyle(kind);
  const item = raw && typeof raw === "object" ? raw : {};
  const min = kind === "title" ? 14 : 10;
  const max = kind === "title" ? 40 : 22;
  return {
    font: CARTOUCHE_FONTS.includes(item.font) ? item.font : base.font,
    size: Math.max(min, Math.min(max, Math.round(Number(item.size) || base.size))),
    bold: Boolean(item.bold),
    italic: Boolean(item.italic),
    underline: Boolean(item.underline),
    color: hexColor(item.color, base.color),
    background: item.background ? hexColor(item.background, "") : "",
  };
}

export function creditStyleOf(score, kind) {
  const key = CREDIT_KINDS.includes(kind) ? kind : "composer";
  return creditLookOf(score?.creditStyle?.[key], key);
}

export function styleCredit(score, kind, patch = {}) {
  const key = CREDIT_KINDS.includes(kind) ? kind : "composer";
  if (!score.creditStyle || typeof score.creditStyle !== "object") score.creditStyle = {};
  score.creditStyle[key] = creditLookOf({ ...creditStyleOf(score, key), ...patch }, key);
  return score.creditStyle[key];
}

function shiftWritings(score, at, count) {
  for (const writing of score.writings || []) {
    if (writing.measure >= at) writing.measure += count;
  }
}

function dropWritings(score, start, count) {
  score.writings = (score.writings || []).flatMap((writing) => {
    if (writing.measure >= start && writing.measure < start + count) return [];
    if (writing.measure >= start + count) writing.measure -= count;
    return [writing];
  });
}

export function setMeter(score, timeSignature) {
  measureUnits(timeSignature);
  score.timeSignature = timeSignature;
  reflowAll(score);
}

export function measuresOf(score) {
  return expandRepeats(score.measures);
}

function expandRepeats(measures) {
  const visits = [];
  const repeatsTaken = new Set();
  const seen = new Map();
  let index = 0;
  let guard = 0;
  while (index < measures.length && guard < 800) {
    guard += 1;
    const pass = (seen.get(index) || 0) + 1;
    seen.set(index, pass);
    const measure = measures[index];
    const skipped = (measure.volta === 1 && pass > 1) || (measure.volta === 2 && pass === 1);
    if (!skipped) visits.push({ measureIndex: index, pass });
    if (measure.endRepeat && !repeatsTaken.has(index)) {
      repeatsTaken.add(index);
      let target = 0;
      for (let cursor = index; cursor >= 0; cursor -= 1) {
        if (measures[cursor].startRepeat) {
          target = cursor;
          break;
        }
      }
      index = target;
      continue;
    }
    index += 1;
  }
  return visits;
}

export function buildTimeline(score) {
  const items = [];
  const measureMarks = [];
  let cursor = 0;
  const capacity = measureUnits(score.timeSignature);
  for (const visit of expandRepeats(score.measures)) {
    const measure = score.measures[visit.measureIndex];
    const start = cursor;
    for (const stave of score.staves) {
      if (!staveOnMeasure(stave, visit.measureIndex)) continue;
      const events = measure.events[stave.id] || [];
      const complete = completeTupletGroups(events);
      let upper = start;
      let lower = start;
      let dynamic = items.length ? null : "mf";
      for (const event of events) {
        const duration = eventUnits(event, Boolean(event.tupletGroup && complete.has(event.tupletGroup)));
        const second = event.voice === 2;
        items.push({
          event,
          staveId: stave.id,
          clef: stave.clef,
          instrument: stave.instrument || score.instrument,
          measureIndex: visit.measureIndex,
          pass: visit.pass,
          start: second ? lower : upper,
          duration,
        });
        if (second) lower += duration;
        else upper += duration;
        if (event.dynamic) dynamic = event.dynamic;
      }
      void dynamic;
    }
    measureMarks.push({ measureIndex: visit.measureIndex, pass: visit.pass, start });
    cursor = start + capacity;
  }
  applyDynamics(items);
  return { items, measures: measureMarks, total: cursor, beat: beatUnits(score.timeSignature) };
}

function applyDynamics(items) {
  const carried = new Map();
  const boost = new Map();
  const direction = new Map();
  for (const item of items) {
    const key = item.staveId;
    if (!carried.has(key)) carried.set(key, "mf");
    if (item.event.dynamic) {
      carried.set(key, item.event.dynamic);
      boost.set(key, 0);
      direction.set(key, 0);
    }
    if (item.event.hairpin === "cresc") direction.set(key, 1);
    if (item.event.hairpin === "dim") direction.set(key, -1);
    const dir = direction.get(key) || 0;
    if (dir) {
      const next = Math.max(-0.28, Math.min(0.28, (boost.get(key) || 0) + dir * 0.07));
      boost.set(key, next);
    }
    item.dynamic = carried.get(key);
    item.boost = boost.get(key) || 0;
  }
}

export function createExample() {
  const score = createScore();
  score.title = "Au clair de la lune";
  score.composer = "Traditionnel";
  score.tempo = 92;
  score.keySignature = "C";
  score.timeSignature = "4/4";
  score.instrument = "piano";
  const staveId = score.staves[0].id;
  const notes = [
    ["c", 4, "q", "Au", true], ["c", 4, "q", "clair", true], ["c", 4, "q", "de", true], ["d", 4, "q", "la", false],
    ["e", 4, "h", "lu-", false], ["d", 4, "h", "ne", false],
    ["c", 4, "q", "mon", false], ["e", 4, "q", "a-", false], ["d", 4, "q", "mi", false], ["c", 4, "q", "Pier-", false],
    ["d", 4, "h", "rot", false], ["r", 4, "h", "", false],
    ["c", 4, "q", "Prê-", true], ["c", 4, "q", "te-", true], ["c", 4, "q", "moi", true], ["d", 4, "q", "ta", false],
    ["e", 4, "h", "plu-", false], ["d", 4, "h", "me", false],
    ["c", 4, "q", "pour", false], ["e", 4, "q", "é-", false], ["d", 4, "q", "crire", false], ["d", 4, "q", "un", false],
    ["c", 4, "w", "mot", false],
  ];
  let after = null;
  notes.forEach((spec, index) => {
    const [step, octave, duration, lyric, slur] = spec;
    const event = makeEvent({
      rest: step === "r",
      pitches: step === "r" ? [] : [{ step, octave, accidental: null }],
      duration,
      lyric,
      slur,
      dynamic: index === 0 ? "mf" : null,
    });
    after = insertAfter(score, staveId, after, event);
  });
  let last = null;
  for (let index = score.measures.length - 1; index >= 0; index -= 1) {
    const measure = score.measures[index];
    if ((measure.events[staveId] || []).length > 0) {
      last = measure;
      break;
    }
  }
  if (last) last.endBar = "final";
  while (score.measures.length > 1) {
    const tail = score.measures[score.measures.length - 1];
    const empty = score.staves.every((stave) => (tail.events[stave.id] || []).length === 0);
    if (!empty) break;
    score.measures.pop();
  }
  return score;
}

export function cloneScore(score) {
  if (typeof structuredClone === "function") return structuredClone(score);
  return JSON.parse(JSON.stringify(score));
}

const ABC_STEP = { c: "C", d: "D", e: "E", f: "F", g: "G", a: "A", b: "B" };
const ABC_MULTIPLIER = { w: 4, h: 2, q: 1, 8: 0.5, 16: 0.25, 32: 0.125, 64: 0.0625, 128: 0.03125 };

function abcPitch(pitch) {
  const letter = ABC_STEP[pitch.step];
  let token;
  if (pitch.octave <= 4) token = letter + ",".repeat(4 - pitch.octave);
  else token = letter.toLowerCase() + "'".repeat(pitch.octave - 5);
  const acc = { "#": "^", "##": "^^", b: "_", bb: "__", n: "=" }[pitch.accidental] || "";
  return acc + token;
}

function abcLength(event, tuplet) {
  let multiplier = ABC_MULTIPLIER[event.duration] || 1;
  if (event.dots === 1) multiplier *= 1.5;
  else if (event.dots >= 2) multiplier *= 1.75;
  if (tuplet) multiplier *= 2 / 3;
  const known = [
    [1, ""], [2, "2"], [3, "3"], [4, "4"], [1.5, "3/2"], [0.5, "/2"],
    [0.25, "/4"], [0.75, "3/4"], [0.125, "/8"],
  ];
  const match = known.find(([value]) => Math.abs(value - multiplier) < 0.02);
  return match ? match[1] : String(Math.round(multiplier * 1000) / 1000);
}

export function exportJson(score) {
  const copy = cloneScore(score);
  const { title, composer, arranger, ...rest } = copy;
  return JSON.stringify({
    title: title || "Sans titre",
    composer: composer || "",
    arranger: arranger || "",
    ...rest,
  }, null, 2);
}

export function exportAbc(score) {
  const lines = [
    "X:1",
    `T:${score.title || "Sans titre"}`,
    `C:${score.composer || ""}`,
    `Z:${score.arranger || ""}`,
    `M:${score.timeSignature}`,
    "L:1/4",
    `Q:1/4=${score.tempo}`,
    `K:${score.keySignature}`,
  ];
  const stave = score.staves[0];
  const body = [];
  for (const measure of score.measures) {
    const events = measure.events[stave.id] || [];
    const complete = completeTupletGroups(events);
    const tokens = [];
    let tupletOpen = false;
    for (const event of events) {
      const inTuplet = Boolean(event.tupletGroup && complete.has(event.tupletGroup));
      if (inTuplet && !tupletOpen) {
        tokens.push("(3");
        tupletOpen = true;
      }
      if (!inTuplet) tupletOpen = false;
      const core = event.rest
        ? "z"
        : event.pitches.length > 1
          ? `[${event.pitches.map(abcPitch).join("")}]`
          : abcPitch(event.pitches[0]);
      tokens.push(core + abcLength(event, inTuplet));
    }
    let bar = tokens.join("") || "z1";
    if (measure.endRepeat) bar += " :|";
    else if (measure.endBar === "final") bar += " |]";
    else if (measure.endBar === "double") bar += " ||";
    else bar += " |";
    if (measure.startRepeat) bar = `|:${bar}`;
    body.push(bar);
  }
  lines.push(body.join(" "));
  return lines.join("\n");
}

export function exportMusicXml(score) {
  const divisions = 24;
  const stepName = { c: "C", d: "D", e: "E", f: "F", g: "G", a: "A", b: "B" };
  const alter = { "#": 1, "##": 2, b: -1, bb: -2, n: 0 };
  const typeName = { w: "whole", h: "half", q: "quarter", 8: "eighth", 16: "16th", 32: "32nd", 64: "64th", 128: "128th" };
  const [beats, beatType] = score.timeSignature.split("/");
  const accidentalValues = Object.values(signatureMap(score.keySignature));
  const fifths = accidentalValues.length === 0 ? 0 : accidentalValues[0] === "#" ? accidentalValues.length : -accidentalValues.length;
  const major = !score.keySignature.endsWith("m");
  const measures = score.measures.map((measure, index) => {
    const notes = score.staves.flatMap((stave, staveIndex) => {
      const events = measure.events[stave.id] || [];
      const complete = completeTupletGroups(events);
      return events.map((event, eventIndex) => {
        const tuplet = Boolean(event.tupletGroup && complete.has(event.tupletGroup));
        const duration = Math.round((eventUnits(event, tuplet) / 96) * divisions);
        const dot = event.dots ? "<dot/>".repeat(Math.min(event.dots, 2)) : "";
        const lyric = [event.lyric, ...(event.verses || [])]
          .map((text, lyricIndex) => (text ? `<lyric number="${lyricIndex + 1}"><text>${escapeXml(text)}</text></lyric>` : ""))
          .join("");
        const staff = score.staves.length > 1 ? `<staff>${staveIndex + 1}</staff>` : "";
        const backup = staveIndex > 0 && eventIndex === 0
          ? `<backup><duration>${divisions * Number(beats) * (4 / Number(beatType))}</duration></backup>`
          : "";
        const heads = event.rest
          ? ["<rest/>"]
          : event.pitches.map((pitch, pitchIndex) => {
            const acc = pitch.accidental ? `<alter>${alter[pitch.accidental]}</alter>` : "";
            const chord = pitchIndex > 0 ? "<chord/>" : "";
            return `${chord}<pitch><step>${stepName[pitch.step]}</step>${acc}<octave>${pitch.octave}</octave></pitch>`;
          });
        const hidden = event.rest && event.hidden ? ' print-object="no"' : "";
        const voice = event.voice === 2 ? "<voice>2</voice>" : "";
        const tie = event.tie && !event.rest ? '<tie type="start"/>' : "";
        return backup + heads.map((head) => (
          `<note${hidden}>${head}<duration>${duration}</duration>${voice}${dot}<type>${typeName[event.duration] || "quarter"}</type>${tie}${lyric}${staff}</note>`
        )).join("");
      }).join("");
    }).join("");
    const attributes = index === 0
      ? `<attributes><divisions>${divisions}</divisions><key><fifths>${fifths}</fifths><mode>${major ? "major" : "minor"}</mode></key><time><beats>${beats}</beats><beat-type>${beatType}</beat-type></time>${score.staves.map((stave, staveIndex) => `<clef${score.staves.length > 1 ? ` number="${staveIndex + 1}"` : ""}><sign>${{ treble: "G", bass: "F", alto: "C", tenor: "C", percussion: "percussion" }[stave.clef]}</sign><line>${{ treble: 2, bass: 4, alto: 3, tenor: 4, percussion: 2 }[stave.clef]}</line></clef>`).join("")}${score.staves.length > 1 ? `<staves>${score.staves.length}</staves>` : ""}</attributes>`
      : "";
    const startBar = measure.startRepeat
      ? `<barline location="left"><bar-style>heavy-light</bar-style><repeat direction="forward"/></barline>`
      : "";
    const barline = measure.endBar === "final" || measure.endRepeat
      ? `<barline location="right">${measure.endRepeat ? "<bar-style>light-heavy</bar-style><repeat direction=\"backward\"/>" : "<bar-style>light-heavy</bar-style>"}</barline>`
      : "";
    return `<measure number="${index + 1}">${attributes}${startBar}<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${score.tempo}</per-minute></metronome></direction-type><sound tempo="${score.tempo}"/></direction>${notes}${barline}</measure>`;
  }).join("");
  const title = score.title || "Sans titre";
  const credits = [
    credit("title", title, "841.89", "1154.55", "center", "22"),
    score.composer ? credit("composer", score.composer, "1613.78", "1154.55", "right", "13") : "",
    score.arranger ? credit("arranger", score.arranger, "1613.78", "1128.55", "right", "12") : "",
  ].join("");
  return `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="3.1">
  <work><work-title>${escapeXml(title)}</work-title></work>
  <identification><creator type="composer">${escapeXml(score.composer || "")}</creator><creator type="arranger">${escapeXml(score.arranger || "")}</creator></identification>
  <defaults><scaling><millimeters>7.0556</millimeters><tenths>40</tenths></scaling><page-layout><page-height>1190.55</page-height><page-width>1683.78</page-width><page-margins type="both"><left-margin>70</left-margin><right-margin>70</right-margin><top-margin>80</top-margin><bottom-margin>70</bottom-margin></page-margins></page-layout></defaults>
  ${credits}
  <part-list><score-part id="P1"><part-name>${escapeXml(score.staves.length === 1 ? (score.staves[0].name || "Mélodie") : "Lutrin")}</part-name></score-part></part-list>
  <part id="P1">${measures}</part>
</score-partwise>`;
}

function credit(type, value, x, y, justify, size) {
  return `<credit page="1"><credit-type>${type}</credit-type><credit-words default-x="${x}" default-y="${y}" justify="${justify}" valign="top" font-size="${size}">${escapeXml(value)}</credit-words></credit>`;
}

function escapeXml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

export function isScore(value) {
  return Boolean(
    value
    && typeof value === "object"
    && Array.isArray(value.staves)
    && value.staves.length > 0
    && Array.isArray(value.measures)
  );
}

/** Garde la copie la plus récente de chaque partition, au plus trente. */
export function mergeScores(local, incoming) {
  const map = new Map();
  for (const score of [...(local || []), ...(incoming || [])]) {
    if (!isScore(score) || !score.id) continue;
    const have = map.get(score.id);
    if (!have || Number(score.updated || 0) >= Number(have.updated || 0)) map.set(score.id, score);
  }
  return [...map.values()].sort((a, b) => Number(b.updated || 0) - Number(a.updated || 0)).slice(0, 30);
}
