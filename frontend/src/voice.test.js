import assert from "node:assert/strict";
import test from "node:test";
import { activeSingers, placePitch, playedInstrument, pronounce, singerIdFor, vowelOf } from "./voice.js";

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

test("plusieurs chanteurs peuvent chanter la même mélodie", () => {
  const melody = { id: "s", clef: "treble", instrument: "melody", part: "melody" };
  const piano = { id: "p", clef: "treble", instrument: "piano", part: "piano" };
  assert.deepEqual(activeSingers({ staves: [melody] }, melody, {}), ["melody"]);
  assert.equal(playedInstrument({ staves: [melody] }, melody), null);
  assert.deepEqual(activeSingers({ staves: [melody], singers: ["soprano", "bass"] }, melody, {}), ["soprano", "bass"]);
  assert.deepEqual(activeSingers({ staves: [piano, melody], singers: ["soprano", "alto", "tenor", "bass"] }, piano, {}), []);
  assert.equal(playedInstrument({ staves: [piano] }, piano), "piano");
  assert.ok(placePitch(880, "bass") < 400);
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
});
