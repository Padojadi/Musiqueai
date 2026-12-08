/** Lecture du texte chanté, selon la langue choisie. */

import { readingOf } from "./languages.js";

const VOWEL = {
  a: "a", à: "a", á: "a", â: "a", ä: "a", ã: "a", å: "o", ā: "a", ă: "a", ą: "a",
  e: "e", è: "e", é: "e", ê: "e", ë: "e", ē: "e", ė: "e", ę: "e",
  i: "i", ì: "i", í: "i", î: "i", ï: "i", ī: "i", ı: "i",
  o: "o", ò: "o", ó: "o", ô: "o", ö: "eu", õ: "o", ō: "o",
  u: "u", ù: "u", ú: "u", û: "u", ü: "y", ū: "u",
  y: "i", ý: "i", ÿ: "i",
  æ: "e", œ: "eu", ø: "eu",
};

const CONS = {
  b: ["plosive", "b"], c: ["plosive", "k"], d: ["plosive", "d"],
  f: ["fricative", "f"], g: ["plosive", "g"], h: ["fricative", "h"],
  j: ["glide", "j"], k: ["plosive", "k"], l: ["liquid", "l"],
  m: ["nasal", "m"], n: ["nasal", "n"], p: ["plosive", "p"],
  q: ["plosive", "k"], r: ["uvular", "r"], s: ["fricative", "s"],
  t: ["plosive", "t"], v: ["fricative", "v"], w: ["glide", "w"],
  x: ["fricative", "s"], z: ["fricative", "z"],
  ç: ["fricative", "s"], ñ: ["nasal", "ny"], ß: ["fricative", "s"],
};

const DIGRAPH = [
  ["tsch", ["affricate", "ch"]],
  ["sch", ["fricative", "sh"]],
  ["tch", ["affricate", "ch"]],
  ["dge", ["affricate", "j"]],
  ["ch", ["fricative", "sh"]],
  ["sh", ["fricative", "sh"]],
  ["th", ["fricative", "th"]],
  ["ph", ["fricative", "f"]],
  ["qu", ["plosive", "k"]],
  ["ng", ["nasal", "ng"]],
  ["gn", ["nasal", "ny"]],
  ["ou", ["vowel", "ou"]],
  ["eu", ["vowel", "eu"]],
  ["au", ["vowel", "o"]],
  ["oo", ["vowel", "u"]],
  ["ee", ["vowel", "i"]],
  ["ei", ["vowel", "e"]],
  ["ai", ["vowel", "e"]],
  ["ie", ["vowel", "i"]],
];

const CYR = {
  а: "a", е: "e", ё: "o", и: "i", о: "o", у: "u", ы: "y", э: "e", ю: "u", я: "a",
  і: "i", ї: "i", є: "e", ґ: "g",
};
const CYR_C = {
  б: ["plosive", "b"], в: ["fricative", "v"], г: ["plosive", "g"], д: ["plosive", "d"],
  ж: ["fricative", "zh"], з: ["fricative", "z"], й: ["glide", "j"], к: ["plosive", "k"],
  л: ["liquid", "l"], м: ["nasal", "m"], н: ["nasal", "n"], п: ["plosive", "p"],
  р: ["liquid", "r"], с: ["fricative", "s"], т: ["plosive", "t"], ф: ["fricative", "f"],
  х: ["fricative", "h"], ц: ["affricate", "ts"], ч: ["affricate", "ch"], ш: ["fricative", "sh"],
  щ: ["fricative", "sh"],
};

const GREEK_V = { α: "a", ε: "e", η: "e", ι: "i", ο: "o", υ: "i", ω: "o" };
const GREEK_C = {
  β: ["fricative", "v"], γ: ["plosive", "g"], δ: ["fricative", "d"], ζ: ["fricative", "z"],
  θ: ["fricative", "th"], κ: ["plosive", "k"], λ: ["liquid", "l"], μ: ["nasal", "m"],
  ν: ["nasal", "n"], ξ: ["plosive", "ks"], π: ["plosive", "p"], ρ: ["liquid", "r"],
  σ: ["fricative", "s"], ς: ["fricative", "s"], τ: ["plosive", "t"], φ: ["fricative", "f"],
  χ: ["fricative", "h"], ψ: ["plosive", "ps"],
};

const HANGUL_L = ["g", "k", "n", "d", "t", "r", "m", "b", "p", "s", "s", "", "j", "j", "ch", "k", "t", "p", "h"];
const HANGUL_V = ["a", "e", "a", "e", "o", "e", "o", "e", "o", "a", "e", "e", "o", "u", "o", "e", "i", "u", "eu", "i", "i"];
const HANGUL_T = ["", "k", "k", "k", "n", "n", "n", "t", "l", "k", "m", "p", "l", "l", "p", "l", "m", "p", "p", "t", "t", "ng", "t", "t", "k", "t", "p", "h"];

const KANA = {
  あ: "a", い: "i", う: "u", え: "e", お: "o",
  か: "ka", き: "ki", く: "ku", け: "ke", こ: "ko",
  さ: "sa", し: "shi", す: "su", せ: "se", そ: "so",
  た: "ta", ち: "chi", つ: "tsu", て: "te", と: "to",
  な: "na", に: "ni", ぬ: "nu", ね: "ne", の: "no",
  は: "ha", ひ: "hi", ふ: "fu", へ: "he", ほ: "ho",
  ま: "ma", み: "mi", む: "mu", め: "me", も: "mo",
  や: "ya", ゆ: "yu", よ: "yo",
  ら: "ra", り: "ri", る: "ru", れ: "re", ろ: "ro",
  わ: "wa", を: "o", ん: "n",
  が: "ga", ぎ: "gi", ぐ: "gu", げ: "ge", ご: "go",
  ざ: "za", じ: "ji", ず: "zu", ぜ: "ze", ぞ: "zo",
  だ: "da", ぢ: "ji", づ: "zu", で: "de", ど: "do",
  ば: "ba", び: "bi", ぶ: "bu", べ: "be", ぼ: "bo",
  ぱ: "pa", ぴ: "pi", ぷ: "pu", ぺ: "pe", ぽ: "po",
};

const SMALL_KANA = { ゃ: "ya", ゅ: "yu", ょ: "yo", ぁ: "a", ぃ: "i", ぅ: "u", ぇ: "e", ぉ: "o" };

function phone(kind, id, vowel = "") {
  return vowel ? { kind, vowel } : { kind, id };
}

function scriptOf(code) {
  if (code >= 0x3040 && code <= 0x30ff) return "kana";
  if (code >= 0xac00 && code <= 0xd7a3) return "hangul";
  if (code >= 0x0400 && code <= 0x052f) return "cyrillic";
  if (code >= 0x0370 && code <= 0x03ff) return "greek";
  if (code >= 0x0600 && code <= 0x06ff || code >= 0x0750 && code <= 0x077f) return "arabic";
  if (code >= 0x0590 && code <= 0x05ff) return "hebrew";
  if (code >= 0x4e00 && code <= 0x9fff) return "han";
  if (code >= 0x0900 && code <= 0x097f) return "devanagari";
  return "latin";
}

const NASAL = [
  ["oin", "in"], ["ain", "in"], ["ein", "in"], ["aim", "in"],
  ["an", "an"], ["am", "an"], ["en", "an"], ["em", "an"],
  ["on", "on"], ["om", "on"], ["in", "in"], ["im", "in"],
  ["un", "in"], ["um", "in"], ["yn", "in"],
];

const YOD = [["eil", "e"], ["ail", "a"], ["euil", "eu"], ["ouil", "ou"]];

function closedAfter(slice, letters) {
  const after = slice[letters.length] || "";
  return !VOWEL[after] && after !== "n" && after !== "m";
}

function takeFrench(text, index, phones) {
  const slice = text.slice(index, index + 4).toLowerCase();
  if (slice.startsWith("eau")) {
    phones.push(phone("vowel", "", "o"));
    return 3;
  }
  if (slice[0] === "c" && "eiy".includes(slice[1] || "")) {
    if (slice[1] === "i" && "aou".includes(slice[2] || "")) {
      phones.push(phone("affricate", "ch"));
      return 2;
    }
    phones.push(phone("fricative", "s"));
    return 1;
  }
  if (slice[0] === "g" && "eiy".includes(slice[1] || "")) {
    phones.push(phone("affricate", "j"));
    if (slice[1] === "i" && VOWEL[slice[2]]) return 2;
    return 1;
  }
  for (const [letters, vowel] of NASAL) {
    if (slice.startsWith(letters) && closedAfter(slice, letters)) {
      phones.push(phone("vowel", "", vowel));
      return letters.length;
    }
  }
  for (const [letters, vowel] of YOD) {
    if (slice.startsWith(letters) && closedAfter(slice, letters)) {
      phones.push(phone("vowel", "", vowel));
      phones.push(phone("glide", "j"));
      return letters.length;
    }
  }
  if (slice.startsWith("oi")) {
    phones.push(phone("glide", "w"));
    phones.push(phone("vowel", "", "a"));
    return 2;
  }
  for (const [letters, sound] of DIGRAPH) {
    if (slice.startsWith(letters)) {
      phones.push(sound[0] === "vowel" ? phone("vowel", "", sound[1]) : phone(sound[0], sound[1]));
      return letters.length;
    }
  }
  const char = slice[0];
  if (char === "y" && VOWEL[slice[1]]) {
    phones.push(phone("glide", "j"));
    return 1;
  }
  if (VOWEL[char]) {
    phones.push(phone("vowel", "", VOWEL[char]));
    return 1;
  }
  if (CONS[char]) {
    phones.push(phone(CONS[char][0], CONS[char][1]));
    return 1;
  }
  return 1;
}

function pureVowel(char) {
  const mark = {
    a: "a", à: "a", á: "a", â: "a", ä: "e", ã: "an", å: "o",
    e: "e", è: "e", é: "e", ê: "e", ë: "e",
    i: "i", ì: "i", í: "i", î: "i", ï: "i",
    o: "o", ò: "o", ó: "o", ô: "o", ö: "eu", õ: "on",
    u: "u", ù: "u", ú: "u", û: "u", ü: "y",
    y: "i",
  }[char];
  return mark || "";
}

function pushPure(phones, mark) {
  if (mark === "an" || mark === "on") phones.push(phone("vowel", "", mark));
  else phones.push(phone("vowel", "", mark));
}

function takePhonetic(text, index, phones) {
  const char = text.slice(index, index + 1).toLowerCase();
  if (char === "r") {
    phones.push(phone("liquid", "r"));
    return 1;
  }
  if (char === "ñ") {
    phones.push(phone("nasal", "ny"));
    return 1;
  }
  const vowel = pureVowel(char);
  if (vowel) {
    pushPure(phones, vowel);
    return 1;
  }
  if (CONS[char]) {
    phones.push(phone(CONS[char][0], CONS[char][1]));
    return 1;
  }
  return 1;
}

function takeItalian(text, index, phones, latin) {
  const slice = text.slice(index, index + 4).toLowerCase();
  if (latin && (slice.startsWith("ae") || slice.startsWith("oe"))) {
    phones.push(phone("vowel", "", "e"));
    return 2;
  }
  if (latin && slice.startsWith("ph")) {
    phones.push(phone("fricative", "f"));
    return 2;
  }
  if (latin && slice.startsWith("th")) {
    phones.push(phone("plosive", "t"));
    return 2;
  }
  if (slice.startsWith("sc") && "ei".includes(slice[2] || "")) {
    phones.push(phone("fricative", "sh"));
    return 2;
  }
  if ((slice.startsWith("ch") || slice.startsWith("gh")) && "ei".includes(slice[2] || "")) {
    phones.push(phone("plosive", slice[0] === "c" ? "k" : "g"));
    return 2;
  }
  if (slice.startsWith("gn")) {
    phones.push(phone("nasal", "ny"));
    return 2;
  }
  if (slice.startsWith("gli")) {
    phones.push(phone("liquid", "l"));
    phones.push(phone("glide", "j"));
    return 2;
  }
  if (latin && slice.startsWith("ti") && "aeiou".includes(slice[2] || "")) {
    const before = text.slice(Math.max(0, index - 1), index).toLowerCase();
    if (!"stx".includes(before)) {
      phones.push(phone("affricate", "ts"));
      phones.push(phone("vowel", "", "i"));
      return 2;
    }
  }
  if (slice[0] === "c" && "ei".includes(slice[1] || "")) {
    phones.push(phone("affricate", "ch"));
    return 1;
  }
  if (slice[0] === "g" && "ei".includes(slice[1] || "")) {
    phones.push(phone("affricate", "j"));
    return 1;
  }
  if (slice.startsWith("qu")) {
    phones.push(phone("plosive", "k"));
    return 1;
  }
  if (slice[0] === "h") return 1;
  if (slice[0] === "r") {
    phones.push(phone("liquid", "r"));
    return 1;
  }
  const vowel = pureVowel(slice[0]);
  if (vowel) {
    pushPure(phones, vowel === "an" || vowel === "on" ? "a" : vowel);
    return 1;
  }
  if (CONS[slice[0]]) {
    phones.push(phone(CONS[slice[0]][0], CONS[slice[0]][1]));
    return 1;
  }
  return 1;
}

function takeSpanish(text, index, phones) {
  const slice = text.slice(index, index + 3).toLowerCase();
  if (slice.startsWith("ch")) {
    phones.push(phone("affricate", "ch"));
    return 2;
  }
  if (slice.startsWith("ll")) {
    phones.push(phone("glide", "j"));
    return 2;
  }
  if (slice[0] === "ñ") {
    phones.push(phone("nasal", "ny"));
    return 1;
  }
  if (slice[0] === "h") return 1;
  if (slice[0] === "j" || (slice[0] === "g" && "ei".includes(slice[1] || ""))) {
    phones.push(phone("fricative", "h"));
    return 1;
  }
  if (slice[0] === "c" && "ei".includes(slice[1] || "")) {
    phones.push(phone("fricative", "s"));
    return 1;
  }
  if (slice[0] === "z") {
    phones.push(phone("fricative", "s"));
    return 1;
  }
  if (slice.startsWith("qu")) {
    phones.push(phone("plosive", "k"));
    return 2;
  }
  if (slice[0] === "r") {
    phones.push(phone("liquid", "r"));
    return 1;
  }
  const vowel = pureVowel(slice[0]);
  if (vowel) {
    pushPure(phones, vowel === "an" || vowel === "on" ? "a" : vowel);
    return 1;
  }
  if (CONS[slice[0]]) {
    phones.push(phone(CONS[slice[0]][0], CONS[slice[0]][1]));
    return 1;
  }
  return 1;
}

function takePortuguese(text, index, phones) {
  const slice = text.slice(index, index + 3).toLowerCase();
  if (slice.startsWith("ão") || slice.startsWith("õe")) {
    phones.push(phone("vowel", "", "on"));
    return 2;
  }
  if (slice.startsWith("nh")) {
    phones.push(phone("nasal", "ny"));
    return 2;
  }
  if (slice.startsWith("lh")) {
    phones.push(phone("liquid", "l"));
    phones.push(phone("glide", "j"));
    return 2;
  }
  if (slice[0] === "h") return 1;
  if (slice[0] === "c" && "ei".includes(slice[1] || "")) {
    phones.push(phone("fricative", "s"));
    return 1;
  }
  if (slice[0] === "g" && "ei".includes(slice[1] || "")) {
    phones.push(phone("affricate", "j"));
    return 1;
  }
  if (slice[0] === "r") {
    const start = index === 0 || !/\p{L}/u.test(text[index - 1] || "");
    phones.push(phone(start ? "uvular" : "liquid", "r"));
    return 1;
  }
  const vowel = pureVowel(slice[0]);
  if (vowel) {
    pushPure(phones, vowel);
    return 1;
  }
  if (CONS[slice[0]]) {
    phones.push(phone(CONS[slice[0]][0], CONS[slice[0]][1]));
    return 1;
  }
  return 1;
}

function takeGerman(text, index, phones, dutch) {
  const slice = text.slice(index, index + 4).toLowerCase();
  const previous = phones[phones.length - 1];
  if (slice.startsWith("sch")) {
    phones.push(phone("fricative", "sh"));
    return 3;
  }
  if (dutch && slice.startsWith("ij")) {
    phones.push(phone("vowel", "", "e"));
    phones.push(phone("vowel", "", "i"));
    return 2;
  }
  if (slice.startsWith("ch")) {
    const front = previous?.vowel === "i" || previous?.vowel === "e" || previous?.vowel === "y";
    phones.push(phone("fricative", front ? "sh" : "h"));
    return 2;
  }
  if (slice.startsWith("ei") || slice.startsWith("ai")) {
    phones.push(phone("vowel", "", "a"));
    phones.push(phone("vowel", "", "i"));
    return 2;
  }
  if (slice.startsWith("ie")) {
    phones.push(phone("vowel", "", "i"));
    return 2;
  }
  if (slice.startsWith("eu") || slice.startsWith("äu")) {
    phones.push(phone("vowel", "", "o"));
    phones.push(phone("vowel", "", "i"));
    return 2;
  }
  if (slice.startsWith("tz")) {
    phones.push(phone("affricate", "ts"));
    return 2;
  }
  if (slice[0] === "z") {
    phones.push(phone("affricate", "ts"));
    return 1;
  }
  if (slice[0] === "w" || (dutch && slice[0] === "v")) {
    phones.push(phone("fricative", "v"));
    return 1;
  }
  if (!dutch && slice[0] === "v") {
    phones.push(phone("fricative", "f"));
    return 1;
  }
  if (slice[0] === "s" && (!previous || previous.kind !== "vowel") && pureVowel(slice[1])) {
    phones.push(phone("fricative", "z"));
    return 1;
  }
  if (slice[0] === "j") {
    phones.push(phone("glide", "j"));
    return 1;
  }
  if (slice[0] === "r") {
    phones.push(phone("uvular", "r"));
    return 1;
  }
  if (slice[0] === "h" && previous?.kind === "vowel") return 1;
  if (slice[0] === "ä") {
    phones.push(phone("vowel", "", "e"));
    return 1;
  }
  if (slice[0] === "ö") {
    phones.push(phone("vowel", "", "eu"));
    return 1;
  }
  if (slice[0] === "ü") {
    phones.push(phone("vowel", "", "y"));
    return 1;
  }
  if (slice[0] === "ß") {
    phones.push(phone("fricative", "s"));
    return 1;
  }
  const vowel = pureVowel(slice[0]);
  if (vowel) {
    pushPure(phones, vowel === "an" || vowel === "on" ? "a" : vowel);
    return 1;
  }
  if (CONS[slice[0]]) {
    phones.push(phone(CONS[slice[0]][0], CONS[slice[0]][1]));
    return 1;
  }
  return 1;
}

function takeEnglish(text, index, phones) {
  const slice = text.slice(index, index + 3).toLowerCase();
  if (slice.startsWith("th")) {
    phones.push(phone("fricative", "th"));
    return 2;
  }
  if (slice.startsWith("sh")) {
    phones.push(phone("fricative", "sh"));
    return 2;
  }
  if (slice.startsWith("ch")) {
    phones.push(phone("affricate", "ch"));
    return 2;
  }
  if (slice.startsWith("ph")) {
    phones.push(phone("fricative", "f"));
    return 2;
  }
  if (slice.startsWith("ng")) {
    phones.push(phone("nasal", "ng"));
    return 2;
  }
  if (slice.startsWith("ee") || slice.startsWith("ea")) {
    phones.push(phone("vowel", "", "i"));
    return 2;
  }
  if (slice.startsWith("oo")) {
    phones.push(phone("vowel", "", "ou"));
    return 2;
  }
  if (slice.startsWith("ai") || slice.startsWith("ay")) {
    phones.push(phone("vowel", "", "e"));
    return 2;
  }
  if (slice.startsWith("ou") || slice.startsWith("ow")) {
    phones.push(phone("vowel", "", "a"));
    phones.push(phone("vowel", "", "ou"));
    return 2;
  }
  if (slice[0] === "e" && !/\p{L}/u.test(slice[1] || "") && phones.some((item) => item.kind === "vowel")) return 1;
  if (slice[0] === "c" && "ei".includes(slice[1] || "")) {
    phones.push(phone("fricative", "s"));
    return 1;
  }
  if (slice[0] === "g" && "ei".includes(slice[1] || "")) {
    phones.push(phone("affricate", "j"));
    return 1;
  }
  if (slice[0] === "r") {
    phones.push(phone("liquid", "r"));
    return 1;
  }
  const vowel = pureVowel(slice[0]);
  if (vowel) {
    pushPure(phones, vowel === "an" || vowel === "on" ? "a" : vowel);
    return 1;
  }
  if (CONS[slice[0]]) {
    phones.push(phone(CONS[slice[0]][0], CONS[slice[0]][1]));
    return 1;
  }
  return 1;
}

function takeSlavic(text, index, phones) {
  const slice = text.slice(index, index + 3).toLowerCase();
  if (slice.startsWith("cz") || slice.startsWith("ch")) {
    phones.push(phone("affricate", "ch"));
    return 2;
  }
  if (slice.startsWith("sz") || slice[0] === "š") {
    phones.push(phone("fricative", "sh"));
    return slice[0] === "š" ? 1 : 2;
  }
  if (slice.startsWith("rz") || slice[0] === "ž") {
    phones.push(phone("fricative", "zh"));
    return slice[0] === "ž" ? 1 : 2;
  }
  if (slice[0] === "c" || slice[0] === "ć" || slice[0] === "č") {
    phones.push(phone("affricate", "ts"));
    return 1;
  }
  if (slice[0] === "w" || slice[0] === "ł") {
    phones.push(phone("glide", "w"));
    return 1;
  }
  if (slice[0] === "j") {
    phones.push(phone("glide", "j"));
    return 1;
  }
  if (slice[0] === "ą") {
    phones.push(phone("vowel", "", "on"));
    return 1;
  }
  if (slice[0] === "ę") {
    phones.push(phone("vowel", "", "en"));
    return 1;
  }
  if (slice[0] === "r") {
    phones.push(phone("liquid", "r"));
    return 1;
  }
  const vowel = pureVowel(slice[0]);
  if (vowel) {
    pushPure(phones, vowel === "an" || vowel === "on" ? "a" : vowel);
    return 1;
  }
  if (CONS[slice[0]]) {
    phones.push(phone(CONS[slice[0]][0], CONS[slice[0]][1]));
    return 1;
  }
  return 1;
}

function takeLatin(text, index, phones, style) {
  if (style === "italian" || style === "latin") return takeItalian(text, index, phones, style === "latin");
  if (style === "spanish") return takeSpanish(text, index, phones);
  if (style === "portuguese") return takePortuguese(text, index, phones);
  if (style === "german" || style === "dutch") return takeGerman(text, index, phones, style === "dutch");
  if (style === "english") return takeEnglish(text, index, phones);
  if (style === "slavic") return takeSlavic(text, index, phones);
  if (style === "phonetic") return takePhonetic(text, index, phones);
  return takeFrench(text, index, phones);
}

const DEVA_C = {
  क: "k", ख: "k", ग: "g", घ: "g", ङ: "ng",
  च: "ch", छ: "ch", ज: "j", झ: "j", ञ: "ny",
  ट: "t", ठ: "t", ड: "d", ढ: "d", ण: "n",
  त: "t", थ: "t", द: "d", ध: "d", न: "n",
  प: "p", फ: "p", ब: "b", भ: "b", म: "m",
  य: "y", र: "r", ल: "l", व: "v",
  श: "sh", ष: "sh", स: "s", ह: "h",
};
const DEVA_V = {
  अ: "a", आ: "a", इ: "i", ई: "i", उ: "u", ऊ: "u", ए: "e", ऐ: "e", ओ: "o", औ: "o",
  "ा": "a", "ि": "i", "ी": "i", "ु": "u", "ू": "u", "े": "e", "ै": "e", "ो": "o", "ौ": "o",
};

function takeDevanagari(text, index, phones) {
  const char = text[index];
  if (DEVA_V[char] && !"ािीुूेैोौ".includes(char)) {
    phones.push(phone("vowel", "", DEVA_V[char]));
    return 1;
  }
  if (char === "ं" || char === "ँ") {
    phones.push(phone("nasal", "n"));
    return 1;
  }
  if (!DEVA_C[char]) return 1;
  const sound = DEVA_C[char];
  if (sound === "ng" || sound === "ny") phones.push(phone("nasal", sound));
  else if (sound === "sh") phones.push(phone("fricative", "sh"));
  else if (sound === "ch" || sound === "j") phones.push(phone("affricate", sound));
  else if (sound === "y") phones.push(phone("glide", "j"));
  else if (sound === "r" || sound === "l") phones.push(phone("liquid", sound));
  else if (sound === "h") phones.push(phone("fricative", "h"));
  else if (sound === "v") phones.push(phone("fricative", "v"));
  else phones.push(phone("plosive", sound));
  const next = text[index + 1] || "";
  if (next === "्") return 2;
  if (DEVA_V[next]) {
    phones.push(phone("vowel", "", DEVA_V[next]));
    return 2;
  }
  phones.push(phone("vowel", "", "a"));
  return 1;
}

function trimFrench(phones) {
  const silent = new Set(["s", "t", "d", "x", "z", "p"]);
  while (phones.length > 1 && phones.some((item) => item.kind === "vowel") && silent.has(phones[phones.length - 1].id)) {
    phones.pop();
  }
}

function kanaReading(char, next) {
  const base = char >= "ァ" && char <= "ン" ? String.fromCodePoint(char.codePointAt(0) - 0x60) : char;
  const small = next >= "ァ" && next <= "ン" ? String.fromCodePoint(next.codePointAt(0) - 0x60) : next;
  if (SMALL_KANA[small] && KANA[base] && KANA[base].length > 1) {
    return { reading: KANA[base][0] + SMALL_KANA[small], size: 2 };
  }
  if (KANA[base]) return { reading: KANA[base], size: 1 };
  if (base === "っ" || char === "ッ") return { reading: "", size: 1 };
  return { reading: "a", size: 1 };
}

function addReading(reading, phones) {
  let index = 0;
  while (index < reading.length) {
    const eaten = takeLatin(reading, index, phones);
    index += Math.max(1, eaten);
  }
}

const ARABIC_V = { "\u064e": "a", "\u064f": "u", "\u0650": "i", "\u064b": "a", "\u064c": "u", "\u064d": "i" };
const ARABIC_C = {
  ب: "b", ت: "t", ث: "th", ج: "j", ح: "h", خ: "h", د: "d", ذ: "z", ر: "r", ز: "z",
  س: "s", ش: "sh", ص: "s", ض: "d", ط: "t", ظ: "z", ع: "a", غ: "g", ف: "f", ق: "k",
  ك: "k", ل: "l", م: "m", ن: "n", ه: "h", و: "w", ي: "j", ء: "a", ة: "h", ى: "a", ا: "a",
};
const HEBREW_V = { "\u05b7": "a", "\u05b8": "a", "\u05b4": "i", "\u05b5": "e", "\u05b6": "e", "\u05b9": "o", "\u05bb": "u", "\u05b0": "e" };
const HEBREW_C = {
  א: "a", ב: "b", ג: "g", ד: "d", ה: "h", ז: "z", ח: "h", ט: "t",
  כ: "k", ך: "k", ל: "l", מ: "m", ם: "m", נ: "n", ן: "n", ס: "s", ע: "a", פ: "p",
  ף: "p", צ: "ts", ץ: "ts", ק: "k", ר: "r", ש: "sh", ת: "t", ו: "o", י: "i",
};

function takeAbjad(text, index, phones, letters, vowels) {
  const char = text[index];
  const mark = vowels[text[index + 1]] || "";
  const sound = letters[char];
  if (!sound) return 1;
  if ("aeiouy".includes(sound)) phones.push(phone("vowel", "", mark || sound));
  else {
    addReading(sound, phones);
    phones.push(phone("vowel", "", mark || (sound === "w" ? "u" : sound === "j" ? "i" : "a")));
  }
  return mark ? 2 : 1;
}

export function pronounce(text, language = "fr") {
  const raw = String(text || "").normalize("NFC");
  const style = readingOf(language);
  const phones = [];
  let index = 0;
  while (index < raw.length) {
    const code = raw.codePointAt(index);
    const char = String.fromCodePoint(code);
    const step = char.length;
    const script = scriptOf(code);
    if (script === "hangul") {
      const slot = code - 0xac00;
      const lead = HANGUL_L[Math.floor(slot / 588)] || "";
      const vowel = HANGUL_V[Math.floor((slot % 588) / 28)] || "a";
      const tail = HANGUL_T[slot % 28] || "";
      if (lead) addReading(lead, phones);
      phones.push(phone("vowel", "", vowel));
      if (tail) addReading(tail, phones);
      index += step;
      continue;
    }
    if (script === "kana") {
      const next = raw[index + step] || "";
      const { reading, size } = kanaReading(char, next);
      if (reading) addReading(reading, phones);
      index += size === 2 ? step + next.length : step;
      continue;
    }
    if (script === "cyrillic") {
      const lower = char.toLowerCase();
      if (CYR[lower]) phones.push(phone("vowel", "", CYR[lower]));
      else if (CYR_C[lower]) phones.push(phone(CYR_C[lower][0], CYR_C[lower][1]));
      index += step;
      continue;
    }
    if (script === "greek") {
      const lower = char.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
      if (GREEK_V[lower]) phones.push(phone("vowel", "", GREEK_V[lower]));
      else if (GREEK_C[lower]) phones.push(phone(GREEK_C[lower][0], GREEK_C[lower][1]));
      index += step;
      continue;
    }
    if (script === "arabic") {
      index += takeAbjad(raw, index, phones, ARABIC_C, ARABIC_V);
      continue;
    }
    if (script === "hebrew") {
      index += takeAbjad(raw, index, phones, HEBREW_C, HEBREW_V);
      continue;
    }
    if (script === "han") {
      phones.push(phone("vowel", "", "a"));
      index += step;
      continue;
    }
    if (script === "devanagari") {
      index += takeDevanagari(raw, index, phones);
      continue;
    }
    if (/\p{L}/u.test(char)) index += takeLatin(raw, index, phones, style);
    else index += step;
  }
  if (style === "french") trimFrench(phones);
  if (!phones.some((item) => item.kind === "vowel")) phones.push(phone("vowel", "", "a"));
  return phones;
}

export function vowelOf(text, language = "fr") {
  const found = pronounce(text, language).find((item) => item.kind === "vowel");
  return found?.vowel || "a";
}
