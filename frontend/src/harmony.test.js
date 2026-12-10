import assert from "node:assert/strict";
import test from "node:test";
import { correctHarmony, harmonize, spell, voiceFaults } from "./harmony.js";
import { addPart, createScore, makeEvent } from "./score.js";
import { KEYS, midiOf } from "./theory.js";

function writeTune(score, notes) {
  const staveId = score.staves[0].id;
  notes.forEach((note, index) => {
    const measure = score.measures[Math.floor(index / 4)];
    measure.events[staveId].push(makeEvent({
      duration: "q",
      lyric: note.lyric || "",
      pitches: [{ step: note.step, octave: note.octave, accidental: null }],
    }));
  });
}

function midisOf(score, part, pitchIndex = 0) {
  const stave = score.staves.find((item) => item.part === part);
  assert.ok(stave, part);
  const key = score.keySignature;
  return score.measures.flatMap((measure) => (measure.events[stave.id] || []).map((event) => (
    event.rest || !event.pitches[pitchIndex] ? null : midiOf(event.pitches[pitchIndex], key)
  )));
}

function parallels(lines) {
  const names = ["s", "a", "t", "b"];
  let count = 0;
  for (let index = 1; index < lines.s.length; index += 1) {
    const now = Object.fromEntries(names.map((name) => [name, lines[name][index]]));
    const prev = Object.fromEntries(names.map((name) => [name, lines[name][index - 1]]));
    if (names.some((name) => now[name] == null || prev[name] == null)) continue;
    for (let left = 0; left < names.length; left += 1) {
      for (let right = left + 1; right < names.length; right += 1) {
        const a = names[left];
        const b = names[right];
        const dirA = Math.sign(now[a] - prev[a]);
        const dirB = Math.sign(now[b] - prev[b]);
        if (!dirA || dirA !== dirB) continue;
        const interval = Math.abs(now[a] - now[b]) % 12;
        if (interval === 0 || interval === 7) count += 1;
      }
    }
  }
  return count;
}

test("l'orthographe suit l'armure", () => {
  for (const [key] of KEYS) {
    for (let midi = 40; midi <= 81; midi += 1) {
      assert.equal(midiOf(spell(midi, key), key), midi, `${key} ${midi}`);
    }
  }
  assert.equal(spell(66, "G").accidental, null);
  assert.equal(spell(66, "G").step, "f");
  assert.equal(spell(65, "G").accidental, "n");
});

test("la mélodie devient un chœur à quatre voix, un solo et des instruments", () => {
  const score = createScore();
  writeTune(score, [
    { step: "c", octave: 4, lyric: "Do" },
    { step: "d", octave: 4 },
    { step: "e", octave: 4 },
    { step: "f", octave: 4 },
    { step: "g", octave: 4 },
    { step: "a", octave: 4 },
    { step: "b", octave: 4 },
    { step: "c", octave: 5 },
  ]);
  const melody = [60, 62, 64, 65, 67, 69, 71, 72];
  const result = harmonize(score);
  assert.equal(result.ok, true);
  assert.deepEqual(midisOf(score, "soprano").filter((midi) => midi != null), melody);
  assert.equal(midisOf(score, "soprano", 0).find((midi) => midi != null) != null, true);
  const soprano = score.staves.find((stave) => stave.part === "soprano");
  const first = score.measures.flatMap((measure) => measure.events[soprano.id]).find((event) => !event.rest);
  assert.equal(first.lyric, "Do");
  assert.equal(first.chord, "I");
  assert.deepEqual(midisOf(score, "solo").filter((midi) => midi != null), melody);
  const solo = score.staves.find((stave) => stave.part === "solo");
  const soloFirst = score.measures.flatMap((measure) => measure.events[solo.id]).find((event) => !event.rest);
  assert.equal(soloFirst.lyric, "Do");
  assert.deepEqual(midisOf(score, "violin").filter((midi) => midi != null), melody);
  const altoStave = score.staves.find((stave) => stave.part === "alto");
  const altoEvents = score.measures.flatMap((measure) => measure.events[altoStave.id] || []);
  assert.equal(altoEvents.filter((event) => !event.rest).length, melody.length);
  assert.ok(altoEvents.every((event) => !event.lyric));
  assert.ok(midisOf(score, "alto").filter((midi) => midi != null).every((midi, index) => midi < melody[index]));
  const lines = {
    s: midisOf(score, "soprano"),
    a: midisOf(score, "alto"),
    t: midisOf(score, "tenor"),
    b: midisOf(score, "bass-voice"),
  };
  const sounded = lines.s.map((midi, index) => (
    midi == null ? null : { s: midi, a: lines.a[index], t: lines.t[index], b: lines.b[index] }
  )).filter(Boolean);
  for (const chord of sounded) {
    assert.ok(chord.s > chord.a && chord.a > chord.t && chord.t > chord.b);
    assert.ok(chord.s - chord.a <= 12);
    assert.ok(chord.a - chord.t <= 12);
    assert.ok(chord.a >= 53 && chord.a <= 74);
    assert.ok(chord.t >= 48 && chord.t <= 67);
    assert.ok(chord.b >= 40 && chord.b <= 60);
  }
  assert.equal(parallels({
    s: sounded.map((chord) => chord.s),
    a: sounded.map((chord) => chord.a),
    t: sounded.map((chord) => chord.t),
    b: sounded.map((chord) => chord.b),
  }), 0);
  assert.deepEqual(voiceFaults(score), []);
  const piano = score.staves.filter((stave) => stave.part === "piano");
  assert.equal(piano.length, 2);
  const right = score.measures.flatMap((measure) => measure.events[piano[0].id]).find((event) => !event.rest);
  assert.equal(right.pitches.length, 2);
  assert.ok(score.staves.some((stave) => stave.part === "viola"));
  assert.ok(score.staves.some((stave) => stave.part === "cello"));
  assert.ok(score.staves.some((stave) => stave.part === "contrabass"));
});

test("une mélodie mineure s'harmonise aussi", () => {
  const score = createScore();
  score.keySignature = "Am";
  writeTune(score, [
    { step: "a", octave: 4, lyric: "La" },
    { step: "b", octave: 4 },
    { step: "c", octave: 5 },
    { step: "d", octave: 5 },
    { step: "e", octave: 5 },
  ]);
  const result = harmonize(score);
  assert.equal(result.ok, true);
  assert.deepEqual(voiceFaults(score), []);
  const soprano = score.staves.find((stave) => stave.part === "soprano");
  const first = score.measures.flatMap((measure) => measure.events[soprano.id]).find((event) => !event.rest);
  assert.equal(first.lyric, "La");
  assert.equal(first.chord, "i");
});

test("une partition vide n'est pas harmonisée", () => {
  const score = createScore();
  const before = score.staves.length;
  const result = harmonize(score);
  assert.equal(result.ok, false);
  assert.match(result.message, /mélodie/);
  assert.equal(score.staves.length, before);
});

test("la correction enlève les quintes parallèles sans déplacer le soprano", () => {
  const score = createScore();
  score.staves = [];
  for (const part of ["soprano", "alto", "tenor", "bass-voice"]) addPart(score, part);
  const written = {
    soprano: [72, 74],
    alto: [67, 69],
    tenor: [64, 65],
    "bass-voice": [60, 62],
  };
  for (const [part, notes] of Object.entries(written)) {
    const stave = score.staves.find((item) => item.part === part);
    score.measures[0].events[stave.id] = notes.map((midi) => makeEvent({
      duration: "q",
      pitches: [spell(midi, "C")],
    }));
  }
  assert.ok(voiceFaults(score).includes("parallèle"));
  const result = correctHarmony(score);
  assert.equal(result.ok, true);
  assert.ok(result.fixed > 0);
  assert.deepEqual(midisOf(score, "soprano").filter((midi) => midi != null), [72, 74]);
  assert.deepEqual(voiceFaults(score), []);
  const again = correctHarmony(score);
  assert.equal(again.fixed, 0);
  assert.match(again.message, /déjà correcte/);
});

test("la correction demande les quatre voix", () => {
  const score = createScore();
  writeTune(score, [{ step: "c", octave: 4 }]);
  const result = correctHarmony(score);
  assert.equal(result.ok, false);
  assert.match(result.message, /quatre voix/);
});
