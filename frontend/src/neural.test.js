import assert from "node:assert/strict";
import test from "node:test";
import { estimatePitch, fitVoice, neuralVoiceFor } from "./neural.js";

function sine(hz, sampleRate, seconds) {
  const samples = new Float32Array(Math.round(sampleRate * seconds));
  for (let index = 0; index < samples.length; index += 1) samples[index] = Math.sin((2 * Math.PI * hz * index) / sampleRate) * 0.4;
  return samples;
}

test("une voix d'homme sert le ténor et la basse", () => {
  assert.equal(neuralVoiceFor("soprano"), "femme");
  assert.equal(neuralVoiceFor("melody"), "femme");
  assert.equal(neuralVoiceFor("tenor"), "homme");
  assert.equal(neuralVoiceFor("bass"), "homme");
});

test("la syllabe neuronale prend la hauteur et la durée de la note", () => {
  const sampleRate = 22050;
  const source = sine(200, sampleRate, 0.4);
  assert.ok(Math.abs(estimatePitch(source, sampleRate) - 200) < 8);
  const fitted = fitVoice(source, sampleRate, 300, 0.5);
  assert.equal(fitted.length, Math.round(sampleRate * 0.5));
  assert.ok(Math.abs(estimatePitch(fitted, sampleRate) - 300) < 18);
});
