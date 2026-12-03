import assert from "node:assert/strict";
import test from "node:test";
import { pitchFromMidi, transcribe } from "./sing.js";

function tone(freq, seconds, rate = 8000) {
  const data = new Float32Array(Math.floor(seconds * rate));
  for (let i = 0; i < data.length; i += 1) {
    data[i] = Math.sin((2 * Math.PI * freq * i) / rate) * 0.45;
  }
  return data;
}

function join(parts) {
  const length = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Float32Array(length);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

test("une mélodie chantée devient des notes et un silence", () => {
  const audio = join([
    tone(440, 0.62),
    new Float32Array(8000 * 0.5),
    tone(523.25, 0.62),
  ]);
  const notes = transcribe(audio, 8000, { tempo: 120, keySignature: "C" });
  const sung = notes.filter((note) => !note.rest);
  assert.equal(sung[0].pitch.step, "a");
  assert.equal(sung[0].pitch.octave, 4);
  assert.equal(sung[0].pitch.accidental, null);
  assert.ok(notes.some((note) => note.rest));
  const last = sung[sung.length - 1];
  assert.equal(last.pitch.step, "c");
  assert.equal(last.pitch.octave, 5);
});

test("l'armure décide du dièse ou du bémol", () => {
  assert.deepEqual(pitchFromMidi(66, "G"), { step: "f", octave: 4, accidental: null });
  assert.deepEqual(pitchFromMidi(70, "F"), { step: "b", octave: 4, accidental: null });
  assert.equal(pitchFromMidi(61, "C").accidental, "#");
});
