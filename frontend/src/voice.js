/** Chanteurs : une voyelle du texte devient des formants, une tessiture devient une voix. */

export { pronounce, vowelOf } from "./pronounce.js";

export const SINGER_ORDER = ["melody", "solo", "soprano", "alto", "tenor", "bass"];

export const SINGERS = {
  melody: { label: "Mélodie", shift: [1, 1.02, 1.04, 1.02], rate: 5.1, cents: 9, portamento: 0.04, spread: 0, tilt: 6.4, chest: 0.7, chestHz: 630, warmth: 0.4, presence: 1.1, sine: 0.5, body: 0.12, shine: 0.22, breath: 0.002, warmHz: 680, rolloff: 4000, vowel: 0.85, low: 55, high: 76 },
  solo: { label: "Solo", shift: [1.01, 1.03, 1.05, 1.03], rate: 5.2, cents: 10, portamento: 0.04, spread: 0, tilt: 6.6, chest: 0.65, chestHz: 640, warmth: 0.3, presence: 1.5, sine: 0.48, body: 0.12, shine: 0.26, breath: 0.002, warmHz: 700, rolloff: 4200, vowel: 0.9, low: 57, high: 77 },
  soprano: { label: "Soprano", shift: [1.05, 1.08, 1.1, 1.06], rate: 5, cents: 8, portamento: 0.036, spread: -2, tilt: 6, chest: 0, chestHz: 1000, warmth: 0, presence: 1.5, sine: 0.56, body: 0.08, shine: 0.22, breath: 0.002, warmHz: 600, rolloff: 4800, vowel: 1, low: 64, high: 78 },
  alto: { label: "Alto", shift: [0.98, 1, 1.02, 1], rate: 4.8, cents: 9, portamento: 0.042, spread: 2, tilt: 6.2, chest: 0, chestHz: 780, warmth: 1.2, presence: 0.5, sine: 0.56, body: 0.12, shine: 0.22, breath: 0.003, warmHz: 680, rolloff: 3400, vowel: 0.9, low: 59, high: 70 },
  tenor: { label: "Ténor", shift: [0.78, 0.88, 0.96, 0.94], rate: 4.9, cents: 10, portamento: 0.046, spread: -2, tilt: 6.8, chest: 0.22, chestHz: 520, warmth: 1.6, presence: 0.4, sine: 0.4, body: 0.18, shine: 0.24, breath: 0.003, warmHz: 660, rolloff: 3200, vowel: 0.9, low: 48, high: 69 },
  bass: { label: "Basse", shift: [0.52, 0.66, 0.78, 0.82], rate: 4.6, cents: 7, portamento: 0.05, spread: 2, tilt: 6, chest: 1, chestHz: 240, chestQ: 1.3, warmth: 2.2, presence: 0, sine: 0.22, body: 0.18, shine: 0.04, breath: 0.001, warmHz: 280, rolloff: 520, vowel: 0.18, low: 38, high: 52 },
};

const FORMANTS = {
  a: [[800, 6, 1], [1200, 8, 0.62], [2600, 7, 0.28], [3400, 6, 0.12]],
  e: [[400, 7, 0.7], [2000, 9, 0.85], [2800, 7, 0.32], [3600, 6, 0.12]],
  i: [[280, 8, 0.55], [2300, 10, 0.9], [3100, 8, 0.35], [3800, 6, 0.12]],
  o: [[460, 7, 1], [820, 8, 0.55], [2500, 6, 0.22], [3300, 5, 0.1]],
  ou: [[320, 8, 1], [780, 8, 0.4], [2300, 6, 0.16], [3200, 5, 0.08]],
  u: [[300, 8, 0.7], [1750, 9, 0.55], [2300, 7, 0.22], [3300, 6, 0.1]],
  eu: [[420, 7, 0.85], [1450, 8, 0.5], [2400, 6, 0.22], [3300, 5, 0.1]],
  an: [[620, 6, 1], [1050, 7, 0.45], [2500, 6, 0.2], [3400, 5, 0.08]],
  on: [[500, 6, 1], [920, 7, 0.4], [2400, 6, 0.18], [3300, 5, 0.08]],
  in: [[380, 7, 0.75], [1650, 8, 0.55], [2600, 6, 0.22], [3400, 5, 0.1]],
  y: [[300, 8, 0.7], [1750, 9, 0.55], [2300, 7, 0.22], [3300, 6, 0.1]],
};

export function formantsOf(vowel, singer) {
  const rows = FORMANTS[vowel] || FORMANTS.a;
  return rows.map(([hz, q, amount], index) => [
    Math.max(90, Math.min(4200, hz * (singer.shift[Math.min(index, singer.shift.length - 1)] || 1))),
    q,
    amount,
  ]);
}

export function consonantOf(lyric) {
  const word = String(lyric || "").normalize("NFC").toLowerCase();
  if (/^\s*(ch|sh)/.test(word)) return "fricative";
  const letter = word.trim().charAt(0);
  if ("sfp".includes(letter)) return "fricative";
  if ("tkbdg".includes(letter)) return "plosive";
  return null;
}

/** Voix écrite de la portée. Le second plan d'une portée réunie prend l'autre tessiture. */
export function singerIdFor(stave = {}, voice = 1) {
  if (stave.part === "women") return voice === 2 ? "alto" : "soprano";
  if (stave.part === "men") return voice === 2 ? "bass" : "tenor";
  const byPart = {
    soprano: "soprano",
    alto: "alto",
    tenor: "tenor",
    "bass-voice": "bass",
    solo: "solo",
    melody: "melody",
  };
  if (byPart[stave.part]) return byPart[stave.part];
  if (SINGERS[stave.instrument]) return stave.instrument;
  if (stave.instrument === "voice") return "melody";
  return null;
}

export function placePitch(freq, singerId) {
  const singer = SINGERS[singerId] || SINGERS.melody;
  let midi = Math.round(69 + 12 * Math.log2(Math.max(1, freq) / 440));
  while (midi > singer.high) midi -= 12;
  while (midi < singer.low) midi += 12;
  return 440 * 2 ** ((midi - 69) / 12);
}

function explicitSingers(score) {
  const chosen = (score?.singers || []).filter((id) => SINGERS[id]);
  if (chosen.length) return SINGER_ORDER.filter((id) => chosen.includes(id));
  if (SINGERS[score?.playbackInstrument]) return [score.playbackInstrument];
  return [];
}

function pitchedStaves(score) {
  return (score?.staves || []).filter((stave) => stave.clef !== "percussion" && stave.instrument !== "percussion");
}

export function voiceCarrier(stave = {}) {
  return Boolean(singerIdFor(stave) || stave.instrument === "voice");
}

function sungWords(event) {
  return [event?.lyric, ...(event?.verses || [])].some((text) => {
    const value = String(text || "").trim();
    return value && !/^[-–—_]+$/.test(value);
  });
}

/** Chanteurs qui disent cette note. La langue choisie fait chanter le texte. */
export function activeSingers(score, stave = {}, event = {}) {
  if (stave.clef === "percussion" || stave.instrument === "percussion") return [];
  const words = sungWords(event);
  const chosen = explicitSingers(score);
  if (chosen.length) {
    const carriers = pitchedStaves(score).some(voiceCarrier);
    if (!carriers || voiceCarrier(stave) || words) return chosen;
    return [];
  }
  if (score?.language && words) return [singerIdFor(stave, event.voice || 1) || "melody"];
  const playback = score?.playbackInstrument || "";
  if (playback && !SINGERS[playback]) return [];
  const natural = singerIdFor(stave, event.voice || 1);
  if (natural) return [natural];
  if (words) return ["melody"];
  return [];
}

/** Instrument joué en plus des chanteurs. Une portée vocale ne se double pas d'un piano. */
export function playedInstrument(score, stave = {}) {
  if (stave.clef === "percussion" || stave.instrument === "percussion") return "percussion";
  const playback = score?.playbackInstrument || "";
  if (playback && !SINGERS[playback]) return playback;
  if (voiceCarrier(stave)) return null;
  return stave.instrument || score?.instrument || "piano";
}
