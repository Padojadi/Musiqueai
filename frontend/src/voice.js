/** Chanteurs : une voyelle du texte devient des formants, une tessiture devient une voix. */

export { pronounce, vowelOf } from "./pronounce.js";

export const SINGER_ORDER = ["melody", "solo", "soprano", "alto", "tenor", "bass"];

export const SINGERS = {
  // La mélodie reprend le timbre des femmes de « Soleil de notre matin », une seule voix.
  melody: { label: "Mélodie", shift: [0.88, 1.02, 1.12, 1.16], rate: 0, cents: 0, portamento: 0.02, spread: 0, tilt: 7, chest: 0.08, chestHz: 700, warmth: 0.32, presence: 1.15, sine: 0.4, body: 0.2, shine: 0.48, breath: 0.0012, warmHz: 980, rolloff: 5200, low: 55, high: 79, section: 1 },
  solo: { label: "Soliste", shift: [0.9, 1.04, 1.14, 1.18], rate: 0, cents: 0, portamento: 0.02, spread: 0, tilt: 6.6, chest: 0.06, chestHz: 740, warmth: 0.3, presence: 1.2, sine: 0.34, body: 0.18, shine: 0.55, breath: 0.0012, warmHz: 1040, rolloff: 5400, low: 52, high: 79, section: 1 },
  // Chœur de « Soleil de notre matin », voix sans instruments.
  // Femmes aiguës : autour de do5, du mi bémol 4 au fa dièse 5, formants vers 700, 1220 et 2910 Hz.
  soprano: { label: "Soprano", shift: [0.88, 1.02, 1.12, 1.16], rate: 0, cents: 0, portamento: 0.02, spread: 0, tilt: 7, chest: 0.08, chestHz: 700, warmth: 0.28, presence: 1.15, sine: 0.42, body: 0.2, shine: 0.5, breath: 0.0012, warmHz: 980, rolloff: 5300, low: 63, high: 78, section: 1 },
  // Femmes plus graves du même chœur : autour de fa4, du si bémol 3 au ré5, formants vers 670, 1150 et 2760 Hz.
  alto: { label: "Alto", shift: [0.84, 0.96, 1.06, 1.1], rate: 0, cents: 0, portamento: 0.02, spread: 0, tilt: 6.6, chest: 0.14, chestHz: 560, warmth: 0.55, presence: 0.9, sine: 0.5, body: 0.3, shine: 0.36, breath: 0.0014, warmHz: 820, rolloff: 4500, low: 58, high: 74, section: 1 },
  // Hommes du chœur : du si bémol 3 au mi bémol 4 dans l'enregistrement, formants vers 620, 1030 et 2550 Hz.
  // Le ténor garde l'étendue écrite, du do3 au mi5.
  tenor: { label: "Tenor", shift: [0.78, 0.86, 0.98, 1.06], rate: 0, cents: 0, portamento: 0.02, spread: 0, tilt: 6.2, chest: 0.2, chestHz: 460, warmth: 0.74, presence: 0.7, sine: 0.5, body: 0.34, shine: 0.32, breath: 0.0014, warmHz: 660, rolloff: 3900, low: 48, high: 76, section: 1 },
  // Hommes graves : fondamentale vers mi bémol 3, formants vers 560, 940 et 2340 Hz. Octave écrite, du mi2 au sol4.
  bass: { label: "Basse", shift: [0.7, 0.78, 0.9, 1], rate: 0, cents: 0, portamento: 0.02, spread: 0, tilt: 5.8, chest: 0.28, chestHz: 340, warmth: 0.92, presence: 0.48, sine: 0.58, body: 0.42, shine: 0.26, breath: 0.0014, warmHz: 500, rolloff: 3100, low: 40, high: 67, section: 1 },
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
