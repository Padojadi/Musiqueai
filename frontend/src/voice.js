/** Chanteurs : une voyelle du texte devient des formants, une tessiture devient une voix. */

export const SINGERS = {
  melody: { label: "Mélodie", shift: [1.04, 1.06, 1.02], rate: 5.2, cents: 22, portamento: 0.09, breath: 0.05, brightness: 1500, chorus: 7 },
  solo: { label: "Solo", shift: [1.08, 1.12, 1.05], rate: 5.5, cents: 28, portamento: 0.12, breath: 0.045, brightness: 1700, chorus: 5 },
  soprano: { label: "Soprano", shift: [1.16, 1.2, 1.08], rate: 5.4, cents: 18, portamento: 0.07, breath: 0.04, brightness: 1900, chorus: 0 },
  alto: { label: "Alto", shift: [0.94, 0.96, 0.95], rate: 4.9, cents: 16, portamento: 0.07, breath: 0.045, brightness: 1300, chorus: 0 },
  tenor: { label: "Ténor", shift: [0.8, 0.84, 0.82], rate: 4.8, cents: 18, portamento: 0.08, breath: 0.045, brightness: 1100, chorus: 0 },
  bass: { label: "Basse", shift: [0.66, 0.72, 0.74], rate: 4.3, cents: 14, portamento: 0.09, breath: 0.055, brightness: 850, chorus: 0 },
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
};

const VOWEL = /(ou|on|om|an|am|en|em|ain|ein|yn|un|um|in|im|eu|œu|œ|oi|ai|ei|au|eau|[aàâeéèêëiïîoôuùûüy])/i;

const VOWEL_NAME = {
  a: "a", à: "a", â: "a",
  e: "e", é: "e", è: "e", ê: "e", ë: "e", ai: "e", ei: "e",
  i: "i", ï: "i", î: "i", y: "i",
  o: "o", ô: "o", au: "o", eau: "o",
  ou: "ou",
  u: "u", ù: "u", û: "u", ü: "u",
  eu: "eu", œ: "eu", œu: "eu",
  an: "an", am: "an", en: "an", em: "an",
  on: "on", om: "on",
  in: "in", im: "in", ain: "in", ein: "in", yn: "in", un: "in", um: "in",
  oi: "a",
};

export function vowelOf(lyric) {
  const text = String(lyric || "").normalize("NFC").toLowerCase();
  const found = text.match(VOWEL);
  if (!found) return "a";
  return VOWEL_NAME[found[1]] || "a";
}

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
