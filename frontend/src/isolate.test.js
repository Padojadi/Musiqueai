import assert from "node:assert/strict";
import test from "node:test";
import { addPart, createScore } from "./score.js";
import { instrumentGroups, instrumentTracks, voiceIds, voiceTracks } from "./isolate.js";

function tone(freq, length = 4096, rate = 44100) {
  const data = new Float32Array(length);
  for (let index = 0; index < length; index += 1) data[index] = Math.sin((2 * Math.PI * freq * index) / rate);
  return data;
}

test("une partition sépare les instruments des voix", () => {
  const score = createScore();
  addPart(score, "violin");
  addPart(score, "piano");
  const groups = instrumentGroups(score);
  assert.deepEqual(groups.map((group) => group.name), ["Violon", "Piano"]);
  assert.equal(groups.find((group) => group.name === "Piano").ids.length, 2);
  assert.ok(voiceIds(score).includes("melody"));
  assert.equal(voiceIds(score).includes("soprano"), false);
});

test("un audio isole l'accompagnement et la voix", () => {
  const side = tone(180);
  const vocal = tone(440);
  const left = vocal.map((sample, index) => sample + side[index]);
  const right = vocal.map((sample, index) => sample - side[index]);
  const audio = { sampleRate: 44100, channels: [left, right] };
  const instruments = instrumentTracks(audio).map((track) => track.name);
  const voices = voiceTracks(audio).map((track) => track.name);
  assert.ok(instruments.includes("Accompagnement"));
  assert.equal(voices[0], "Voix");
  const quiet = new Float32Array(2048);
  assert.equal(instrumentTracks({ sampleRate: 44100, channels: [quiet, quiet] }).length, 0);
  assert.equal(voiceTracks({ sampleRate: 44100, channels: [quiet, quiet] }).length, 0);
});
