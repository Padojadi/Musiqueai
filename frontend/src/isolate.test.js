import assert from "node:assert/strict";
import test from "node:test";
import { addPart, createScore, makeEvent } from "./score.js";
import { eventUnits, measureUnits } from "./theory.js";
import {
  assignInstrumentStaves,
  assignVoiceStaves,
  instrumentGain,
  instrumentGroups,
  instrumentTracks,
  isPianoReduction,
  voiceIds,
  voiceTracks,
} from "./isolate.js";
import { activeSingers, playedInstrument } from "./voice.js";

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

test("chaque instrument a son volume, et le piano n'en a qu'un", () => {
  const score = createScore();
  addPart(score, "violin");
  addPart(score, "piano");
  const groups = instrumentGroups(score);
  const violin = groups.find((group) => group.name === "Violon");
  const piano = groups.find((group) => group.name === "Piano");
  const violinStave = score.staves.find((stave) => stave.part === "violin");
  const pianoStaves = score.staves.filter((stave) => stave.part === "piano");
  assert.equal(piano.ids.length, 2);
  assert.equal(instrumentGain(score, violinStave), 1);
  score.instrumentMix = { [violin.key]: 0.25, [piano.key]: 0 };
  assert.equal(instrumentGain(score, violinStave), 0.25);
  assert.equal(instrumentGain(score, pianoStaves[0]), 0);
  assert.equal(instrumentGain(score, pianoStaves[1]), 0);
  score.instrumentMix = { [piano.key]: 4 };
  assert.equal(instrumentGain(score, pianoStaves[1]), 1);
  score.instrumentMix = { [violin.key]: -2 };
  assert.equal(instrumentGain(score, violinStave), 0);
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

test("une partition importée met chaque voix et chaque instrument sur sa portée", () => {
  const score = createScore();
  score.staves = [];
  score.timeSignature = "4/4";
  score.keySignature = "C";
  addPart(score, "piano");
  const [right, left] = score.staves;
  right.name = "Right Hand";
  left.name = "Left Hand";
  const chord = makeEvent({
    duration: "q",
    lyric: "No",
    pitches: [
      { step: "e", octave: 5 },
      { step: "g", octave: 4 },
      { step: "e", octave: 4 },
    ],
  });
  const bass = makeEvent({
    duration: "q",
    pitches: [
      { step: "c", octave: 3 },
      { step: "e", octave: 2 },
    ],
  });
  score.measures[0].events[right.id] = [chord];
  score.measures[0].events[left.id] = [bass];
  assert.equal(isPianoReduction(score), true);
  const instruments = assignInstrumentStaves(score);
  const voices = assignVoiceStaves(score);
  assert.deepEqual(voices, ["Soprano", "Alto", "Tenor", "Basse", "Soliste"]);
  assert.ok(instruments.names.includes("Piano"));
  assert.ok(instruments.names.includes("Violon"));
  assert.equal(score.staves.filter((stave) => stave.part === "piano").length, 2);
  const pitch = (part) => score.measures[0].events[score.staves.find((stave) => stave.part === part).id]
    .find((event) => !event.rest).pitches[0];
  assert.equal(`${pitch("soprano").step}${pitch("soprano").octave}`, "e5");
  assert.equal(`${pitch("solo").step}${pitch("solo").octave}`, "e5");
  assert.equal(`${pitch("alto").step}${pitch("alto").octave}`, "g4");
  assert.equal(`${pitch("tenor").step}${pitch("tenor").octave}`, "e4");
  assert.equal(`${pitch("bass-voice").step}${pitch("bass-voice").octave}`, "e2");
  assert.equal(`${pitch("violin").step}${pitch("violin").octave}`, "e5");
  assert.equal(`${pitch("contrabass").step}${pitch("contrabass").octave}`, "e2");
  const piano = score.staves.find((stave) => stave.part === "piano" && stave.clef !== "bass");
  assert.equal(score.measures[0].events[piano.id][0].pitches.length, 3);
  const soprano = score.staves.find((stave) => stave.part === "soprano");
  const total = score.measures[0].events[soprano.id].reduce((sum, event) => sum + eventUnits(event), 0);
  assert.equal(total, measureUnits("4/4"));
  assert.equal(score.measures[0].events[soprano.id].find((event) => !event.rest).lyric, "No");
  assert.equal(isPianoReduction(score), false);
  assert.equal(assignVoiceStaves(score).length, 0);
});

test("une réduction piano en voix seules reste muette tant que les voix ne sont pas écrites", () => {
  const score = createScore();
  score.staves = [];
  score.timeSignature = "4/4";
  addPart(score, "piano");
  const [right, left] = score.staves;
  right.name = "Right Hand";
  left.name = "Left Hand";
  score.voicesOnly = true;
  score.singers = ["melody", "solo", "soprano", "alto", "tenor", "bass"];
  score.measures[0].events[right.id] = [makeEvent({
    duration: "q",
    pitches: [{ step: "e", octave: 5 }, { step: "g", octave: 4 }],
  })];
  score.measures[0].events[left.id] = [makeEvent({
    duration: "q",
    pitches: [{ step: "e", octave: 3 }],
  })];
  assert.equal(playedInstrument(score, right), null);
  assert.deepEqual(activeSingers(score, right, score.measures[0].events[right.id][0]), []);
  assignInstrumentStaves(score);
  assignVoiceStaves(score);
  const soprano = score.staves.find((stave) => stave.part === "soprano");
  const sung = score.measures[0].events[soprano.id].find((event) => !event.rest);
  assert.deepEqual(activeSingers(score, soprano, sung), ["soprano"]);
  assert.equal(playedInstrument(score, soprano), null);
});
