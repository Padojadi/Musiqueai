import assert from "node:assert/strict";
import test from "node:test";
import { EXPORT_LIMIT, OFFLINE_LIMIT, mp3Bytes, offlineSeconds, phonePlan } from "./playback.js";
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
  const spoken = phonePlan(pronounce("matin"), 0.5);
  const consonant = spoken.find((step) => step.phone.kind !== "vowel");
  const vowel = spoken.find((step) => step.phone.kind === "vowel");
  assert.ok(consonant.dur >= 0.06);
  assert.ok(vowel.dur >= 0.08);
});

test("le chant exporté est un fichier MP3", () => {
  const length = 4410;
  const channel = new Float32Array(length);
  for (let index = 0; index < length; index += 1) channel[index] = Math.sin(index / 20) * 0.2;
  const buffer = {
    numberOfChannels: 2,
    sampleRate: 44100,
    length,
    getChannelData: () => channel,
  };
  const mp3 = mp3Bytes(buffer, 96);
  assert.ok(mp3.length > 100);
  assert.equal(mp3[0], 0xff);
  assert.equal(mp3[1] & 0xe0, 0xe0);
});
