import assert from "node:assert/strict";
import test from "node:test";
import { EXPORT_LIMIT, OFFLINE_LIMIT, offlineSeconds, phonePlan } from "./playback.js";
import { addMeasure, buildTimeline, createScore } from "./score.js";
import { pronounce } from "./voice.js";

test("un chant n'est plus rendu hors ligne au rafraîchissement", () => {
  assert.equal(offlineSeconds(OFFLINE_LIMIT), OFFLINE_LIMIT);
  assert.equal(offlineSeconds(OFFLINE_LIMIT + 0.01), 0);
  assert.equal(offlineSeconds(180), 0);
  assert.equal(offlineSeconds(900), 0);
  const score = createScore();
  score.tempo = 96;
  while (score.measures.length < 80) addMeasure(score);
  const total = buildTimeline(score).total * ((60 / score.tempo) / 96);
  assert.ok(total > 60);
  assert.equal(offlineSeconds(total), 0);
  assert.equal(offlineSeconds(180, true), 180.5);
  assert.equal(offlineSeconds(EXPORT_LIMIT, true), EXPORT_LIMIT);
  assert.equal(offlineSeconds(EXPORT_LIMIT + 1, true), 0);
});

test("les syllabes sont dites dans l'ordre du texte", () => {
  const marks = phonePlan(pronounce("matin"), 0.8).map((step) => step.phone.id || step.phone.vowel);
  assert.deepEqual(marks, ["m", "a", "t", "in"]);
  const soleil = phonePlan(pronounce("soleil"), 0.9).map((step) => step.phone.id || step.phone.vowel);
  assert.ok(soleil.indexOf("l") < soleil.indexOf("j"));
  const held = phonePlan(pronounce("a"), 0.4).map((step) => step.phone.vowel);
  assert.deepEqual(held, ["a"]);
});
