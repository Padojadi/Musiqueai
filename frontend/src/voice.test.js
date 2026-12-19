import assert from "node:assert/strict";
import test from "node:test";
import { LANGUAGES } from "./languages.js";
import { activeSingers, formantsOf, placePitch, playedInstrument, pronounce, singerGain, singerIdFor, SINGERS, voiceProfile, vowelOf } from "./voice.js";

test("le menu propose les langues, une seule fois chacune", () => {
  const ids = LANGUAGES.map((item) => item.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.length >= 100);
  assert.ok(LANGUAGES.some((item) => item.id === "fr" && item.label === "Français"));
  assert.ok(LANGUAGES.some((item) => item.id === "wo" && item.group === "Afrique"));
  assert.ok(LANGUAGES.some((item) => item.id === "ja"));
});

test("le texte chanté choisit sa voyelle", () => {
  assert.equal(vowelOf("la"), "a");
  assert.equal(vowelOf("do"), "o");
  assert.equal(vowelOf("ré"), "e");
  assert.equal(vowelOf("mi"), "i");
  assert.equal(vowelOf("sol"), "o");
  assert.equal(vowelOf("doux"), "ou");
  assert.equal(vowelOf("fleur"), "eu");
  assert.equal(vowelOf(""), "a");
  const chant = pronounce("chant").map((item) => item.id || item.vowel);
  assert.ok(chant.includes("sh") && chant.includes("an"));
});

test("le refrain français prononce les nasales, le r et soleil", () => {
  const marks = (text) => pronounce(text).map((item) => item.id || item.vowel).join(" ");
  assert.match(marks("matin"), /in/);
  assert.match(marks("enfant"), /an/);
  assert.match(marks("main"), /in/);
  assert.match(marks("Dans"), /an/);
  assert.match(marks("soleil"), /j/);
  const joined = pronounce("rejoint");
  assert.ok(joined.some((item) => item.kind === "uvular" && item.id === "r"));
  assert.match(marks("rejoint"), /in/);
  assert.match(marks("Royaume"), /r/);
  assert.match(marks("ciel"), /^s/);
  assert.doesNotMatch(marks("ciel"), /ch/);
  assert.match(marks("ciao"), /ch/);
  assert.deepEqual(marks("matin").split(" "), ["m", "a", "t", "in"]);
  assert.equal(vowelOf("eau"), "o");
  assert.deepEqual(marks("nuit").split(" "), ["n", "u", "i"]);
});

test("les chanteurs lisent plusieurs écritures", () => {
  const marks = (text) => pronounce(text).map((item) => item.id || item.vowel).join(" ");
  assert.match(marks("love"), /l/);
  assert.match(marks("ciao"), /ch/);
  assert.match(marks("schön"), /sh/);
  assert.ok(pronounce("привет").filter((item) => item.kind === "vowel").length >= 2);
  assert.ok(pronounce("αγάπη").some((item) => item.kind === "vowel"));
  assert.match(marks("こんにちは"), /k/);
  assert.ok(pronounce("한").some((item) => item.vowel === "a"));
  assert.ok(pronounce("مرحبا").length >= 4);
  assert.ok(pronounce("שלום").some((item) => item.kind === "vowel"));
  assert.ok(pronounce("爱").some((item) => item.vowel === "a"));
});

test("la langue choisie change la prononciation et fait chanter le texte", () => {
  const marks = (text, language) => pronounce(text, language).map((item) => item.id || item.vowel).join(" ");
  assert.match(marks("cielo", "it"), /^ch/);
  assert.match(marks("che", "it"), /^k/);
  assert.ok(pronounce("noche", "es").some((item) => item.kind === "affricate" && item.id === "ch"));
  assert.match(marks("the", "en"), /^th/);
  assert.match(marks("ich", "de"), /sh/);
  assert.match(marks("Bach", "de"), /h/);
  assert.ok(pronounce("gratia", "la").some((item) => item.id === "ts"));
  assert.match(marks("não", "pt"), /on/);
  assert.match(marks("szkoła", "pl"), /sh/);
  const piano = { id: "p", clef: "treble", instrument: "piano" };
  assert.deepEqual(activeSingers({ staves: [piano], language: "fr", playbackInstrument: "organ" }, piano, { lyric: "la" }), ["melody"]);
  assert.deepEqual(activeSingers({ staves: [piano], language: "wo", singers: ["soprano", "bass"] }, piano, { lyric: "la" }), []);
  assert.equal(playedInstrument({ staves: [piano], singers: ["soprano"], playbackInstrument: "organ" }, piano), null);
});

test("chaque chanteur tient une note droite, dans la tessiture de sa voix", () => {
  for (const singer of Object.values(SINGERS)) {
    assert.equal(singer.cents, 0);
    assert.equal(singer.spread, 0);
    assert.ok(singer.portamento > 0 && singer.portamento <= 0.03);
    assert.ok(singer.tilt >= 5 && singer.tilt <= 8);
    assert.ok((singer.shine ?? 0) >= 0.2);
    assert.ok((singer.rolloff ?? 5000) >= 1600);
    assert.ok((singer.shift[0] || 1) >= 0.7);
    const formants = formantsOf("a", singer);
    assert.equal(formants.length, 4);
    assert.ok(formants[0][0] > 400 && formants[0][0] < 1200);
  }
  assert.ok(SINGERS.soprano.low <= 74 && SINGERS.soprano.high >= 75);
  assert.ok(SINGERS.alto.low <= 67 && SINGERS.alto.high >= 67);
  assert.ok(SINGERS.tenor.low <= 48 && SINGERS.tenor.high >= 70);
  assert.ok(SINGERS.bass.low <= 40 && SINGERS.bass.high >= 64);
  assert.ok(SINGERS.bass.high < SINGERS.tenor.high);
  assert.ok(SINGERS.solo.low <= 67 && SINGERS.solo.high >= 70);
  assert.ok(SINGERS.alto.rolloff < SINGERS.soprano.rolloff);
  assert.ok(SINGERS.bass.rolloff < SINGERS.tenor.rolloff);
  assert.ok(SINGERS.soprano.rolloff > SINGERS.tenor.rolloff);
  assert.equal(SINGERS.soprano.section, 1);
  assert.equal(SINGERS.alto.section, 1);
  assert.equal(SINGERS.tenor.section, 1);
  assert.equal(SINGERS.bass.section, 1);
  assert.equal(SINGERS.melody.section, 1);
  assert.equal(SINGERS.solo.section, 1);
  assert.equal(SINGERS.bass.label, "Basse");
});

test("les femmes du chœur ont deux voix distinctes, mesurées sur Soleil", () => {
  assert.deepEqual(SINGERS.soprano.shift, [0.88, 1.02, 1.12, 1.16]);
  assert.deepEqual(SINGERS.alto.shift, [0.84, 0.96, 1.06, 1.1]);
  assert.equal(SINGERS.soprano.low, 63);
  assert.equal(SINGERS.soprano.high, 78);
  assert.equal(SINGERS.alto.low, 58);
  assert.equal(SINGERS.alto.high, 74);
  assert.ok(SINGERS.soprano.presence > SINGERS.alto.presence);
  assert.equal(SINGERS.soprano.cents, 0);
  assert.equal(SINGERS.alto.cents, 0);
  const soprano = formantsOf("a", SINGERS.soprano);
  const alto = formantsOf("a", SINGERS.alto);
  assert.ok(Math.abs(soprano[1][0] - 1224) < 1);
  assert.ok(Math.abs(soprano[2][0] - 2912) < 1);
  assert.ok(Math.abs(alto[1][0] - 1152) < 1);
  assert.ok(soprano[1][0] > alto[1][0] + 50);
  assert.ok(soprano[2][0] > alto[2][0]);
  const c5 = placePitch(523.25, "soprano");
  assert.ok(c5 > 500 && c5 < 560);
  const altoF4 = placePitch(349.23, "alto");
  assert.ok(altoF4 > 330 && altoF4 < 370);
  assert.ok(placePitch(196, "alto") > 390);
});

test("les hommes du chœur ont deux voix distinctes, et la basse reste dans son octave", () => {
  assert.deepEqual(SINGERS.tenor.shift, [0.78, 0.86, 0.98, 1.06]);
  assert.deepEqual(SINGERS.bass.shift, [0.7, 0.78, 0.9, 1]);
  assert.ok(SINGERS.tenor.presence > SINGERS.bass.presence);
  assert.ok(SINGERS.bass.chest > SINGERS.tenor.chest);
  assert.equal(SINGERS.tenor.cents, 0);
  assert.equal(SINGERS.bass.cents, 0);
  assert.equal(SINGERS.tenor.low, 48);
  assert.equal(SINGERS.tenor.high, 76);
  assert.equal(SINGERS.bass.low, 40);
  assert.equal(SINGERS.bass.high, 67);
  const tenor = formantsOf("a", SINGERS.tenor);
  const bass = formantsOf("a", SINGERS.bass);
  assert.ok(Math.abs(tenor[0][0] - 624) < 1);
  assert.ok(Math.abs(tenor[1][0] - 1032) < 1);
  assert.ok(Math.abs(bass[0][0] - 560) < 1);
  assert.ok(Math.abs(bass[1][0] - 936) < 1);
  assert.ok(tenor[1][0] > bass[1][0] + 50);
  assert.ok(formantsOf("a", SINGERS.alto)[1][0] > tenor[1][0]);
  const center = placePitch(311.13, "tenor");
  assert.ok(center > 300 && center < 330);
  const low = placePitch(82.41, "bass");
  assert.ok(low > 78 && low < 90);
  const d3 = placePitch(146.83, "bass");
  assert.ok(d3 > 140 && d3 < 155);
  assert.ok(SINGERS.bass.rolloff < SINGERS.tenor.rolloff);
  assert.equal(voiceProfile({ soloGender: "m" }, "solo"), "tenor");
});

test("les voix seules coupent les instruments et chaque chanteur a son volume", () => {
  const piano = { id: "p", clef: "treble", instrument: "piano" };
  assert.equal(playedInstrument({ voicesOnly: true, staves: [piano] }, piano), null);
  assert.equal(playedInstrument({ voicesOnly: true, staves: [{ id: "d", clef: "percussion", instrument: "percussion" }] }, { clef: "percussion", instrument: "percussion" }), null);
  assert.equal(playedInstrument({ staves: [piano], singers: ["soprano"], playbackInstrument: "piano" }, piano), null);
  assert.equal(playedInstrument({ staves: [piano] }, piano), "piano");
  assert.equal(singerGain({}, "soprano"), 1);
  assert.equal(singerGain({ singerMix: { soprano: 0.4 } }, "soprano"), 0.4);
  assert.equal(singerGain({ singerMix: { soprano: 4 } }, "soprano"), 1);
  assert.equal(singerGain({ singerMix: { bass: -1 } }, "bass"), 0);
});

test("chaque voix choisie chante seulement la portée de son préfixe", () => {
  const soprano = { id: "so", short: "Sop", name: "Soprano", part: "soprano", clef: "treble" };
  const alto = { id: "al", short: "Alt", name: "Alto", part: "alto", clef: "treble" };
  const tenor = { id: "te", short: "Ten", name: "Tenor", part: "tenor", clef: "bass" };
  const bass = { id: "ba", short: "Bas", name: "Basse", part: "bass-voice", clef: "bass" };
  const solo = { id: "sl", short: "Sol", name: "Soliste", part: "solo", clef: "treble" };
  const piano = { id: "p", short: "Pno", name: "Piano", part: "piano", instrument: "piano", clef: "treble" };
  const score = { staves: [solo, soprano, alto, tenor, bass, piano], singers: ["soprano", "alto", "tenor", "bass", "solo"] };
  assert.deepEqual(activeSingers(score, soprano, { lyric: "Sei" }), ["soprano"]);
  assert.deepEqual(activeSingers(score, alto, { lyric: "Sei" }), ["alto"]);
  assert.deepEqual(activeSingers(score, tenor, {}), ["tenor"]);
  assert.deepEqual(activeSingers(score, bass, {}), ["bass"]);
  assert.deepEqual(activeSingers(score, solo, { lyric: "Sei" }), ["solo"]);
  assert.deepEqual(activeSingers(score, piano, { lyric: "Sei" }), []);
  assert.deepEqual(activeSingers({ ...score, singers: ["soprano"] }, alto, { lyric: "Sei" }), []);
  assert.deepEqual(activeSingers({ ...score, singers: ["soprano", "alto"], singerMix: { alto: 0 } }, alto, {}), []);
  assert.deepEqual(activeSingers({ ...score, singers: ["soprano", "alto"], singerMix: { alto: 0 } }, soprano, { lyric: "Sei" }), ["soprano"]);
  assert.equal(playedInstrument(score, piano), null);
  assert.equal(singerIdFor({ short: "Sop" }), "soprano");
  assert.equal(singerIdFor({ short: "Alt" }), "alto");
  assert.equal(singerIdFor({ short: "Ten" }), "tenor");
  assert.equal(singerIdFor({ short: "Bas" }), "bass");
  assert.equal(singerIdFor({ short: "Sol" }), "solo");
  assert.equal(voiceProfile({ soloGender: "f" }, "solo"), "soprano");
  assert.equal(voiceProfile({ soloGender: "m" }, "solo"), "tenor");
  assert.equal(voiceProfile({}, "alto"), "alto");
});

test("plusieurs chanteurs peuvent chanter la même mélodie", () => {
  const melody = { id: "s", clef: "treble", instrument: "melody", part: "melody" };
  const piano = { id: "p", clef: "treble", instrument: "piano", part: "piano" };
  assert.deepEqual(activeSingers({ staves: [melody] }, melody, {}), ["melody"]);
  assert.equal(playedInstrument({ staves: [melody] }, melody), null);
  assert.deepEqual(activeSingers({ staves: [melody], singers: ["melody"] }, melody, {}), ["melody"]);
  assert.deepEqual(activeSingers({ staves: [melody], singers: ["soprano", "bass"] }, melody, {}), []);
  assert.deepEqual(activeSingers({ staves: [piano, melody], singers: ["soprano", "alto", "tenor", "bass"] }, piano, {}), []);
  assert.equal(playedInstrument({ staves: [piano] }, piano), "piano");
  const folded = placePitch(880, "bass");
  assert.ok(folded > 200 && folded < 250);
  assert.ok(placePitch(110, "soprano") > 200);
});

test("chaque tessiture a sa voix, et le second plan aussi", () => {
  assert.equal(singerIdFor({ part: "soprano", instrument: "soprano" }), "soprano");
  assert.equal(singerIdFor({ part: "tenor", instrument: "tenor" }), "tenor");
  assert.equal(singerIdFor({ part: "bass-voice", instrument: "bass" }), "bass");
  assert.equal(singerIdFor({ part: "solo", instrument: "solo" }), "solo");
  assert.equal(singerIdFor({ part: "melody", instrument: "melody" }), "melody");
  assert.equal(singerIdFor({ part: "women", instrument: "soprano" }, 1), "soprano");
  assert.equal(singerIdFor({ part: "women", instrument: "soprano" }, 2), "alto");
  assert.equal(singerIdFor({ part: "men", instrument: "tenor" }, 2), "bass");
  assert.equal(singerIdFor({ instrument: "piano", part: "piano" }), null);
  assert.equal(singerIdFor({ name: "Basse", instrument: "contrabass", clef: "bass" }), null);
  assert.equal(singerIdFor({ name: "Basse", short: "Bas", instrument: "bass", part: "bass-voice" }), "bass");
  assert.equal(playedInstrument({ staves: [] }, { name: "Basse", instrument: "contrabass", clef: "bass" }), "contrabass");
});
