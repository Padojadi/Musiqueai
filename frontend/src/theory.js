/** Rythme, hauteurs et armures, en unités entières (noire = 96). */

import { SINGERS } from "./voice.js";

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

/** Notes carrées. La psalmodie est libre : elle tient autant de syllabes qu'on lui écrit. */
export const NEUMES = [
  { id: "punctum", label: "■", title: "Punctum, note carrée", notes: 1 },
  { id: "virga", label: "↑", title: "Virga, note carrée avec hampe", notes: 1 },
  { id: "podatus", label: "Pd", title: "Podatus : la note grave, puis l'aiguë", notes: 2 },
  { id: "clivis", label: "Cv", title: "Clivis : la note aiguë, puis la grave", notes: 2 },
  { id: "torculus", label: "Tr", title: "Torculus : grave, aiguë, grave", notes: 3 },
  { id: "porrectus", label: "Pr", title: "Porrectus : aiguë, grave, aiguë", notes: 3 },
  { id: "climacus", label: "◆", title: "Climacus : note carrée, puis des losanges", notes: 3 },
  { id: "scandicus", label: "Sc", title: "Scandicus : trois notes montantes", notes: 3 },
  { id: "quilisma", label: "~", title: "Quilisma", notes: 1 },
  { id: "psalm", label: "Ps", title: "Note de psalmodie, notation libre", notes: 1, free: true },
];

/** Nombre de syllabes tenues par une note de psalmodie. Les autres notes restent à une pulsation. */
export function chantHold(event) {
  if (event?.neume !== "psalm") return 1;
  const words = String(event.lyric || "").trim().split(/\s+/).filter(Boolean);
  return Math.max(1, words.length);
}

/** Découpe un neume en sons successifs. Un accord ordinaire reste simultané. */
export function chantMoments(event, when, length) {
  const pitches = event?.pitches || [];
  if (!event?.neume) {
    return pitches.map((pitch, index) => ({ pitch, index, when, length, lyric: true }));
  }
  const total = length * chantHold(event);
  if (pitches.length <= 1) {
    return pitches.map((pitch, index) => ({ pitch, index, when, length: total, lyric: true }));
  }
  const slice = total / pitches.length;
  return pitches.map((pitch, index) => ({
    pitch,
    index,
    when: when + slice * index,
    length: slice,
    lyric: index === 0,
  }));
}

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
  ...Object.entries(SINGERS).map(([id, singer]) => ({ id, label: singer.label, group: "singers", program: 53, timbre: id })),
  { id: "voice", label: "Voix", group: "voice", program: 53, timbre: "voice" },
  { id: "piano", label: "Piano acoustique", group: "piano", program: 0, timbre: "piano" },
  { id: "piano-upright", label: "Piano droit", group: "piano", program: 0, timbre: "piano" },
  { id: "piano-bright", label: "Piano brillant", group: "piano", program: 1, timbre: "piano-bright" },
  { id: "piano-electric", label: "Piano électrique", group: "piano", program: 4, timbre: "piano-electric" },
  { id: "piano-honky", label: "Piano bastringue", group: "piano", program: 3, timbre: "piano-bright" },
  { id: "harpsichord", label: "Clavecin", group: "piano", program: 6, timbre: "harpsichord" },
  { id: "clavinet", label: "Clavinette", group: "piano", program: 7, timbre: "clavinet" },
  { id: "organ", label: "Orgue d'église", group: "organ", program: 19, timbre: "organ" },
  { id: "organ-principal", label: "Principal", group: "organ", program: 19, timbre: "organ" },
  { id: "organ-bourdon", label: "Bourdon", group: "organ", program: 16, timbre: "organ-soft" },
  { id: "organ-flute", label: "Flûte d'orgue", group: "organ", program: 19, timbre: "organ-flute" },
  { id: "organ-gambe", label: "Gambe", group: "organ", program: 19, timbre: "organ-string" },
  { id: "organ-celeste", label: "Voix céleste", group: "organ", program: 19, timbre: "organ-celeste" },
  { id: "organ-prestant", label: "Prestant", group: "organ", program: 19, timbre: "organ-bright" },
  { id: "organ-mixture", label: "Plein jeu", group: "organ", program: 19, timbre: "organ-bright" },
  { id: "organ-trumpet", label: "Trompette d'orgue", group: "organ", program: 19, timbre: "organ-reed" },
  { id: "organ-bassoon", label: "Basson d'orgue", group: "organ", program: 20, timbre: "organ-reed" },
  { id: "organ-oboe", label: "Hautbois d'orgue", group: "organ", program: 20, timbre: "organ-reed" },
  { id: "organ-cromorne", label: "Cromorne", group: "organ", program: 20, timbre: "organ-reed" },
  { id: "organ-clairon", label: "Clairon", group: "organ", program: 19, timbre: "organ-reed" },
  { id: "organ-voix", label: "Voix humaine", group: "organ", program: 20, timbre: "organ-voix" },
  { id: "organ-drawbar", label: "Orgue Hammond", group: "organ", program: 16, timbre: "organ" },
  { id: "organ-rock", label: "Orgue rock", group: "organ", program: 18, timbre: "organ-bright" },
  { id: "organ-reed", label: "Harmonium", group: "organ", program: 20, timbre: "organ-reed" },
  { id: "accordion", label: "Accordéon", group: "organ", program: 21, timbre: "organ-reed" },
  { id: "harmonica", label: "Harmonica", group: "organ", program: 22, timbre: "reed" },
  { id: "piccolo", label: "Piccolo", group: "wind", program: 72, timbre: "flute" },
  { id: "flute", label: "Flûte", group: "wind", program: 73, timbre: "flute" },
  { id: "recorder", label: "Flûte à bec", group: "wind", program: 74, timbre: "flute" },
  { id: "oboe", label: "Hautbois", group: "wind", program: 68, timbre: "reed" },
  { id: "english-horn", label: "Cor anglais", group: "wind", program: 69, timbre: "reed" },
  { id: "clarinet", label: "Clarinette", group: "wind", program: 71, timbre: "clarinet" },
  { id: "bass-clarinet", label: "Clarinette basse", group: "wind", program: 71, timbre: "clarinet" },
  { id: "bassoon", label: "Basson", group: "wind", program: 70, timbre: "reed" },
  { id: "contrabassoon", label: "Contrebasson", group: "wind", program: 70, timbre: "reed" },
  { id: "soprano-sax", label: "Saxophone soprano", group: "wind", program: 64, timbre: "sax" },
  { id: "alto-sax", label: "Saxophone alto", group: "wind", program: 65, timbre: "sax" },
  { id: "tenor-sax", label: "Saxophone ténor", group: "wind", program: 66, timbre: "sax" },
  { id: "baritone-sax", label: "Saxophone baryton", group: "wind", program: 67, timbre: "sax" },
  { id: "horn", label: "Cor", group: "wind", program: 60, timbre: "brass" },
  { id: "trumpet", label: "Trompette", group: "wind", program: 56, timbre: "brass" },
  { id: "cornet", label: "Cornet", group: "wind", program: 56, timbre: "brass" },
  { id: "trombone", label: "Trombone", group: "wind", program: 57, timbre: "brass" },
  { id: "tuba", label: "Tuba", group: "wind", program: 58, timbre: "brass" },
  { id: "violin", label: "Violon", group: "strings", program: 40, timbre: "violin" },
  { id: "viola", label: "Alto", group: "strings", program: 41, timbre: "violin" },
  { id: "cello", label: "Violoncelle", group: "strings", program: 42, timbre: "cello" },
  { id: "contrabass", label: "Contrebasse", group: "strings", program: 43, timbre: "cello" },
  { id: "pizzicato", label: "Cordes pizzicato", group: "strings", program: 45, timbre: "pizzicato" },
  { id: "string-ensemble", label: "Ensemble à cordes", group: "strings", program: 48, timbre: "violin" },
  { id: "harp", label: "Harpe", group: "strings", program: 46, timbre: "harp" },
  { id: "guitar", label: "Guitare", group: "strings", program: 25, timbre: "guitar" },
  { id: "guitar-nylon", label: "Guitare classique", group: "strings", program: 24, timbre: "guitar" },
];

export const INSTRUMENT_GROUPS = [
  ["singers", "Chanteurs"],
  ["voice", "Voix"],
  ["piano", "Piano"],
  ["organ", "Orgue"],
  ["wind", "Vents"],
  ["strings", "Cordes"],
];

/** Instrument entendu. Le choix d'écoute l'emporte, sauf pour une percussion. */
export function heardInstrument(score, stave = {}) {
  const written = stave.instrument || score?.instrument || "piano";
  if (stave.clef === "percussion" || written === "percussion") return "percussion";
  if (score?.playbackInstrument) return score.playbackInstrument;
  return written;
}

/** Voix, solo, orchestration et accompagnement. `rank` fixe l'ordre vertical. */
export const PART_GROUPS = [
  ["choir", "Chœur"],
  ["solo", "Soliste"],
  ["orchestra", "Orchestration"],
  ["accompaniment", "Accompagnement"],
];

export const PARTS = [
  { id: "soprano", group: "choir", label: "Soprano", short: "Sop", clef: "treble", instrument: "soprano", rank: 20 },
  { id: "alto", group: "choir", label: "Alto", short: "Alt", clef: "treble", instrument: "alto", rank: 30 },
  { id: "women", group: "choir", label: "Voix de femmes", short: "Femmes", clef: "treble", instrument: "soprano", rank: 22 },
  { id: "tenor", group: "choir", label: "Tenor", short: "Ten", clef: "bass", instrument: "tenor", rank: 40 },
  { id: "bass-voice", group: "choir", label: "Basse", short: "Bas", clef: "bass", instrument: "bass", rank: 50 },
  { id: "men", group: "choir", label: "Voix d'hommes", short: "Hommes", clef: "bass", instrument: "tenor", rank: 48 },
  { id: "solo", group: "solo", label: "Soliste", short: "Sol", clef: "treble", instrument: "solo", rank: 10 },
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
  { id: "viola", group: "orchestra", label: "Violon alto", short: "Vla", clef: "alto", instrument: "violin", rank: 91 },
  { id: "cello", group: "orchestra", label: "Violoncelle", short: "Vc", clef: "bass", instrument: "violin", rank: 92 },
  { id: "contrabass", group: "orchestra", label: "Contrebasse", short: "Cb", clef: "bass", instrument: "violin", rank: 93 },
  { id: "piano", group: "accompaniment", label: "Piano", short: "Pno", instrument: "piano", rank: 110, staves: [{ clef: "treble", short: "Pno" }, { clef: "bass", short: "Pno" }] },
  { id: "organ", group: "accompaniment", label: "Orgue", short: "Org", instrument: "organ", rank: 111, staves: [{ clef: "treble", short: "Org" }, { clef: "bass", short: "Org" }] },
  { id: "harp", group: "accompaniment", label: "Harpe", short: "Hp", instrument: "piano", rank: 112, staves: [{ clef: "treble", short: "Hp" }, { clef: "bass", short: "Hp" }] },
  { id: "guitar", group: "accompaniment", label: "Guitare", short: "Gtr", clef: "treble", instrument: "guitar", rank: 120 },
];

const ORCHESTRA_PARTS = ["flute", "oboe", "clarinet", "bassoon", "horn", "trumpet", "trombone", "tuba", "timpani", "violin", "viola", "cello", "contrabass"];
const ACCOMPANIMENT_PARTS = ["piano", "organ", "harp", "guitar"];

/** Portées ajoutées ensemble : un groupe de chœur, une famille d'instruments, ou toutes. */
export const STAFF_GROUPS = [
  { id: "choir", label: "Quatre voix", parts: ["soprano", "alto", "tenor", "bass-voice"], choir: true },
  { id: "women", label: "Femmes : soprano et alto", parts: ["soprano", "alto"], choir: true },
  { id: "men", label: "Hommes : ténor et basse", parts: ["tenor", "bass-voice"], choir: true },
  { id: "choir-next", label: "Autre chœur", parts: ["soprano", "alto", "tenor", "bass-voice"], choir: true, always: true },
  { id: "strings", label: "Cordes", parts: ["violin", "viola", "cello", "contrabass"] },
  { id: "winds", label: "Vents", parts: ["flute", "oboe", "clarinet", "bassoon"] },
  { id: "brass", label: "Cuivres", parts: ["horn", "trumpet", "trombone", "tuba"] },
  { id: "accompaniment", label: "Accompagnement", parts: ACCOMPANIMENT_PARTS },
  { id: "instruments", label: "Tous les instruments", parts: [...ORCHESTRA_PARTS, ...ACCOMPANIMENT_PARTS] },
  { id: "all", label: "Chœur et instruments", parts: ["solo", "soprano", "alto", "tenor", "bass-voice", ...ORCHESTRA_PARTS, ...ACCOMPANIMENT_PARTS], ensemble: true },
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
  const acc = pitch.accidental && pitch.accidental !== "n" ? pitch.accidental : "";
  return `${pitch.step}${acc}/${pitch.octave}`;
}

/** Octave qui rapproche le plus la nouvelle note de la note précédente. */
export function closestPitch(step, accidental, anchor, keySignature = "C") {
  const mark = accidental || null;
  const octave = anchor?.octave || 4;
  if (!anchor?.step) return { step, octave, accidental: mark };
  let best = null;
  let bestDistance = Infinity;
  for (let candidateOctave = 1; candidateOctave <= 7; candidateOctave += 1) {
    const candidate = { step, octave: candidateOctave, accidental: mark };
    const distance = Math.abs(midiOf(candidate, keySignature) - midiOf(anchor, keySignature));
    const gap = Math.abs(candidateOctave - anchor.octave);
    const bestGap = best ? Math.abs(best.octave - anchor.octave) : Infinity;
    if (distance < bestDistance || (distance === bestDistance && gap < bestGap)) {
      bestDistance = distance;
      best = candidate;
    }
  }
  return best;
}

const SEMI_SPELL = [
  ["c", null], ["c", "#"], ["d", null], ["d", "#"], ["e", null], ["f", null],
  ["f", "#"], ["g", null], ["g", "#"], ["a", null], ["a", "#"], ["b", null],
];

/** Monte ou descend d'un demi-ton, y compris hors de l'armure. */
export function stepSemitone(pitch, delta, keySignature = "C") {
  const midi = Math.max(24, Math.min(96, midiOf(pitch, keySignature) + (delta < 0 ? -1 : 1)));
  const octave = Math.floor(midi / 12) - 1;
  const [step, sharp] = SEMI_SPELL[midi % 12];
  const inKey = signatureMap(keySignature)[step] || null;
  if (!sharp) return { step, octave, accidental: inKey ? "n" : null };
  if (inKey === "#") return { step, octave, accidental: null };
  return { step, octave, accidental: "#" };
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
