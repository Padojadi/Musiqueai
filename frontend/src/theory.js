/** Rythme, hauteurs et armures, en unités entières (noire = 96). */

export const QUARTER = 96;

export const DURATION_UNITS = {
  w: 384,
  h: 192,
  q: 96,
  8: 48,
  16: 24,
  32: 12,
  64: 6,
  128: 3,
};

export const DURATIONS = [
  { id: "w", label: "Ronde", key: "1" },
  { id: "h", label: "Blanche", key: "2" },
  { id: "q", label: "Noire", key: "3" },
  { id: "8", label: "Croche", key: "4" },
  { id: "16", label: "Double", key: "5" },
  { id: "32", label: "Triple", key: "6" },
  { id: "64", label: "Quadruple", key: "7" },
  { id: "128", label: "Quintuple", key: "8" },
];

export const CLEFS = [
  { id: "treble", label: "Sol" },
  { id: "bass", label: "Fa" },
  { id: "alto", label: "Ut 3" },
  { id: "tenor", label: "Ut 4" },
  { id: "percussion", label: "Percussion" },
];

export const METERS = ["2/4", "3/4", "4/4", "5/4", "2/2", "3/8", "6/8", "7/8", "9/8", "12/8"];

const SHARP_ORDER = ["f", "c", "g", "d", "a", "e", "b"];
const FLAT_ORDER = ["b", "e", "a", "d", "g", "c", "f"];

/** Nombre d'altérations à la clé. Les mineures partagent l'armure du relatif majeur. */
const KEY_ACCIDENTALS = {
  C: 0, Am: 0,
  G: 1, Em: 1,
  D: 2, Bm: 2,
  A: 3, "F#m": 3,
  E: 4, "C#m": 4,
  B: 5, "G#m": 5,
  "F#": 6, "D#m": 6,
  "C#": 7, "A#m": 7,
  F: -1, Dm: -1,
  Bb: -2, Gm: -2,
  Eb: -3, Cm: -3,
  Ab: -4, Fm: -4,
  Db: -5, Bbm: -5,
  Gb: -6, Ebm: -6,
  Cb: -7, Abm: -7,
};

export const KEYS = [
  ["C", "Do majeur"], ["Am", "La mineur"],
  ["G", "Sol majeur"], ["Em", "Mi mineur"],
  ["D", "Ré majeur"], ["Bm", "Si mineur"],
  ["A", "La majeur"], ["F#m", "Fa# mineur"],
  ["E", "Mi majeur"], ["C#m", "Do# mineur"],
  ["B", "Si majeur"], ["G#m", "Sol# mineur"],
  ["F#", "Fa# majeur"], ["D#m", "Ré# mineur"],
  ["C#", "Do# majeur"], ["A#m", "La# mineur"],
  ["F", "Fa majeur"], ["Dm", "Ré mineur"],
  ["Bb", "Si♭ majeur"], ["Gm", "Sol mineur"],
  ["Eb", "Mi♭ majeur"], ["Cm", "Do mineur"],
  ["Ab", "La♭ majeur"], ["Fm", "Fa mineur"],
  ["Db", "Ré♭ majeur"], ["Bbm", "Si♭ mineur"],
  ["Gb", "Sol♭ majeur"], ["Ebm", "Mi♭ mineur"],
  ["Cb", "Do♭ majeur"], ["Abm", "La♭ mineur"],
];

export const STEPS = ["c", "d", "e", "f", "g", "a", "b"];
export const SOLFEGE = [
  ["c", "Do"], ["d", "Ré"], ["e", "Mi"], ["f", "Fa"], ["g", "Sol"], ["a", "La"], ["b", "Si"],
];

export const DYNAMICS = ["ppp", "pp", "p", "mp", "mf", "f", "ff", "fff", "sfz"];

export const DYNAMIC_VELOCITY = {
  ppp: 0.16, pp: 0.26, p: 0.38, mp: 0.52, mf: 0.68, f: 0.82, ff: 0.92, fff: 1, sfz: 1,
};

export const ARTICULATIONS = [
  { id: "a.", label: "Staccato" },
  { id: "av", label: "Staccatissimo" },
  { id: "a>", label: "Accent" },
  { id: "a-", label: "Tenuto" },
  { id: "a^", label: "Marcato" },
  { id: "a@a", label: "Point d'orgue" },
  { id: "a|", label: "Poussé" },
  { id: "am", label: "Tiré" },
];

export const ORNAMENTS = [
  { id: "tr", label: "Trille" },
  { id: "mordent", label: "Mordant" },
  { id: "turn", label: "Gruppetto" },
];

export const INSTRUMENTS = [
  { id: "piano", label: "Piano" },
  { id: "violin", label: "Violon" },
  { id: "flute", label: "Flûte" },
  { id: "guitar", label: "Guitare" },
  { id: "organ", label: "Orgue" },
  { id: "voice", label: "Voix" },
];

/** Voix, solo, orchestration et accompagnement. `rank` fixe l'ordre vertical. */
export const PART_GROUPS = [
  ["choir", "Chœur"],
  ["solo", "Solo"],
  ["orchestra", "Orchestration"],
  ["accompaniment", "Accompagnement"],
];

export const PARTS = [
  { id: "soprano", group: "choir", label: "Soprano", short: "S", clef: "treble", instrument: "voice", rank: 20 },
  { id: "alto", group: "choir", label: "Alto", short: "A", clef: "treble", instrument: "voice", rank: 30 },
  { id: "tenor", group: "choir", label: "Ténor", short: "T", clef: "bass", instrument: "voice", rank: 40 },
  { id: "bass-voice", group: "choir", label: "Basse", short: "B", clef: "bass", instrument: "voice", rank: 50 },
  { id: "solo", group: "solo", label: "Solo", short: "Solo", clef: "treble", instrument: "voice", rank: 10 },
  { id: "flute", group: "orchestra", label: "Flûte", short: "Fl", clef: "treble", instrument: "flute", rank: 60 },
  { id: "oboe", group: "orchestra", label: "Hautbois", short: "Hb", clef: "treble", instrument: "flute", rank: 61 },
  { id: "clarinet", group: "orchestra", label: "Clarinette", short: "Cl", clef: "treble", instrument: "flute", rank: 62 },
  { id: "bassoon", group: "orchestra", label: "Basson", short: "Bn", clef: "bass", instrument: "flute", rank: 63 },
  { id: "horn", group: "orchestra", label: "Cor", short: "Cor", clef: "treble", instrument: "organ", rank: 70 },
  { id: "trumpet", group: "orchestra", label: "Trompette", short: "Tp", clef: "treble", instrument: "organ", rank: 71 },
  { id: "trombone", group: "orchestra", label: "Trombone", short: "Tb", clef: "bass", instrument: "organ", rank: 72 },
  { id: "tuba", group: "orchestra", label: "Tuba", short: "Tu", clef: "bass", instrument: "organ", rank: 73 },
  { id: "timpani", group: "orchestra", label: "Timbales", short: "Timb", clef: "percussion", instrument: "percussion", rank: 80 },
  { id: "violin", group: "orchestra", label: "Violon", short: "Vln", clef: "treble", instrument: "violin", rank: 90 },
  { id: "viola", group: "orchestra", label: "Violon alto", short: "Alt", clef: "alto", instrument: "violin", rank: 91 },
  { id: "cello", group: "orchestra", label: "Violoncelle", short: "Vc", clef: "bass", instrument: "violin", rank: 92 },
  { id: "contrabass", group: "orchestra", label: "Contrebasse", short: "Cb", clef: "bass", instrument: "violin", rank: 93 },
  { id: "piano", group: "accompaniment", label: "Piano", short: "Pno", instrument: "piano", rank: 110, staves: [{ clef: "treble", short: "Pno" }, { clef: "bass", short: "Pno" }] },
  { id: "organ", group: "accompaniment", label: "Orgue", short: "Org", instrument: "organ", rank: 111, staves: [{ clef: "treble", short: "Org" }, { clef: "bass", short: "Org" }] },
  { id: "harp", group: "accompaniment", label: "Harpe", short: "Hp", instrument: "piano", rank: 112, staves: [{ clef: "treble", short: "Hp" }, { clef: "bass", short: "Hp" }] },
  { id: "guitar", group: "accompaniment", label: "Guitare", short: "Gtr", clef: "treble", instrument: "guitar", rank: 120 },
];

const STEP_SEMI = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
const ACC_SEMI = { "#": 1, "##": 2, b: -1, bb: -2, n: 0 };
const CLEF_SHIFT = { treble: 0, bass: 6, alto: 3, tenor: 4, percussion: 0 };

export function measureUnits(timeSignature) {
  const [count, denom] = String(timeSignature).split("/").map(Number);
  if (!count || !denom || !Number.isFinite(count) || !Number.isFinite(denom)) {
    throw new Error(`Mesure invalide : ${timeSignature}`);
  }
  return count * ((QUARTER * 4) / denom);
}

export function eventUnits(event, tuplet) {
  const base = DURATION_UNITS[event.duration];
  if (!base) throw new Error(`Durée invalide : ${event.duration}`);
  let units = base;
  if (event.dots === 1) units = (units * 3) / 2;
  else if (event.dots >= 2) units = (units * 7) / 4;
  if (tuplet && event.tupletGroup) units = (units * 2) / 3;
  return units;
}

export function beatUnits(timeSignature) {
  const [count, denom] = String(timeSignature).split("/").map(Number);
  if (denom === 8 && count % 3 === 0) return QUARTER * 1.5;
  return (QUARTER * 4) / denom;
}

export function signatureMap(keySignature) {
  const count = KEY_ACCIDENTALS[keySignature];
  if (count === undefined) throw new Error(`Armure inconnue : ${keySignature}`);
  const map = {};
  const order = count > 0 ? SHARP_ORDER : FLAT_ORDER;
  const acc = count > 0 ? "#" : "b";
  for (let i = 0; i < Math.abs(count); i += 1) map[order[i]] = acc;
  return map;
}

export function midiOf(pitch, keySignature = "C") {
  let accidental = pitch.accidental || null;
  if (!accidental) accidental = signatureMap(keySignature)[pitch.step] || null;
  if (accidental === "n") accidental = null;
  const semi = STEP_SEMI[pitch.step] + (accidental ? ACC_SEMI[accidental] : 0);
  return (pitch.octave + 1) * 12 + semi;
}

export function frequencyOf(midi) {
  return 440 * 2 ** ((midi - 69) / 12);
}

export function vexKey(pitch) {
  const acc = pitch.accidental || "";
  return `${pitch.step}${acc}/${pitch.octave}`;
}

export function stepPitch(pitch, delta) {
  let index = STEPS.indexOf(pitch.step);
  let octave = pitch.octave;
  index += delta;
  while (index > 6) {
    index -= 7;
    octave += 1;
  }
  while (index < 0) {
    index += 7;
    octave -= 1;
  }
  octave = Math.min(7, Math.max(1, octave));
  return { step: STEPS[index], octave, accidental: null };
}

/** Ligne de note VexFlow (do4 en clé de sol = 0, vers le haut). */
export function noteLine(pitch, clef) {
  const shift = CLEF_SHIFT[clef] ?? 0;
  const index = STEPS.indexOf(pitch.step);
  return ((pitch.octave * 7 - 28 + index) / 2) + shift;
}

export function pitchFromNoteLine(line, clef) {
  const shift = CLEF_SHIFT[clef] ?? 0;
  const diatonic = Math.round((line - shift) * 2);
  let value = diatonic + 28;
  let octave = Math.floor(value / 7);
  let index = value % 7;
  if (index < 0) {
    index += 7;
    octave -= 1;
  }
  octave = Math.min(7, Math.max(1, octave));
  return { step: STEPS[index], octave, accidental: null };
}

export function keyLabel(keySignature) {
  return KEYS.find(([id]) => id === keySignature)?.[1] || keySignature;
}

export function durationLabel(duration) {
  return DURATIONS.find((item) => item.id === duration)?.label || duration;
}
