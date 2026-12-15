/** Chanteurs : une voyelle du texte devient des formants, une tessiture devient une voix. */

export { pronounce, vowelOf } from "./pronounce.js";

export const SINGER_ORDER = ["melody", "solo", "soprano", "alto", "tenor", "bass"];

export const SINGERS = {
  melody: { label: "Mélodie", shift: [1.03, 1.06, 1.08, 1.05], rate: 0, cents: 0, portamento: 0.02, spread: 0, tilt: 6.2, chest: 0.1, chestHz: 680, warmth: 0.6, presence: 0.85, sine: 0.32, body: 0.22, shine: 0.52, breath: 0.002, warmHz: 980, rolloff: 4500, low: 55, high: 79 },
  solo: { label: "Soliste", shift: [1.04, 1.08, 1.1, 1.06], rate: 0, cents: 0, portamento: 0.02, spread: 0, tilt: 6.4, chest: 0.06, chestHz: 740, warmth: 0.35, presence: 1, sine: 0.3, body: 0.18, shine: 0.56, breath: 0.002, warmHz: 1080, rolloff: 4700, low: 52, high: 79 },
  // Timbre et tessiture mesurés sur le soprano de « Soleil de notre matin » :
  // voix centrée sur do5, du mi bémol 4 au fa dièse 5, formants vers 700, 1260 et 2940 Hz.
  // Le soprano et l'alto chantent cette voix.
  soprano: { label: "Soprano", shift: [0.88, 1.05, 1.13, 1.18], rate: 0, cents: 0, portamento: 0.02, spread: 0, tilt: 7, chest: 0.1, chestHz: 620, warmth: 0.4, presence: 1, sine: 0.48, body: 0.24, shine: 0.36, breath: 0.0018, warmHz: 900, rolloff: 5100, low: 63, high: 78 },
  alto: { label: "Alto", shift: [0.88, 1.05, 1.13, 1.18], rate: 0, cents: 0, portamento: 0.02, spread: 0, tilt: 7, chest: 0.1, chestHz: 620, warmth: 0.4, presence: 1, sine: 0.48, body: 0.24, shine: 0.36, breath: 0.0018, warmHz: 900, rolloff: 5100, low: 63, high: 78 },
  // Timbre mesuré sur la voix principale, formants vers 620, 1210 et 2810 Hz.
  // Le ténor chante du do3 au mi5. La basse garde ce timbre, dans l'octave écrite : du mi2 au sol4.
  tenor: { label: "Tenor", shift: [0.78, 1.01, 1.08, 1.2], rate: 0, cents: 0, portamento: 0.02, spread: 0, tilt: 6.2, chest: 0.16, chestHz: 500, warmth: 0.7, presence: 0.55, sine: 0.52, body: 0.28, shine: 0.28, breath: 0.002, warmHz: 720, rolloff: 4200, low: 48, high: 76 },
  bass: { label: "Basse", shift: [0.78, 1.01, 1.08, 1.2], rate: 0, cents: 0, portamento: 0.02, spread: 0, tilt: 6.2, chest: 0.16, chestHz: 500, warmth: 0.7, presence: 0.55, sine: 0.52, body: 0.28, shine: 0.28, breath: 0.002, warmHz: 720, rolloff: 4200, low: 40, high: 67 },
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

const VOICE_MARKS = [
  ["soprano", "soprano"],
  ["sop", "soprano"],
  ["alto", "alto"],
  ["alt", "alto"],
  ["tenor", "tenor"],
  ["ten", "tenor"],
  ["basse", "bass"],
  ["bass", "bass"],
  ["bas", "bass"],
  ["soliste", "solo"],
  ["solo", "solo"],
  ["sol", "solo"],
  ["melodie", "melody"],
  ["melody", "melody"],
  ["mel", "melody"],
];

function foldMark(value) {
  return String(value || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim().replace(/[^a-z].*$/, "");
}

/** Le préfixe écrit devant la portée : Sop, Alt, Ten, Bas ou Sol. */
function markedSinger(stave = {}) {
  for (const raw of [stave.short, stave.name]) {
    const source = foldMark(raw);
    if (!source) continue;
    for (const [prefix, id] of VOICE_MARKS) {
      if (source.startsWith(prefix)) return id;
    }
  }
  return null;
}

/** Voix écrite de la portée. Le second plan d'une portée réunie prend l'autre tessiture.
 *  Un instrument grave nommé Basse reste un instrument : il n'est pas chanté une octave plus haut. */
export function singerIdFor(stave = {}, voice = 1) {
  if (stave.clef === "percussion" || stave.instrument === "percussion") return null;
  if (stave.part === "women") return voice === 2 ? "alto" : "soprano";
  if (stave.part === "men") return voice === 2 ? "bass" : "tenor";
  const byPart = {
    soprano: "soprano",
    alto: "alto",
    tenor: "tenor",
    "bass-voice": "bass",
    bass: "bass",
    solo: "solo",
    melody: "melody",
  };
  if (byPart[stave.part]) return byPart[stave.part];
  if (SINGERS[stave.instrument]) return stave.instrument;
  if (stave.instrument === "voice") return markedSinger(stave) || "melody";
  if (stave.instrument) return null;
  return markedSinger(stave);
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

export function voiceCarrier(stave = {}) {
  return Boolean(singerIdFor(stave) || stave.instrument === "voice");
}

function sungWords(event) {
  return [event?.lyric, ...(event?.verses || [])].some((text) => {
    const value = String(text || "").trim();
    return value && !/^[-–—_]+$/.test(value);
  });
}

/** Le soliste femme chante avec la voix soprano, le soliste homme avec la voix tenor. */
export function voiceProfile(score, singerId) {
  if (singerId !== "solo") return singerId;
  return score?.soloGender === "m" ? "tenor" : "soprano";
}

/** Chanteurs qui disent cette note. Une voix choisie ne chante que sa portée, et seulement si elle n'est pas muette. */
export function activeSingers(score, stave = {}, event = {}) {
  if (stave.clef === "percussion" || stave.instrument === "percussion") return [];
  const own = singerIdFor(stave, event.voice || 1);
  const chosen = explicitSingers(score);
  if (chosen.length) {
    if (!own || !chosen.includes(own) || singerGain(score, own) <= 0.001) return [];
    return [own];
  }
  if (score?.language && sungWords(event)) return [own || "melody"];
  const playback = score?.playbackInstrument || "";
  if (playback && !SINGERS[playback]) return [];
  if (own) return [own];
  if (sungWords(event)) return ["melody"];
  return [];
}

/** Volume propre au chanteur, de 0 à 1. Absent, il reste au niveau plein. */
export function singerGain(score, singerId) {
  const value = Number(score?.singerMix?.[singerId]);
  if (!Number.isFinite(value)) return 1;
  return Math.min(1, Math.max(0, value));
}

/** Instrument joué en plus des chanteurs. Dès qu'une voix est choisie, l'instrument se tait. */
export function playedInstrument(score, stave = {}) {
  if (score?.voicesOnly || explicitSingers(score).length) return null;
  if (stave.clef === "percussion" || stave.instrument === "percussion") return "percussion";
  const playback = score?.playbackInstrument || "";
  if (playback && !SINGERS[playback]) return playback;
  if (voiceCarrier(stave)) return null;
  return stave.instrument || score?.instrument || "piano";
}
