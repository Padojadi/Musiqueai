import assert from "node:assert/strict";
import test from "node:test";
import {
  INSTRUMENTS,
  beatUnits,
  chantHold,
  chantMoments,
  eventUnits,
  heardInstrument,
  measureUnits,
  midiOf,
  noteLine,
  pitchFromNoteLine,
  closestPitch,
  signatureMap,
  stepPitch,
  stepSemitone,
} from "./theory.js";

test("la noire vaut 96 et la mesure à 4/4 en contient quatre", () => {
  assert.equal(eventUnits({ duration: "q", dots: 0 }), 96);
  assert.equal(eventUnits({ duration: "64", dots: 0 }), 6);
  assert.equal(eventUnits({ duration: "128", dots: 0 }), 3);
  assert.equal(measureUnits("4/4"), 384);
  assert.equal(measureUnits("6/8"), 288);
  assert.equal(measureUnits("2/2"), 384);
  assert.equal(beatUnits("6/8"), 144);
  assert.equal(beatUnits("4/4"), 96);
});

test("la psalmodie tient le texte, le neume se chante note après note", () => {
  assert.equal(chantHold({ neume: "psalm", lyric: "Le Seigneur est" }), 3);
  assert.equal(chantHold({ neume: "psalm", lyric: "" }), 1);
  assert.equal(chantHold({ neume: "punctum", lyric: "Le Seigneur" }), 1);
  const podatus = chantMoments({
    neume: "podatus",
    pitches: [{ step: "c", octave: 4 }, { step: "e", octave: 4 }],
  }, 1, 0.5);
  assert.equal(podatus.length, 2);
  assert.equal(podatus[0].when, 1);
  assert.equal(podatus[1].when, 1.25);
  assert.equal(podatus[0].lyric, true);
  assert.equal(podatus[1].lyric, false);
  const chord = chantMoments({
    pitches: [{ step: "c", octave: 4 }, { step: "e", octave: 4 }],
  }, 1, 0.5);
  assert.equal(chord[0].when, chord[1].when);
});

test("le point et le triolet réduisent ou allongent la durée", () => {
  assert.equal(eventUnits({ duration: "q", dots: 1 }, false), 144);
  assert.equal(eventUnits({ duration: "h", dots: 2 }, false), 336);
  assert.equal(eventUnits({ duration: "8", dots: 0, tupletGroup: "t" }, true), 32);
});

test("les hauteurs suivent l'armure et le nom MIDI", () => {
  assert.equal(midiOf({ step: "c", octave: 4 }, "C"), 60);
  assert.equal(midiOf({ step: "a", octave: 4 }, "C"), 69);
  assert.equal(midiOf({ step: "f", octave: 4 }, "G"), 66);
  assert.deepEqual(signatureMap("Eb"), { b: "b", e: "b", a: "b" });
  assert.deepEqual(signatureMap("Am"), {});
  assert.equal(midiOf({ step: "f", octave: 4, accidental: "n" }, "G"), 65);
});

test("l'écoute propose le piano, l'orgue, les vents et les cordes", () => {
  for (const group of ["piano", "organ", "wind", "strings"]) {
    assert.ok(INSTRUMENTS.some((item) => item.group === group && item.program >= 0 && item.timbre));
  }
  assert.ok(INSTRUMENTS.some((item) => item.id === "organ-bourdon"));
  assert.ok(INSTRUMENTS.some((item) => item.id === "harpsichord"));
  assert.ok(INSTRUMENTS.some((item) => item.id === "clarinet"));
  assert.ok(INSTRUMENTS.some((item) => item.id === "cello"));
  for (const singer of ["melody", "solo", "soprano", "alto", "tenor", "bass"]) {
    assert.ok(INSTRUMENTS.some((item) => item.id === singer && item.group === "singers"));
  }
  const score = { instrument: "piano", playbackInstrument: "flute" };
  assert.equal(heardInstrument(score, { instrument: "voice", clef: "treble" }), "flute");
  assert.equal(heardInstrument(score, { instrument: "percussion", clef: "percussion" }), "percussion");
  assert.equal(heardInstrument({ instrument: "violin" }, { clef: "treble" }), "violin");
});

test("la note suivante reste à la hauteur de la précédente", () => {
  assert.deepEqual(closestPitch("c", null, { step: "c", octave: 5 }), { step: "c", octave: 5, accidental: null });
  assert.deepEqual(closestPitch("d", null, { step: "c", octave: 4 }), { step: "d", octave: 4, accidental: null });
  assert.deepEqual(closestPitch("c", null, { step: "b", octave: 4 }), { step: "c", octave: 5, accidental: null });
  assert.deepEqual(closestPitch("e", null, null), { step: "e", octave: 4, accidental: null });
});

test("un pas diatonique et un clic sur la portée retrouvent la même note", () => {
  assert.deepEqual(stepPitch({ step: "b", octave: 4 }, 1), { step: "c", octave: 5, accidental: null });
  assert.deepEqual(stepPitch({ step: "c", octave: 4 }, -1), { step: "b", octave: 3, accidental: null });
  assert.deepEqual(stepSemitone({ step: "c", octave: 4, accidental: null }, 1, "C"), { step: "c", octave: 4, accidental: "#" });
  assert.deepEqual(stepSemitone({ step: "f", octave: 4, accidental: null }, 1, "G"), { step: "g", octave: 4, accidental: null });
  assert.equal(midiOf(stepSemitone({ step: "c", octave: 4 }, 1, "C"), "C"), midiOf({ step: "c", octave: 4 }, "C") + 1);
  assert.deepEqual(stepSemitone({ step: "c", octave: 4, accidental: null }, 1, "C"), { step: "c", octave: 4, accidental: "#" });
  assert.deepEqual(stepSemitone({ step: "f", octave: 4, accidental: "n" }, 1, "G"), { step: "f", octave: 4, accidental: null });
  assert.equal(midiOf(stepSemitone({ step: "f", octave: 4, accidental: "n" }, 1, "G"), "G"), midiOf({ step: "f", octave: 4, accidental: "n" }, "G") + 1);
  assert.deepEqual(stepSemitone({ step: "f", octave: 4, accidental: null }, 1, "G"), { step: "g", octave: 4, accidental: null });
  assert.equal(midiOf(stepSemitone({ step: "c", octave: 4 }, 1, "C"), "C"), midiOf({ step: "c", octave: 4 }, "C") + 1);
  for (const clef of ["treble", "bass", "alto", "tenor"]) {
    for (const step of ["c", "d", "e", "f", "g", "a", "b"]) {
      for (const octave of [3, 4, 5]) {
        const pitch = { step, octave, accidental: null };
        assert.deepEqual(pitchFromNoteLine(noteLine(pitch, clef), clef), pitch);
      }
    }
  }
});
