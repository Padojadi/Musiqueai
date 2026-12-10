/** Chanteurs : une voyelle du texte devient des formants, une tessiture devient une voix. */

export { pronounce, vowelOf } from "./pronounce.js";

export const SINGER_ORDER = ["melody", "solo", "soprano", "alto", "tenor", "bass"];

export const SINGERS = {
  melody: { label: "Mélodie", shift: [1, 1.02, 1.04, 1.02], rate: 5.2, cents: 13, portamento: 0.045, spread: 0, tilt: 6.2, chest: 0.12, chestHz: 680, warmth: 0.8, presence: 0.8, sine: 0.32, body: 0.22, shine: 0.55, breath: 0.003, warmHz: 980, rolloff: 4600, low: 55, high: 76 },
  solo: { label: "Soliste", shift: [1.01, 1.03, 1.05, 1.03], rate: 5.2, cents: 14, portamento: 0.042, spread: 0, tilt: 6.4, chest: 0.08, chestHz: 720, warmth: 0.4, presence: 1.1, sine: 0.3, body: 0.2, shine: 0.58, breath: 0.003, warmHz: 1040, rolloff: 4800, low: 57, high: 77 },
  soprano: { label: "Soprano", shift: [1.04, 1.07, 1.08, 1.05], rate: 5.1, cents: 12, portamento: 0.038, spread: -1, tilt: 5.6, chest: 0.04, chestHz: 900, warmth: 0.2, presence: 0.7, sine: 0.4, body: 0.16, shine: 0.48, breath: 0.002, warmHz: 1100, rolloff: 5000, low: 64, high: 78 },
  alto: { label: "Alto", shift: [0.97, 0.99, 1.01, 1], rate: 5, cents: 12, portamento: 0.048, spread: 1, tilt: 5.8, chest: 0.22, chestHz: 520, warmth: 1.6, presence: 0.4, sine: 0.3, body: 0.26, shine: 0.46, breath: 0.003, warmHz: 860, rolloff: 4000, low: 58, high: 71 },
  tenor: { label: "Tenor", shift: [0.96, 0.98, 1, 0.98], rate: 5.1, cents: 13, portamento: 0.05, spread: -1, tilt: 6.6, chest: 0.28, chestHz: 420, warmth: 1.5, presence: 0.35, sine: 0.26, body: 0.24, shine: 0.44, breath: 0.003, warmHz: 920, rolloff: 3800, low: 48, high: 69 },
  bass: { label: "Bass", shift: [0.9, 0.94, 0.97, 0.96], rate: 4.8, cents: 11, portamento: 0.055, spread: 1, tilt: 5.4, chest: 0.4, chestHz: 230, warmth: 2.2, presence: 0, sine: 0.28, body: 0.28, shine: 0.36, breath: 0.002, warmHz: 720, rolloff: 3200, low: 38, high: 55 },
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
