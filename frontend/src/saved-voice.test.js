import assert from "node:assert/strict";
import test from "node:test";
import { midiLabel, voiceRangeLabel } from "./saved-voice.js";

test("la tessiture gardée se lit avec le nom et l'octave", () => {
  assert.equal(midiLabel(60), "Do4");
  assert.equal(midiLabel(62), "Ré4");
  assert.equal(voiceRangeLabel([62, 81]), "Ré4 à La5");
});
