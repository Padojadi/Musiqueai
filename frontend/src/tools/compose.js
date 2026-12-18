/** Chansons écrites dans le format de partition de Lutrin. */

import { pitchFromMidi } from "../sing.js";
import { blankMeasure, cloneScore, createScore, makeEvent } from "../score.js";
import { measureUnits, midiOf } from "../theory.js";

const PC = {
  C: 0, "B#": 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, Fb: 4, F: 5, "E#": 5,
  "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11, Cb: 11,
};

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 10];

export const PRESETS = {
  gift: { tempo: 96, meter: "4/4", key: "G", mode: "major", bars: 16, density: "q", range: [60, 76], parts: "voice", progression: [0, 7, 9, 5] },
  hymn: { tempo: 84, meter: "4/4", key: "G", mode: "major", bars: 16, density: "q", range: [62, 77], parts: "choir", progression: [0, 5, 7, 0] },
  choir: { tempo: 88, meter: "4/4", key: "F", mode: "major", bars: 16, density: "q", range: [62, 79], parts: "choir", progression: [0, 9, 5, 7] },
  march: { tempo: 116, meter: "4/4", key: "Bb", mode: "major", bars: 16, density: "q", range: [60, 76], parts: "voice", progression: [0, 0, 5, 7] },
  pop: { tempo: 104, meter: "4/4", key: "C", mode: "major", bars: 16, density: "8", range: [60, 79], parts: "band", progression: [0, 7, 9, 5] },
  lyrics: { tempo: 92, meter: "4/4", key: "D", mode: "major", bars: 16, density: "8", range: [62, 78], parts: "band", progression: [0, 9, 5, 7] },
  "my-voice": { tempo: 96, meter: "4/4", key: "C", mode: "major", bars: 16, density: "q", range: [57, 76], parts: "voice", progression: [0, 7, 9, 5] },
  rap: { tempo: 90, meter: "4/4", key: "A", mode: "minor", bars: 16, density: "16", range: [53, 67], parts: "beat", progression: [0, 8, 3, 10] },
  country: { tempo: 108, meter: "4/4", key: "G", mode: "major", bars: 16, density: "q", range: [60, 76], parts: "band", progression: [0, 5, 7, 0] },
  metal: { tempo: 148, meter: "4/4", key: "E", mode: "minor", bars: 16, density: "16", range: [40, 64], parts: "beat", progression: [0, 10, 8, 7] },
  birthday: { tempo: 108, meter: "3/4", key: "F", mode: "major", bars: 16, density: "q", range: [64, 79], parts: "voice", progression: [0, 0, 7, 7] },
  diss: { tempo: 94, meter: "4/4", key: "D", mode: "minor", bars: 16, density: "16", range: [52, 68], parts: "beat", progression: [0, 10, 8, 5] },
  chip: { tempo: 132, meter: "4/4", key: "C", mode: "major", bars: 16, density: "8", range: [60, 84], parts: "chip", progression: [0, 7, 9, 4] },
  jingle: { tempo: 126, meter: "4/4", key: "C", mode: "major", bars: 8, density: "8", range: [65, 81], parts: "voice", progression: [0, 5, 7, 0] },
  voicemail: { tempo: 96, meter: "4/4", key: "F", mode: "major", bars: 4, density: "q", range: [60, 74], parts: "voice", progression: [0, 5, 7, 0] },
  phonk: { tempo: 128, meter: "4/4", key: "F", mode: "minor", bars: 16, density: "8", range: [36, 58], parts: "beat", progression: [0, 10, 8, 5] },
  floor: { tempo: 128, meter: "4/4", key: "D", mode: "minor", bars: 16, density: "8", range: [57, 81], parts: "band", progression: [0, 0, 7, 7] },
  cheer: { tempo: 132, meter: "4/4", key: "Bb", mode: "major", bars: 8, density: "8", range: [64, 81], parts: "voice", progression: [0, 0, 7, 7] },
  instrumental: { tempo: 100, meter: "4/4", key: "C", mode: "major", bars: 16, density: "8", range: [55, 79], parts: "band", progression: [0, 9, 5, 7], mute: true },
  story: { tempo: 86, meter: "4/4", key: "Eb", mode: "major", bars: 16, density: "q", range: [60, 76], parts: "voice", progression: [0, 5, 9, 7] },
  kids: { tempo: 112, meter: "4/4", key: "C", mode: "major", bars: 8, density: "q", range: [64, 76], parts: "voice", progression: [0, 7, 0, 7] },
  classroom: { tempo: 100, meter: "4/4", key: "F", mode: "major", bars: 16, density: "q", range: [62, 77], parts: "voice", progression: [0, 5, 0, 7] },
  lullaby: { tempo: 68, meter: "3/4", key: "F", mode: "major", bars: 16, density: "q", range: [60, 74], parts: "voice", progression: [0, 9, 5, 7] },
  christmas: { tempo: 92, meter: "4/4", key: "G", mode: "major", bars: 16, density: "q", range: [62, 79], parts: "choir", progression: [0, 7, 5, 0] },
  card: { tempo: 104, meter: "3/4", key: "C", mode: "major", bars: 8, density: "q", range: [64, 79], parts: "voice", progression: [0, 7, 0, 5] },
  study: { tempo: 96, meter: "4/4", key: "G", mode: "major", bars: 16, density: "q", range: [60, 77], parts: "voice", progression: [0, 5, 7, 0] },
  cafe: { tempo: 78, meter: "4/4", key: "D", mode: "major", bars: 16, density: "q", range: [55, 76], parts: "band", progression: [0, 9, 5, 7], mute: true },
  shop: { tempo: 104, meter: "4/4", key: "A", mode: "major", bars: 16, density: "8", range: [57, 79], parts: "band", progression: [0, 7, 9, 5], mute: true },
  studio: { tempo: 90, meter: "4/4", key: "E", mode: "minor", bars: 16, density: "8", range: [48, 76], parts: "band", progression: [0, 3, 7, 10], mute: true },
  "midi-gen": { tempo: 108, meter: "4/4", key: "C", mode: "major", bars: 16, density: "8", range: [60, 79], parts: "band", progression: [0, 7, 9, 5] },
  sight: { tempo: 80, meter: "4/4", key: "C", mode: "major", bars: 8, density: "q", range: [64, 74], parts: "line", progression: [0, 0, 7, 7], mute: true },
  sheet: { tempo: 96, meter: "4/4", key: "C", mode: "major", bars: 16, density: "q", range: [60, 77], parts: "choir", progression: [0, 5, 7, 0] },
  melody: { tempo: 96, meter: "4/4", key: "C", mode: "major", bars: 8, density: "q", range: [60, 79], parts: "line", progression: [0, 7, 9, 5], mute: true },
};

const PLACE = { café: "cafe", cafe: "cafe", boutique: "shop", shop: "shop", studio: "studio" };

export function hash(text) {
  let value = 2166136261;
  const raw = String(text || "");
  for (let index = 0; index < raw.length; index += 1) {
    value ^= raw.charCodeAt(index);
    value = Math.imul(value, 16777619);
  }
  return value >>> 0;
}

function random(seed) {
  let state = seed || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function keyName(key, mode) {
  const major = String(key || "C").replace(/m$/, "");
  return mode === "minor" ? `${major}m` : major;
}

function rootOf(key) {
  return PC[String(key).replace(/m$/, "")] ?? 0;
}

function scaleOf(mode) {
  return mode === "minor" ? MINOR : MAJOR;
}

export function grid(meter, density) {
  const total = measureUnits(meter);
  const unit = density === "16" ? 24 : density === "8" ? 48 : density === "h" ? 192 : 96;
  const duration = density === "16" ? "16" : density === "8" ? "8" : density === "h" ? "h" : "q";
  return { duration, count: total / unit };
}

function fit(midi, low, high) {
  let note = midi;
  while (note < low) note += 12;
  while (note > high) note -= 12;
  return note;
}

function nearest(midi, pcs, low, high) {
  let best = fit(midi, low, high);
  let distance = 99;
  for (let octave = -1; octave <= 1; octave += 1) {
    for (const pc of pcs) {
      const candidate = fit(Math.round(midi / 12) * 12 + pc + octave * 12, low, high);
      const gap = Math.abs(candidate - midi);
      if (gap < distance) {
        distance = gap;
        best = candidate;
      }
    }
  }
  return best;
}

function walk(rng, count, scale, chord, range) {
  const pcs = scale.map((step) => (chord + step) % 12);
  const tones = [0, scale[2], 7].map((step) => (chord + step) % 12);
  let midi = nearest(Math.round((range[0] + range[1]) / 2), tones, range[0], range[1]);
  const notes = [];
  for (let index = 0; index < count; index += 1) {
    const roll = rng();
    const step = roll < 0.18 ? 0 : roll < 0.72 ? (rng() < 0.5 ? -1 : 1) : (rng() < 0.5 ? -2 : 2);
    const current = pcs.indexOf(((midi % 12) + 12) % 12);
    const next = pcs[(current + step + pcs.length) % pcs.length];
    midi = nearest(midi + step * 2, [next], range[0], range[1]);
    if (index % 4 === 0) midi = nearest(midi, tones, range[0], range[1]);
    notes.push(midi);
  }
  return notes;
}

function lyricLine(input, presetId) {
  const name = String(input.name || input.team || input.brand || "").trim();
  const text = String(input.text || input.memory || input.notes || input.slogan || input.idea || "").trim();
  if (presetId === "birthday" || presetId === "card") return `${name || "Toi"} ${text || "bon anniversaire"}`.trim();
  if (presetId === "lullaby") return `${name || "Dors"} dors déjà`;
  if (presetId === "jingle") return `${input.brand || "Lutrin"} ${input.slogan || ""}`.trim();
  if (presetId === "cheer") return `${input.team || "Équipe"} huit`;
  if (presetId === "voicemail") return `${name || "Bonjour"} laissez un message`;
  if (presetId === "campaign" || presetId === "march") return `${name || ""} ${input.slogan || text}`.trim();
  if (presetId === "christmas") return `${name || "Noël"} cette nuit`;
  return text || name;
}

function syllablesOf(text) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  const out = [];
  for (const word of words) {
    const plain = word.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/[^a-z]/g, "");
    const groups = plain.match(/[aeiouy]+/g);
    const count = Math.max(1, groups ? groups.length : 1);
    for (let index = 0; index < count; index += 1) out.push(index === count - 1 ? word.replace(/^[^\p{L}]+/u, "") : `${word}-`);
  }
  return out;
}

function event(midi, duration, lyric, key, rest = false) {
  if (rest || midi == null) return makeEvent({ rest: true, duration, pitches: [] });
  return makeEvent({
    duration,
    lyric: lyric || "",
    pitches: [pitchFromMidi(midi, key)],
  });
}

function chordEvent(root, mode, duration, key, low) {
  const scale = scaleOf(mode);
  const third = scale[2];
  const pitches = [0, third, 7].map((step) => pitchFromMidi(fit(low + ((root + step) % 12), low, low + 16), key));
  return makeEvent({ duration, pitches });
}

function stavesFor(parts) {
  if (parts === "line") return [{ clef: "treble", name: "Mélodie", instrument: "piano", rank: 1 }];
  if (parts === "choir") {
    return [
      { clef: "treble", name: "Soprano", short: "Sop", instrument: "soprano", part: "soprano", group: "choir", rank: 1 },
      { clef: "treble", name: "Alto", short: "Alt", instrument: "alto", part: "alto", group: "choir", rank: 2 },
      { clef: "bass", name: "Ténor", short: "Ten", instrument: "tenor", part: "tenor", group: "choir", rank: 3 },
      { clef: "bass", name: "Basse", short: "Bas", instrument: "bass", part: "bass-voice", group: "choir", rank: 4 },
    ];
  }
  if (parts === "chip") {
    return [
      { clef: "treble", name: "Mélodie", instrument: "harpsichord", rank: 1 },
      { clef: "bass", name: "Basse", instrument: "contrabass", rank: 2 },
    ];
  }
  if (parts === "beat") {
    return [
      { clef: "treble", name: "Mélodie", instrument: "melody", rank: 1 },
      { clef: "bass", name: "Basse", instrument: "contrabass", rank: 2 },
      { clef: "percussion", name: "Batterie", instrument: "percussion", rank: 3 },
    ];
  }
  if (parts === "voice") {
    return [
      { clef: "treble", name: "Mélodie", instrument: "melody", rank: 1 },
      { clef: "treble", name: "Piano", instrument: "piano", rank: 2 },
      { clef: "bass", name: "Basse", instrument: "contrabass", rank: 3 },
    ];
  }
  return [
    { clef: "treble", name: "Mélodie", instrument: "piano", rank: 1 },
    { clef: "treble", name: "Accords", instrument: "piano", rank: 2 },
    { clef: "bass", name: "Basse", instrument: "contrabass", rank: 3 },
    { clef: "percussion", name: "Batterie", instrument: "percussion", rank: 4 },
  ];
}

function titleOf(input, presetId) {
  if (input.title) return String(input.title).slice(0, 80);
  if (input.text) return String(input.text).trim().slice(0, 60);
  if (presetId === "jingle") return String(input.brand || "Jingle");
  if (presetId === "cheer") return String(input.team || "Cheer");
  if (input.name) return String(input.name).slice(0, 80);
  return "Nouvelle chanson";
}

export function composeSong(input = {}) {
  const place = PLACE[String(input.place || "").toLowerCase()];
  const presetId = place || input.preset || "pop";
  const preset = PRESETS[presetId] || PRESETS.pop;
  const mode = input.mood === "sombre" || input.mood === "minor" ? "minor" : preset.mode;
  const key = keyName(input.key || preset.key, mode);
  const meter = preset.meter;
  const { duration, count } = grid(meter, preset.density);
  const range = input.range || preset.range;
  const rng = random(hash(`${presetId}|${input.title}|${input.text}|${input.name}|${input.memory}|${input.notes}|${key}`));
  const scale = scaleOf(mode);
  const melodyCount = preset.bars * count;
  const given = Array.isArray(input.melody) ? input.melody : [];
  const invented = walk(rng, melodyCount, scale, rootOf(key), range);
  const melody = invented.map((note, index) => {
    if (!given.length || index >= given.length) return note;
    if (given[index] == null) return null;
    return fit(given[index], range[0] - 12, range[1] + 12);
  });
  const words = preset.mute ? [] : syllablesOf(lyricLine(input, presetId));
  const score = createScore();
  score.title = titleOf(input, presetId);
  score.composer = input.name ? String(input.name).slice(0, 60) : "";
  score.arranger = "Lutrin";
  score.tempo = preset.tempo;
  score.timeSignature = meter;
  score.keySignature = key;
  score.instrument = preset.parts === "choir" || preset.parts === "voice" || preset.parts === "beat" ? "melody" : "piano";
  score.showLyrics = words.length > 0;
  score.staves = stavesFor(preset.parts).map((stave) => ({ id: `s${stave.rank}${presetId}`, ...stave }));
  score.measures = [];
  let lyricAt = 0;
  for (let bar = 0; bar < preset.bars; bar += 1) {
    const measure = blankMeasure(score);
    const chord = (rootOf(key) + preset.progression[bar % preset.progression.length]) % 12;
    for (const stave of score.staves) {
      const events = [];
      if (stave.clef === "percussion") {
        const drums = grid(meter, "8");
        for (let step = 0; step < drums.count; step += 1) {
          const beat = meter === "3/4" ? step % 6 : step % 8;
          const hit = beat === 0 || beat === 4 ? 36 : beat === 2 || beat === 6 ? 38 : presetId === "metal" || presetId === "rap" ? 42 : beat % 2 === 1 ? 42 : null;
          events.push(hit ? event(hit, drums.duration, "", "C") : event(null, drums.duration, "", key, true));
        }
      } else if (stave.name === "Basse" && stave.instrument === "contrabass") {
        const bass = grid(meter, "q");
        for (let step = 0; step < bass.count; step += 1) {
          const midi = fit(36 + chord + (step % 2 === 0 ? 0 : 7), 36, 52);
          events.push(event(midi, bass.duration, "", key));
        }
      } else if (stave.name === "Accords" || stave.name === "Piano") {
        const held = grid(meter, meter === "3/4" ? "q" : "h");
        const wide = held.count;
        for (let step = 0; step < wide; step += 1) events.push(chordEvent(chord, mode, held.duration, key, 48));
      } else if (stave.name === "Alto") {
        for (let step = 0; step < count; step += 1) {
          const note = melody[bar * count + step];
          events.push(note == null ? event(null, duration, "", key, true) : event(fit(note - 3, 53, 74), duration, "", key));
        }
      } else if (stave.name === "Ténor") {
        for (let step = 0; step < count; step += 1) {
          const note = melody[bar * count + step];
          events.push(note == null ? event(null, duration, "", key, true) : event(fit(note - 12, 48, 67), duration, "", key));
        }
      } else if (stave.name === "Basse" && stave.instrument === "bass") {
        for (let step = 0; step < count; step += 1) events.push(event(fit(36 + chord, 40, 57), duration, "", key));
      } else {
        for (let step = 0; step < count; step += 1) {
          const word = words.length && stave.rank === 1 ? words[lyricAt % words.length] : "";
          if (stave.rank === 1 && words.length) lyricAt += 1;
          events.push(event(melody[bar * count + step], duration, word, key));
        }
      }
      measure.events[stave.id] = events;
    }
    score.measures.push(measure);
  }
  score.measures[score.measures.length - 1].endBar = "final";
  return score;
}

export function melodyOf(score) {
  const stave = score?.staves?.[0];
  if (!stave) return [];
  const notes = [];
  for (const measure of score.measures || []) {
    for (const item of measure.events?.[stave.id] || []) {
      if (item.rest || !item.pitches?.length) notes.push(null);
      else notes.push(midiOf(item.pitches[0], score.keySignature));
    }
  }
  return notes;
}

function held(meter) {
  if (meter === "3/4" || meter === "6/8") return { duration: "h", dots: 1 };
  if (meter === "2/4") return { duration: "h", dots: 0 };
  if (meter === "4/4" || meter === "2/2") return { duration: "w", dots: 0 };
  return { duration: "q", dots: 0 };
}

export function arrangeScore(score) {
  const copy = cloneScore(score);
  const key = copy.keySignature || "C";
  const meter = copy.timeSignature || "4/4";
  const specs = [
    { clef: "treble", name: "Accords", instrument: "piano", rank: 50 },
    { clef: "bass", name: "Basse", instrument: "contrabass", rank: 60 },
    { clef: "percussion", name: "Batterie", instrument: "percussion", rank: 70 },
  ];
  const lead = copy.staves[0];
  for (const spec of specs) {
    if (copy.staves.some((stave) => stave.name === spec.name)) continue;
    const stave = { id: `ajout${spec.rank}`, ...spec };
    copy.staves.push(stave);
    const drums = grid(meter, "8");
    const bass = grid(meter, "q");
    const chord = held(meter);
    for (const measure of copy.measures) {
      const events = measure.events[lead.id] || [];
      const first = events.find((item) => !item.rest && item.pitches?.length);
      const midi = first ? midiOf(first.pitches[0], key) : 60;
      const root = ((midi % 12) + 12) % 12;
      if (spec.name === "Accords") {
        const played = chordEvent(root, "major", chord.duration, key, 48);
        played.dots = chord.dots;
        measure.events[stave.id] = [played];
      } else if (spec.name === "Basse") {
        measure.events[stave.id] = Array.from({ length: bass.count }, (_, step) => event(fit(36 + root + (step % 2 ? 7 : 0), 36, 52), bass.duration, "", key));
      } else {
        measure.events[stave.id] = Array.from({ length: drums.count }, (_, step) => {
          const beat = step % 8;
          const hit = beat === 0 || beat === 4 ? 36 : beat === 2 || beat === 6 ? 38 : null;
          return hit ? event(hit, drums.duration, "", "C") : event(null, drums.duration, "", key, true);
        });
      }
    }
  }
  return copy;
}

export function extendScore(score) {
  const copy = cloneScore(score);
  const meter = copy.timeSignature || "4/4";
  const key = copy.keySignature || "C";
  const lead = copy.staves[0];
  const { duration, count } = grid(meter, "q");
  const remembered = melodyOf(copy).filter((note) => note != null);
  const rng = random(hash(`${copy.title}|suite`));
  const mode = String(key).endsWith("m") ? "minor" : "major";
  for (let bar = 0; bar < 8; bar += 1) {
    const measure = blankMeasure(copy);
    const chord = (rootOf(key) + [0, 7, 9, 5][bar % 4]) % 12;
    const notes = walk(rng, count, scaleOf(mode), chord, [60, 76]);
    if (remembered.length) notes[0] = remembered[(bar + remembered.length - 1) % remembered.length];
    measure.events[lead.id] = notes.map((midi) => event(midi, duration, "", key));
    copy.measures.push(measure);
  }
  for (const measure of copy.measures) measure.endBar = "single";
  copy.measures[copy.measures.length - 1].endBar = "final";
  return copy;
}

export function simplifyScore(score) {
  const copy = cloneScore(score);
  for (const measure of copy.measures) {
    for (const stave of copy.staves) {
      const events = measure.events[stave.id] || [];
      measure.events[stave.id] = events.map((item) => {
        const duration = item.duration === "w" || item.duration === "h" || item.duration === "q" ? item.duration : "8";
        const pitches = (item.pitches || []).slice(0, 1).map((pitch) => ({
          ...pitch,
          octave: Math.min(5, Math.max(3, pitch.octave)),
        }));
        return makeEvent({ ...item, duration, dots: 0, ornament: null, pitches, rest: item.rest || !pitches.length });
      });
    }
  }
  return copy;
}
