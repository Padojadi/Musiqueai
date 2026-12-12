import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { correctHarmony, harmonize, spell, voiceFaults } from "./harmony.js";
import { addPart, addStave, clearChords, createScore, makeEvent } from "./score.js";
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

test("l'harmonisation peut ne couvrir que les notes choisies", () => {
  const score = createScore();
  writeTune(score, [
    { step: "c", octave: 4, lyric: "Do" },
    { step: "d", octave: 4, lyric: "ré" },
    { step: "e", octave: 4, lyric: "mi" },
    { step: "f", octave: 4, lyric: "fa" },
    { step: "g", octave: 4, lyric: "sol" },
  ]);
  const melodyId = score.staves[0].id;
  const events = score.measures.flatMap((measure) => measure.events[melodyId]);
  const keptId = events[4].id;
  const empty = harmonize(score, []);
  assert.equal(empty.ok, false);
  assert.match(empty.message, /Sélectionnez/);
  const result = harmonize(score, [events[0].id, events[1].id]);
  assert.equal(result.ok, true);
  assert.equal(result.count, 2);
  assert.match(result.message, /harmonisées/);
  const soprano = score.staves.find((stave) => stave.part === "soprano");
  const sopranoEvents = score.measures.flatMap((measure) => measure.events[soprano.id]);
  assert.equal(sopranoEvents[0].lyric, "Do");
  assert.equal(sopranoEvents[0].chord, "I");
  assert.equal(sopranoEvents[2].pitches[0].step, "e");
  assert.equal(sopranoEvents[2].lyric, "mi");
  assert.equal(sopranoEvents[2].chord || "", "");
  assert.equal(sopranoEvents[4].id, keptId);
  assert.equal(sopranoEvents[4].pitches[0].step, "g");
  assert.equal(sopranoEvents[4].lyric, "sol");
  const alto = score.staves.find((stave) => stave.part === "alto");
  const altoFirst = score.measures[0].events[alto.id];
  assert.equal(altoFirst.length, 4);
  assert.equal(altoFirst[0].rest, false);
  assert.equal(altoFirst[1].rest, false);
  assert.equal(altoFirst[2].rest, true);
  assert.equal(altoFirst[3].rest, true);
  assert.equal((score.measures[1].events[alto.id] || []).length, 0);
  const violin = score.staves.find((stave) => stave.part === "violin");
  assert.equal((score.measures[1].events[violin.id] || []).length, 0);
  assert.ok(midiOf(altoFirst[0].pitches[0], "C") < 60);
});

test("les notes choisies sur une autre portée deviennent la mélodie harmonisée", () => {
  const score = createScore();
  writeTune(score, [
    { step: "c", octave: 4 },
    { step: "d", octave: 4 },
    { step: "e", octave: 4 },
    { step: "f", octave: 4 },
  ]);
  const upper = score.staves[0].id;
  const lowerId = addStave(score, "bass");
  const lowerNotes = ["g", "a", "b", "c"].map((step, index) => {
    const event = makeEvent({
      pitches: [{ step, octave: index === 3 ? 5 : 4, accidental: null }],
      duration: "q",
    });
    score.measures[0].events[lowerId].push(event);
    return event;
  });
  const beforeUpper = score.measures[0].events[upper].map((event) => event.pitches[0].step).join("");
  const result = harmonize(score, [lowerNotes[0].id, lowerNotes[1].id]);
  assert.equal(result.ok, true);
  assert.equal(result.count, 2);
  assert.equal(score.measures[0].events[upper].map((event) => event.pitches[0].step).join(""), beforeUpper);
  const soprano = score.staves.find((stave) => stave.part === "soprano");
  const written = score.measures[0].events[soprano.id].filter((event) => !event.rest);
  assert.equal(written.length, 2);
  assert.equal(written[0].pitches[0].step, "g");
  assert.equal(written[1].pitches[0].step, "a");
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
  assert.match(result.message, /bleu/);
  assert.deepEqual(midisOf(score, "soprano").filter((midi) => midi != null), [72, 74]);
  assert.deepEqual(voiceFaults(score), []);
  const soprano = score.staves.find((stave) => stave.part === "soprano");
  const changed = ["alto", "tenor", "bass-voice"].flatMap((part) => {
    const stave = score.staves.find((item) => item.part === part);
    return score.measures.flatMap((measure) => measure.events[stave.id] || []);
  });
  assert.ok(changed.some((event) => event.correction));
  assert.match(result.notice.title, /corrigée/);
  assert.ok(result.notice.lines.some((line) => /parallèle|devient/i.test(line)));
  assert.ok(score.measures.every((measure) => (measure.events[soprano.id] || []).every((event) => !event.correction)));
  const again = correctHarmony(score);
  assert.equal(again.fixed, 0);
  assert.match(again.message, /déjà correcte/);
  assert.match(again.notice.title, /déjà correcte/);
  assert.match(again.notice.lines.join(" "), /Aucune note/);
  assert.ok(["alto", "tenor", "bass-voice"].every((part) => {
    const stave = score.staves.find((item) => item.part === part);
    return score.measures.every((measure) => (measure.events[stave.id] || []).every((event) => !event.correction));
  }));
});

test("la correction enlève la sensible doublée et la laisse en bleu", () => {
  const score = createScore();
  writeTune(score, [
    { step: "c", octave: 4 },
    { step: "d", octave: 4 },
    { step: "e", octave: 4 },
    { step: "f", octave: 4 },
    { step: "g", octave: 4 },
    { step: "a", octave: 4 },
    { step: "b", octave: 4 },
    { step: "c", octave: 5 },
  ]);
  harmonize(score);
  const before = ["alto", "tenor", "bass-voice"].map((part) => midisOf(score, part).join(",")).join("|");
  const result = correctHarmony(score);
  assert.equal(result.ok, true);
  const after = ["alto", "tenor", "bass-voice"].map((part) => midisOf(score, part).join(",")).join("|");
  assert.notEqual(after, before);
  assert.ok(result.colored > 0);
  assert.match(result.notice.lines.join(" "), /Sensible|devient/);
  const leading = 11;
  const lines = {
    s: midisOf(score, "soprano"),
    a: midisOf(score, "alto"),
    t: midisOf(score, "tenor"),
    b: midisOf(score, "bass-voice"),
  };
  lines.s.forEach((midi, index) => {
    if (midi == null || ((midi % 12) + 12) % 12 !== leading) return;
    const doubled = [lines.a[index], lines.t[index], lines.b[index]]
      .filter((note) => note != null && ((note % 12) + 12) % 12 === leading);
    assert.equal(doubled.length, 0);
  });
  assert.deepEqual(voiceFaults(score), []);
});

test("la correction demande les quatre voix", () => {
  const score = createScore();
  writeTune(score, [{ step: "c", octave: 4 }]);
  const result = correctHarmony(score);
  assert.equal(result.ok, false);
  assert.match(result.message, /quatre voix/);
  assert.match(result.notice.title, /impossible/);
  assert.match(result.notice.lines.join(" "), /quatre voix/);
});

test("les notes corrigées s'écrivent en bleu", async () => {
  const dom = new JSDOM("<!doctype html><html><body><div id='score'></div></body></html>");
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.HTMLElement = dom.window.HTMLElement;
  globalThis.SVGElement = dom.window.SVGElement;
  globalThis.Element = dom.window.Element;
  globalThis.Node = dom.window.Node;
  dom.window.SVGElement.prototype.getBBox = () => ({ x: 0, y: 0, width: 16, height: 16 });
  dom.window.HTMLElement.prototype.getBBox = () => ({ x: 0, y: 0, width: 16, height: 16 });
  const { renderScore } = await import("./render.js");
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
  const result = correctHarmony(score);
  assert.ok(result.colored > 0);
  const host = document.getElementById("score");
  renderScore(host, score, { width: 900 });
  const svg = host.querySelector("svg");
  assert.match(svg.innerHTML, /#2458a6/);
  assert.ok(svg.querySelector("[data-correction]"));
});

test("le chiffrage s'efface et les notes restent", () => {
  const score = createScore();
  writeTune(score, [
    { step: "c", octave: 4, lyric: "Do" },
    { step: "d", octave: 4, lyric: "Ré" },
    { step: "e", octave: 4, lyric: "Mi" },
    { step: "f", octave: 4, lyric: "Fa" },
  ]);
  assert.equal(harmonize(score).ok, true);
  const soprano = score.staves.find((stave) => stave.part === "soprano");
  const notes = score.measures.flatMap((measure) => measure.events[soprano.id]).filter((event) => !event.rest);
  assert.equal(notes[0].chord, "I");
  const step = notes[0].pitches[0].step;
  const cleared = clearChords(score, [notes[0].id]);
  assert.equal(cleared, 1);
  assert.equal(notes[0].chord, "");
  assert.ok(notes.slice(1).some((event) => event.chord));
  const rest = clearChords(score);
  assert.ok(rest >= 1);
  assert.ok(notes.every((event) => !event.chord));
  assert.equal(notes[0].lyric, "Do");
  assert.equal(notes[0].pitches[0].step, step);
  assert.equal(score.staves.some((stave) => stave.part === "alto"), true);
  assert.equal(clearChords(score), 0);
});
