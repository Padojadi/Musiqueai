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

test("la voyelle tient jusqu'à la fin de la note", () => {
  const sampleRate = 22050;
  const spoken = sine(210, sampleRate, 0.18);
  const padded = new Float32Array(Math.round(sampleRate * 0.55));
  padded.set(spoken, Math.round(sampleRate * 0.05));
  const fitted = fitVoice(padded, sampleRate, 262, 0.62);
  assert.equal(fitted.length, Math.round(sampleRate * 0.62));
  const tail = fitted.subarray(Math.floor(fitted.length * 0.7));
  let energy = 0;
  for (const value of tail) energy += value * value;
  assert.ok(Math.sqrt(energy / tail.length) > 0.05);
  assert.ok(Math.abs(estimatePitch(fitted, sampleRate) - 262) < 20);
  const hop = Math.floor(sampleRate * 0.02);
  for (let start = Math.floor(fitted.length * 0.45); start + hop < fitted.length; start += hop) {
    let sum = 0;
    for (let index = 0; index < hop; index += 1) sum += fitted[start + index] ** 2;
    assert.ok(Math.sqrt(sum / hop) > 0.05);
  }
});

test("une syllabe qui s'éteint reste tenue jusqu'au bout", () => {
  const sampleRate = 22050;
  const spoken = new Float32Array(Math.round(sampleRate * 0.22));
  for (let index = 0; index < spoken.length; index += 1) {
    const fade = index < sampleRate * 0.08 ? 1 : Math.max(0, 1 - (index - sampleRate * 0.08) / (sampleRate * 0.12));
    spoken[index] = Math.sin((2 * Math.PI * 196 * index) / sampleRate) * 0.35 * fade;
  }
  const fitted = fitVoice(spoken, sampleRate, 247, 0.7);
  const hop = Math.floor(sampleRate * 0.02);
  let quiet = 0;
  for (let start = Math.floor(fitted.length * 0.4); start + hop < fitted.length; start += hop) {
    let sum = 0;
    for (let index = 0; index < hop; index += 1) sum += fitted[start + index] ** 2;
    if (Math.sqrt(sum / hop) < 0.04) quiet += 1;
  }
  assert.equal(quiet, 0);
});
