import { addPart, makeEvent, sortPitches } from "./score.js";
import { STEPS, midiOf, signatureMap } from "./theory.js";

/** Tessitures habituelles, en MIDI. */
const RANGE = {
  alto: [53, 74],
  tenor: [48, 67],
  bass: [40, 60],
};

const LETTER = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** Accords en intervalles depuis la tonique. */
const MAJOR = [
  { name: "I", root: 0, third: 4, fifth: 7, tones: [0, 4, 7], role: "T" },
  { name: "ii", root: 2, third: 5, fifth: 9, tones: [2, 5, 9], role: "SD" },
  { name: "IV", root: 5, third: 9, fifth: 0, tones: [5, 9, 0], role: "SD" },
  { name: "V", root: 7, third: 11, fifth: 2, tones: [7, 11, 2], role: "D" },
  { name: "vi", root: 9, third: 0, fifth: 4, tones: [9, 0, 4], role: "T" },
];

const MINOR = [
  { name: "i", root: 0, third: 3, fifth: 7, tones: [0, 3, 7], role: "T" },
  { name: "iv", root: 5, third: 8, fifth: 0, tones: [5, 8, 0], role: "SD" },
  { name: "V", root: 7, third: 11, fifth: 2, tones: [7, 11, 2], role: "D" },
  { name: "VI", root: 8, third: 0, fifth: 3, tones: [8, 0, 3], role: "T" },
  { name: "ii", root: 2, third: 5, fifth: 8, tones: [2, 5, 8], role: "SD" },
];

const PAIRS = [
  ["s", "a"], ["s", "t"], ["s", "b"],
  ["a", "t"], ["a", "b"], ["t", "b"],
];

const DOUBLINGS = [
  ["violin", "s", 0],
  ["viola", "a", 0],
  ["cello", "t", 0],
  ["contrabass", "b", -12],
];

function mod(value) {
  return ((value % 12) + 12) % 12;
}

function tonicOf(key) {
  const minor = String(key || "C").endsWith("m");
  const name = minor ? key.slice(0, -1) : String(key || "C");
  const letter = LETTER[name[0]] ?? 0;
  const shift = name.includes("#") ? 1 : name.includes("b") ? -1 : 0;
  return { pc: mod(letter + shift), minor };
}

function chooseChord(rel, minor, previous, isLast) {
  const catalog = minor ? MINOR : MAJOR;
  const fits = catalog.filter((chord) => chord.tones.includes(rel));
  const pool = fits.length ? fits : catalog;
  if (isLast) {
    const tonic = pool.find((chord) => (chord.name === "I" || chord.name === "i") && chord.tones.includes(rel));
    if (tonic) return tonic;
  }
  if (!previous && [0, 3, 4, 7].includes(rel)) {
    const tonic = pool.find((chord) => chord.role === "T");
    if (tonic) return tonic;
  }
  const order = !previous
    ? ["T", "D", "SD"]
    : previous.role === "D"
      ? ["T", "SD", "D"]
      : previous.role === "SD"
        ? ["D", "T", "SD"]
        : ["D", "T", "SD"];
  for (const role of order) {
    const found = pool.find((chord) => chord.role === role);
    if (found) return found;
  }
  return pool[0];
}

function placeChord(chord, tonic) {
  const shift = (interval) => mod(tonic + interval);
  return {
    name: chord.name,
    role: chord.role,
    root: shift(chord.root),
    third: shift(chord.third),
    fifth: shift(chord.fifth),
    tones: chord.tones.map(shift),
    leading: mod(tonic + 11),
  };
}

function pcsInRange(pc, [low, high]) {
  const notes = [];
  for (let midi = low; midi <= high; midi += 1) {
    if (mod(midi) === pc) notes.push(midi);
  }
  return notes;
}

function perfectParallel(before, after, left, right) {
  const leftDir = Math.sign(after[left] - before[left]);
  const rightDir = Math.sign(after[right] - before[right]);
  if (!leftDir || leftDir !== rightDir) return false;
  const interval = Math.abs(after[left] - after[right]) % 12;
  return interval === 0 || interval === 7;
}

function scoreVoices(chord, now, prev, strict) {
  const heard = [now.s, now.a, now.t, now.b].map(mod);
  let score = 0;
  for (const tone of chord.tones) if (!heard.includes(tone)) score += 50;
  const counts = {};
  for (const pc of heard) counts[pc] = (counts[pc] || 0) + 1;
  if (!counts[chord.root]) score += 30;
  if ((counts[chord.third] || 0) > 1) score += 8;
  if ((counts[chord.leading] || 0) > 1) score += strict ? 180 : 28;
  if (strict && now.s - now.a > 12) score += 22;
  if (strict && now.a - now.t > 12) score += 22;
  if (prev) {
    for (const [left, right] of PAIRS) {
      if (perfectParallel(prev, now, left, right)) score += 120;
    }
    const sopranoDir = Math.sign(now.s - prev.s);
    const bassDir = Math.sign(now.b - prev.b);
    const outer = Math.abs(now.s - now.b) % 12;
    if (sopranoDir && sopranoDir === bassDir && (outer === 0 || outer === 7)) score += 36;
    score += Math.abs(now.a - prev.a) * 0.6;
    score += Math.abs(now.t - prev.t) * 0.5;
    score += Math.abs(now.b - prev.b) * 0.35;
    if (Math.abs(now.a - prev.a) > 7) score += 6;
    if (Math.abs(now.t - prev.t) > 7) score += 4;
    if (Math.abs(now.b - prev.b) > 12) score += 8;
  } else {
    score += Math.abs(now.b - 48) * 0.2;
  }
  if (now.t - now.b > 19) score += 10;
  if (now.t - now.b < 3) score += 4;
  return score;
}

function searchVoices(chord, soprano, prev, stage, strict) {
  const altoRange = [RANGE.alto[0] - stage.extra, RANGE.alto[1] + stage.extra];
  const tenorRange = [RANGE.tenor[0] - stage.extra, RANGE.tenor[1] + stage.extra];
  const bassRange = [RANGE.bass[0] - stage.extra, RANGE.bass[1] + stage.extra];
  const basses = [
    ...pcsInRange(chord.root, bassRange).map((midi) => ({ midi, penalty: 0 })),
    ...pcsInRange(chord.fifth, bassRange).map((midi) => ({ midi, penalty: 14 })),
    ...pcsInRange(chord.third, bassRange).map((midi) => ({ midi, penalty: 24 })),
  ];
  const altos = chord.tones.flatMap((pc) => pcsInRange(pc, altoRange));
  const tenors = chord.tones.flatMap((pc) => pcsInRange(pc, tenorRange));
  let best = null;
  for (const bass of basses) {
    if (bass.midi >= soprano) continue;
    for (const alto of altos) {
      if (stage.unison ? alto > soprano : alto >= soprano) continue;
      if (soprano - alto > stage.spacing) continue;
      for (const tenor of tenors) {
        if (stage.unison ? tenor > alto : tenor >= alto) continue;
        if (tenor <= bass.midi) continue;
        if (alto - tenor > stage.spacing) continue;
        const now = { s: soprano, a: alto, t: tenor, b: bass.midi };
        const score = scoreVoices(chord, now, prev, strict) + bass.penalty;
        if (!best || score < best.score) best = { ...now, score };
      }
    }
  }
  return best;
}

function voiceChord(chord, soprano, prev, strict = false) {
  const stages = [
    { spacing: 12, unison: false, extra: 0 },
    { spacing: 16, unison: false, extra: 0 },
    { spacing: strict ? 16 : 24, unison: !strict, extra: strict ? 0 : 7 },
  ];
  let best = null;
  for (const stage of stages) {
    const found = searchVoices(chord, soprano, prev, stage, strict);
    if (found && (!best || found.score < best.score)) best = found;
    if (found && found.score < (strict ? 16 : 100)) return found;
  }
  if (best) return best;
  return { s: soprano, a: soprano - 3, t: soprano - 7, b: soprano - 12, score: 999 };
}

function spellCost(pitch, map) {
  if (!pitch.accidental) return 0;
  if (pitch.accidental === "n") return 1;
  if (pitch.accidental === map[pitch.step]) return 0;
  return 2;
}

/** Écrit la hauteur avec l'armure, sans altération inutile. */
export function spell(midi, key) {
  const map = signatureMap(key || "C");
  let best = null;
  let bestCost = Infinity;
  for (let octave = 0; octave <= 8; octave += 1) {
    for (const step of STEPS) {
      for (const accidental of [null, "n", "#", "b"]) {
        const pitch = { step, octave, accidental };
        if (midiOf(pitch, key || "C") !== midi) continue;
        const cost = spellCost(pitch, map);
        if (cost < bestCost) {
          best = pitch;
          bestCost = cost;
        }
      }
    }
  }
  if (!best) throw new Error(`Hauteur illisible : ${midi}`);
  return { step: best.step, octave: best.octave, accidental: best.accidental };
}

function topMidi(event, key) {
  if (!event || event.rest || !event.pitches?.length) return null;
  return Math.max(...event.pitches.map((pitch) => midiOf(pitch, key)));
}

function hasNotes(score, stave) {
  if (!stave) return false;
  const key = score.keySignature || "C";
  return score.measures.some((measure) => (
    (measure.events[stave.id] || []).some((event) => topMidi(event, key) != null)
  ));
}

function melodyStave(score) {
  for (const part of ["solo", "soprano", "melody"]) {
    const stave = score.staves.find((item) => item.part === part);
    if (hasNotes(score, stave)) return stave;
  }
  return score.staves.find((stave) => hasNotes(score, stave)) || null;
}

function melodySlices(score, staveId) {
  const key = score.keySignature || "C";
  return score.measures.map((measure, measureIndex) => {
    const events = measure.events[staveId] || [];
    return {
      measureIndex,
      events,
      notes: events.map((event) => topMidi(event, key)),
    };
  });
}

function realize(score, source, strict = false) {
  const key = score.keySignature || "C";
  const { pc: tonic, minor } = tonicOf(key);
  const slices = melodySlices(score, source.id);
  const sounding = [];
  slices.forEach((slice, sliceIndex) => {
    slice.notes.forEach((midi, noteIndex) => {
      if (midi != null) sounding.push({ sliceIndex, noteIndex });
    });
  });
  const last = sounding[sounding.length - 1];
  let previous = null;
  let prevVoices = null;
  return slices.map((slice, sliceIndex) => ({
    measureIndex: slice.measureIndex,
    row: slice.notes.map((midi, noteIndex) => {
      const event = slice.events[noteIndex];
      if (midi == null) return { event, voices: null, chord: null };
      const rel = mod(midi - tonic);
      const isLast = Boolean(last && last.sliceIndex === sliceIndex && last.noteIndex === noteIndex);
      const chord = placeChord(chooseChord(rel, minor, previous, isLast), tonic);
      const voices = voiceChord(chord, midi, prevVoices, strict);
      previous = chord;
      prevVoices = voices;
      return { event, voices, chord };
    }),
  }));
}

function noteEvent(source, midi, key, options = {}) {
  const duration = source?.duration || "q";
  const dots = source?.dots || 0;
  const tupletGroup = source?.tupletGroup || null;
  if (midi == null) return makeEvent({ rest: true, duration, dots, tupletGroup });
  return makeEvent({
    rest: false,
    duration,
    dots,
    tupletGroup,
    pitches: [spell(midi, key)],
    lyric: options.lyric ? String(source?.lyric || "") : "",
    verses: options.lyric && Array.isArray(source?.verses) ? source.verses.map((line) => String(line || "")) : [],
    chord: options.chord || "",
  });
}

function chordEvent(source, midis, key) {
  const unique = [...new Set(midis.filter((midi) => Number.isInteger(midi)))].sort((a, b) => a - b);
  if (!unique.length) return noteEvent(source, null, key);
  return makeEvent({
    rest: false,
    duration: source?.duration || "q",
    dots: source?.dots || 0,
    tupletGroup: source?.tupletGroup || null,
    pitches: sortPitches(unique.map((midi) => spell(midi, key)), key),
  });
}

function placeEvents(score, stave, plans, key, build, keep) {
  for (const plan of plans) {
    if (keep && !plan.row.some((item) => item.write)) continue;
    const current = (score.measures[plan.measureIndex].events[stave.id] || []).slice();
    score.measures[plan.measureIndex].events[stave.id] = plan.row.map((item, index) => {
      if (!keep || item.write) return build(item);
      if (current[index]) return current[index];
      return noteEvent(item.event, null, key);
    });
  }
}

function writeVoice(score, stave, plans, name, key, options = {}) {
  placeEvents(score, stave, plans, key, (item) => noteEvent(
    item.event,
    item.voices ? item.voices[name] : null,
    key,
    {
      lyric: Boolean(options.lyric),
      chord: options.chord && item.chord ? item.chord.name : "",
    },
  ), options.keep);
}

function writeChordStaff(score, stave, plans, names, key, keep) {
  placeEvents(score, stave, plans, key, (item) => chordEvent(
    item.event,
    names.map((name) => item.voices?.[name]).filter((midi) => midi != null),
    key,
  ), keep);
}

function ensurePart(score, partId) {
  const existing = score.staves.filter((stave) => stave.part === partId);
  if (existing.length) return existing;
  return addPart(score, partId)
    .map((id) => score.staves.find((stave) => stave.id === id))
    .filter(Boolean);
}

function claimSoprano(score, source) {
  if (source.part === "soprano") return source;
  if (source.part === "melody") {
    source.part = "soprano";
    source.name = "Soprano";
    source.short = "Sop";
    source.instrument = "soprano";
    source.group = "choir";
    source.rank = 20;
    source.clef = source.clef || "treble";
    return source;
  }
  return ensurePart(score, "soprano")[0];
}

function writeDoubling(score, partId, plans, voice, shift, key, { create, lyric, keep }) {
  const present = score.staves.filter((stave) => stave.part === partId);
  const staves = present.length ? present : (create ? ensurePart(score, partId) : []);
  const stave = staves[0];
  if (!stave) return;
  placeEvents(score, stave, plans, key, (item) => {
    if (!item.voices) return noteEvent(item.event, null, key);
    let midi = item.voices[voice] + shift;
    if (shift && midi < 28) midi = item.voices[voice];
    return noteEvent(item.event, midi, key, { lyric: Boolean(lyric) });
  }, keep);
}

function writePiano(score, plans, key, { create, keep }) {
  const present = score.staves.filter((stave) => stave.part === "piano");
  const staves = present.length ? present : (create ? ensurePart(score, "piano") : []);
  const right = staves.find((stave) => stave.clef !== "bass");
  const left = staves.find((stave) => stave.clef === "bass");
  if (!right || !left) return;
  writeChordStaff(score, right, plans, ["s", "a"], key, keep);
  writeChordStaff(score, left, plans, ["t", "b"], key, keep);
}

function writeAccompaniment(score, plans, key, { create, solo, keep }) {
  if (solo) {
    const sourceIsSolo = score.staves.some((stave) => stave.part === "solo" && stave.id === plans.sourceId);
    if (!sourceIsSolo) writeDoubling(score, "solo", plans, "s", 0, key, { create, lyric: true, keep });
  }
  for (const [partId, voice, shift] of DOUBLINGS) {
    writeDoubling(score, partId, plans, voice, shift, key, { create, keep });
  }
  writePiano(score, plans, key, { create, keep });
}

function chosenNotes(score, source, eventIds) {
  if (!eventIds) return null;
  const wanted = new Set(eventIds);
  const onSource = new Set();
  const positions = [];
  score.measures.forEach((measure, measureIndex) => {
    (measure.events[source.id] || []).forEach((event, eventIndex) => {
      if (!wanted.has(event.id)) return;
      if (!event.rest) onSource.add(event.id);
      positions.push({ measureIndex, eventIndex });
    });
    for (const [staveId, events] of Object.entries(measure.events || {})) {
      if (staveId === source.id) continue;
      (events || []).forEach((event, eventIndex) => {
        if (wanted.has(event.id)) positions.push({ measureIndex, eventIndex });
      });
    }
  });
  if (onSource.size) return onSource;
  const chosen = new Set();
  for (const place of positions) {
    const event = score.measures[place.measureIndex].events[source.id]?.[place.eventIndex];
    if (event && !event.rest) chosen.add(event.id);
  }
  if (chosen.size) return chosen;
  const measures = new Set(positions.map((place) => place.measureIndex));
  score.measures.forEach((measure, measureIndex) => {
    if (!measures.has(measureIndex)) return;
    for (const event of measure.events[source.id] || []) {
      if (!event.rest) chosen.add(event.id);
    }
  });
  return chosen;
}

function choirStaves(score) {
  const soprano = score.staves.find((stave) => stave.part === "soprano");
  const alto = score.staves.find((stave) => stave.part === "alto");
  const tenor = score.staves.find((stave) => stave.part === "tenor");
  const bass = score.staves.find((stave) => stave.part === "bass-voice");
  if (!soprano || !alto || !tenor || !bass) return null;
  return { s: soprano, a: alto, t: tenor, b: bass };
}

function paintChords(score, stave, plans) {
  for (const plan of plans) {
    const list = score.measures[plan.measureIndex].events[stave.id] || [];
    plan.row.forEach((item, index) => {
      if (list[index] && item.chord) list[index].chord = item.chord.name;
    });
  }
}

/** Écrit soprano, alto, ténor, basse, le solo et les instruments à partir de la mélodie.
 * `eventIds` limite l'écriture aux notes choisies. Les autres gardent leur place. */
export function harmonize(score, eventIds = null) {
  const source = melodyStave(score);
  if (!source) return { ok: false, message: "Écrivez d'abord la mélodie à harmoniser." };
  const chosen = chosenNotes(score, source, eventIds);
  if (chosen && !chosen.size) {
    return { ok: false, message: "Sélectionnez des notes de la mélodie à harmoniser." };
  }
  const key = score.keySignature || "C";
  if (!chosen) clearCorrections(score);
  const plans = realize(score, source);
  plans.sourceId = source.id;
  for (const plan of plans) {
    for (const item of plan.row) {
      item.write = Boolean(item.voices) && (!chosen || chosen.has(item.event?.id));
    }
  }
  const soprano = claimSoprano(score, source);
  const alto = ensurePart(score, "alto")[0];
  const tenor = ensurePart(score, "tenor")[0];
  const bass = ensurePart(score, "bass-voice")[0];
  if (!soprano || !alto || !tenor || !bass) {
    return { ok: false, message: "Les quatre voix n'ont pas pu être ajoutées." };
  }
  const keep = Boolean(chosen);
  writeVoice(score, soprano, plans, "s", key, { lyric: true, chord: true, keep });
  writeVoice(score, alto, plans, "a", key, { keep });
  writeVoice(score, tenor, plans, "t", key, { keep });
  writeVoice(score, bass, plans, "b", key, { keep });
  writeAccompaniment(score, plans, key, { create: true, solo: true, keep });
  const count = plans.reduce((sum, plan) => sum + plan.row.filter((item) => item.write).length, 0);
  const message = chosen
    ? `Harmonisation de ${count} note${count > 1 ? "s" : ""} sélectionnée${count > 1 ? "s" : ""}.`
    : `Harmonisation à quatre voix (${count} notes), avec solo, cordes et piano.`;
  return { ok: true, count, message };
}

function eventMark(event, key) {
  if (!event) return "";
  const pitches = event.rest || !event.pitches?.length
    ? "r"
    : event.pitches.map((pitch) => midiOf(pitch, key)).join(".");
  return `${event.duration}:${event.dots || 0}:${pitches}`;
}

function staffSnapshot(score, stave) {
  const key = score.keySignature || "C";
  return score.measures.map((measure) => (measure.events[stave.id] || []).map((event) => eventMark(event, key)));
}

function clearCorrections(score) {
  for (const measure of score.measures) {
    for (const list of Object.values(measure.events || {})) {
      for (const event of list || []) delete event.correction;
    }
  }
}

/** Marque en bleu les notes dont la hauteur ou la durée vient de changer. */
function paintChanges(score, stave, before) {
  const key = score.keySignature || "C";
  let colored = 0;
  score.measures.forEach((measure, measureIndex) => {
    const events = measure.events[stave.id] || [];
    const previous = before[measureIndex] || [];
    events.forEach((event, index) => {
      if (previous[index] !== eventMark(event, key)) {
        event.correction = true;
        if (!event.rest) colored += 1;
      } else {
        delete event.correction;
      }
    });
  });
  return colored;
}

function correctionTargets(score, choir) {
  const targets = [choir.a, choir.t, choir.b];
  for (const partId of ["violin", "viola", "cello", "contrabass", "piano"]) {
    targets.push(...score.staves.filter((stave) => stave.part === partId));
  }
  return targets;
}

const SOLFEGE = { c: "do", d: "ré", e: "mi", f: "fa", g: "sol", a: "la", b: "si" };
const VOICE_LABEL = { s: "le soprano", a: "l'alto", t: "le ténor", b: "la basse" };

function frenchPitch(pitch) {
  const step = SOLFEGE[String(pitch.step || "").toLowerCase()] || String(pitch.step || "");
  const acc = pitch.accidental === "#" ? "♯" : pitch.accidental === "b" ? "♭" : pitch.accidental === "n" ? "♮" : "";
  return `${step}${acc} ${pitch.octave ?? ""}`.trim();
}

function eventLabel(event, key) {
  if (!event || event.rest || !event.pitches?.length) return "silence";
  return event.pitches.map((pitch) => frenchPitch(pitch)).join(" et ");
}

function staffLabels(score, stave) {
  const key = score.keySignature || "C";
  return score.measures.map((measure) => (measure.events[stave.id] || []).map((event) => eventLabel(event, key)));
}

function diffStaff(score, stave, before) {
  const key = score.keySignature || "C";
  const lines = [];
  score.measures.forEach((measure, measureIndex) => {
    const events = measure.events[stave.id] || [];
    const previous = before[measureIndex] || [];
    events.forEach((event, index) => {
      const label = eventLabel(event, key);
      const was = previous[index] || "silence";
      if (was === label || event.rest) return;
      lines.push(`${stave.name || "Voix"}, mesure ${measureIndex + 1} : ${was} devient ${label}.`);
    });
  });
  return lines;
}

/** Fautes nommées, avec la mesure, pour la notification. */
function describeFaults(score) {
  const choir = choirStaves(score);
  if (!choir) return [];
  const key = score.keySignature || "C";
  const leading = mod(tonicOf(key).pc + 11);
  const faults = [];
  let prev = null;
  score.measures.forEach((measure, measureIndex) => {
    const columns = ["s", "a", "t", "b"].map((name) => measure.events[choir[name].id] || []);
    const length = Math.max(0, ...columns.map((list) => list.length));
    for (let index = 0; index < length; index += 1) {
      const now = {};
      let complete = true;
      ["s", "a", "t", "b"].forEach((name, column) => {
        const note = topMidi(columns[column][index], key);
        now[name] = note;
        if (note == null) complete = false;
      });
      if (!complete) {
        prev = null;
        continue;
      }
      const measureNo = measureIndex + 1;
      if (!(now.s > now.a && now.a > now.t && now.t > now.b)) {
        faults.push({ kind: "croisement", measure: measureNo });
      }
      if (now.s - now.a > 16) faults.push({ kind: "ecart", voices: "le soprano et l'alto", measure: measureNo });
      if (now.a - now.t > 16) faults.push({ kind: "ecart", voices: "l'alto et le ténor", measure: measureNo });
      if (now.a < RANGE.alto[0]) faults.push({ kind: "tessiture", voice: "L'alto", bound: "trop grave", measure: measureNo });
      if (now.a > RANGE.alto[1]) faults.push({ kind: "tessiture", voice: "L'alto", bound: "trop aigu", measure: measureNo });
      if (now.t < RANGE.tenor[0]) faults.push({ kind: "tessiture", voice: "Le ténor", bound: "trop grave", measure: measureNo });
      if (now.t > RANGE.tenor[1]) faults.push({ kind: "tessiture", voice: "Le ténor", bound: "trop aigu", measure: measureNo });
      if (now.b < RANGE.bass[0]) faults.push({ kind: "tessiture", voice: "La basse", bound: "trop grave", measure: measureNo });
      if (now.b > RANGE.bass[1]) faults.push({ kind: "tessiture", voice: "La basse", bound: "trop aigu", measure: measureNo });
      const holders = ["s", "a", "t", "b"].filter((name) => mod(now[name]) === leading);
      if (holders.length > 1) {
        faults.push({
          kind: "sensible",
          voices: holders.map((name) => VOICE_LABEL[name]).join(" et "),
          measure: measureNo,
        });
      }
      if (prev) {
        for (const [left, right] of PAIRS) {
          if (!perfectParallel(prev, now, left, right)) continue;
          const interval = Math.abs(now[left] - now[right]) % 12 === 0 ? "Octave" : "Quinte";
          faults.push({
            kind: "parallele",
            interval,
            voices: `${VOICE_LABEL[left]} et ${VOICE_LABEL[right]}`,
            measure: measureNo,
          });
        }
      }
      prev = now;
    }
  });
  return faults;
}

function faultLine(fault) {
  const where = `mesure ${fault.measure}`;
  if (fault.kind === "parallele") return `${fault.interval} parallèle entre ${fault.voices}, ${where}.`;
  if (fault.kind === "sensible") return `Sensible doublée entre ${fault.voices}, ${where}.`;
  if (fault.kind === "ecart") return `Écart trop large entre ${fault.voices}, ${where}.`;
  if (fault.kind === "croisement") return `Voix croisées, ${where}.`;
  if (fault.kind === "tessiture") return `${fault.voice} est ${fault.bound}, ${where}.`;
  return where;
}

const FAULT_FIXED = {
  parallele: "Quintes ou octaves parallèles retirées.",
  sensible: "Sensibles doublées retirées.",
  ecart: "Écarts trop larges resserrés.",
  croisement: "Croisements de voix retirés.",
  tessiture: "Tessitures ramenées dans l'étendue de chaque voix.",
};

function correctionNotice(colored, choirLines, accompaniment, beforeFaults, afterFaults) {
  const removed = [...new Set(beforeFaults.map((fault) => fault.kind))]
    .filter((kind) => !afterFaults.some((fault) => fault.kind === kind))
    .map((kind) => FAULT_FIXED[kind])
    .filter(Boolean);
  const shown = choirLines.slice(0, 6);
  if (choirLines.length > shown.length) {
    const rest = choirLines.length - shown.length;
    shown.push(rest > 1 ? `Et ${rest} autres notes du chœur.` : "Et 1 autre note du chœur.");
  }
  if (accompaniment === 1) shown.push("1 note d'accompagnement reprend la correction, en bleu.");
  else if (accompaniment > 1) shown.push(`${accompaniment} notes d'accompagnement reprennent la correction, en bleu.`);
  const remaining = afterFaults.slice(0, 4).map((fault) => `Il reste : ${faultLine(fault)}`);
  if (afterFaults.length > 4) {
    const rest = afterFaults.length - 4;
    remaining.push(rest > 1 ? `Et ${rest} autres fautes.` : "Et 1 autre faute.");
  }
  const lines = [...removed, ...shown, ...remaining];
  if (!colored && !afterFaults.length) {
    return {
      title: "Harmonisation déjà correcte",
      lines: ["Aucune faute entre les quatre voix. Aucune note n'a été modifiée."],
    };
  }
  if (!colored) {
    return {
      title: afterFaults.length > 1
        ? `Aucune note modifiée, il reste ${afterFaults.length} fautes`
        : "Aucune note modifiée, il reste 1 faute",
      lines: lines.length ? lines : afterFaults.map(faultLine),
    };
  }
  const notes = colored > 1 ? `${colored} notes corrigées` : "1 note corrigée";
  const title = afterFaults.length
    ? `${notes}, il reste ${afterFaults.length} faute${afterFaults.length > 1 ? "s" : ""}`
    : notes;
  if (!lines.length) lines.push("Ces notes sont en bleu sur la partition.");
  return { title, lines };
}

/** Repose alto, ténor et basse pour enlever les fautes, sans changer le soprano. */
export function correctHarmony(score) {
  const choir = choirStaves(score);
  if (!choir) {
    const message = "Il faut les quatre voix séparées : soprano, alto, ténor et basse.";
    return {
      ok: false,
      message,
      notice: {
        title: "Correction impossible",
        lines: [`${message} Harmonisez d'abord la mélodie.`],
      },
    };
  }
  if (!hasNotes(score, choir.s)) {
    const message = "La voix de soprano est vide.";
    return {
      ok: false,
      message,
      notice: { title: "Correction impossible", lines: [message] },
    };
  }
  const key = score.keySignature || "C";
  const beforeFaults = describeFaults(score);
  clearCorrections(score);
  const targets = correctionTargets(score, choir);
  const before = new Map(targets.map((stave) => [stave.id, staffSnapshot(score, stave)]));
  const labels = new Map(targets.map((stave) => [stave.id, staffLabels(score, stave)]));
  const plans = realize(score, choir.s, true);
  plans.sourceId = choir.s.id;
  writeVoice(score, choir.a, plans, "a", key);
  writeVoice(score, choir.t, plans, "t", key);
  writeVoice(score, choir.b, plans, "b", key);
  paintChords(score, choir.s, plans);
  writeAccompaniment(score, plans, key, { create: false, solo: false });
  let colored = 0;
  for (const stave of targets) colored += paintChanges(score, stave, before.get(stave.id));
  const choirLines = [choir.a, choir.t, choir.b].flatMap((stave) => diffStaff(score, stave, labels.get(stave.id)));
  const accompaniment = targets
    .filter((stave) => stave !== choir.a && stave !== choir.t && stave !== choir.b)
    .reduce((sum, stave) => sum + diffStaff(score, stave, labels.get(stave.id)).length, 0);
  const afterFaults = describeFaults(score);
  const notice = correctionNotice(colored, choirLines, accompaniment, beforeFaults, afterFaults);
  if (!colored && !afterFaults.length) {
    return { ok: true, fixed: 0, colored: 0, message: "L'harmonisation à quatre voix est déjà correcte.", notice };
  }
  const notes = colored > 1 ? `${colored} notes corrigées, en bleu.` : colored === 1 ? "1 note corrigée, en bleu." : "";
  if (!afterFaults.length) return { ok: true, fixed: colored, colored, message: notes, notice };
  const remain = `Il reste ${afterFaults.length} faute${afterFaults.length > 1 ? "s" : ""}.`;
  return { ok: true, fixed: colored, colored, message: notes ? `${notes} ${remain}` : remain, notice };
}

/** Fautes visibles entre les quatre voix : croisements, écarts, quintes et octaves parallèles. */
export function voiceFaults(score) {
  const choir = choirStaves(score);
  if (!choir) return [];
  const key = score.keySignature || "C";
  const faults = [];
  let prev = null;
  for (const measure of score.measures) {
    const columns = ["s", "a", "t", "b"].map((name) => measure.events[choir[name].id] || []);
    const length = Math.max(...columns.map((list) => list.length));
    for (let index = 0; index < length; index += 1) {
      const now = {};
      let complete = true;
      ["s", "a", "t", "b"].forEach((name, column) => {
        const note = topMidi(columns[column][index], key);
        now[name] = note;
        if (note == null) complete = false;
      });
      if (!complete) {
        prev = null;
        continue;
      }
      if (!(now.s > now.a && now.a > now.t && now.t > now.b)) faults.push("croisement");
      if (now.s - now.a > 16 || now.a - now.t > 16) faults.push("écart");
      if (now.a < RANGE.alto[0] || now.a > RANGE.alto[1]) faults.push("tessiture");
      if (now.t < RANGE.tenor[0] || now.t > RANGE.tenor[1]) faults.push("tessiture");
      if (now.b < RANGE.bass[0] || now.b > RANGE.bass[1]) faults.push("tessiture");
      if (prev) {
        for (const [left, right] of PAIRS) {
          if (perfectParallel(prev, now, left, right)) faults.push("parallèle");
        }
      }
      prev = now;
    }
  }
  return faults;
}
