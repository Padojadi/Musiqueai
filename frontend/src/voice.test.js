import assert from "node:assert/strict";
import test from "node:test";
import { singerIdFor, vowelOf } from "./voice.js";

test("le texte chanté choisit sa voyelle", () => {
  assert.equal(vowelOf("la"), "a");
  assert.equal(vowelOf("do"), "o");
  assert.equal(vowelOf("ré"), "e");
  assert.equal(vowelOf("mi"), "i");
  assert.equal(vowelOf("sol"), "o");
  assert.equal(vowelOf("chant"), "an");
  assert.equal(vowelOf("bon"), "on");
  assert.equal(vowelOf("doux"), "ou");
  assert.equal(vowelOf("fleur"), "eu");
  assert.equal(vowelOf(""), "a");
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
