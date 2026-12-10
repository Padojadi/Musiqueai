import assert from "node:assert/strict";
import test from "node:test";
import { createExample, makeEvent, insertEvent } from "./score.js";
import { exportMidi } from "./midi.js";
import { buildPdf } from "./pdf.js";

function readVar(bytes, offset) {
  let value = 0;
  let cursor = offset;
  let byte = 0;
  do {
    byte = bytes[cursor];
    value = (value << 7) | (byte & 0x7f);
    cursor += 1;
  } while (byte & 0x80);
  return [value, cursor];
}

function parseMidi(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tracks = view.getUint16(10);
  const division = view.getUint16(12);
  let offset = 14;
  const parsed = [];
  for (let track = 0; track < tracks; track += 1) {
    offset += 4;
    const length = view.getUint32(offset);
    offset += 4;
    const end = offset + length;
    let tick = 0;
    const events = [];
    while (offset < end) {
      const [delta, next] = readVar(bytes, offset);
      offset = next;
      tick += delta;
      const status = bytes[offset];
      if (status === 0xff) {
        const kind = bytes[offset + 1];
        const [size, after] = readVar(bytes, offset + 2);
        const text = new TextDecoder().decode(bytes.slice(after, after + size));
        offset = after + size;
        events.push({ tick, status, kind, text });
      } else if ((status & 0xf0) === 0xc0 || (status & 0xf0) === 0xd0) {
        events.push({ tick, status, data: [bytes[offset + 1]] });
        offset += 2;
      } else {
        events.push({ tick, status, data: [bytes[offset + 1], bytes[offset + 2]] });
        offset += 3;
      }
    }
    parsed.push(events);
  }
  return { tracks, division, parsed };
}

test("le MIDI contient le tempo, le do et la durée d'une noire", () => {
  const score = createExample();
  const bytes = exportMidi(score);
  assert.equal(String.fromCharCode(...bytes.slice(0, 4)), "MThd");
  const midi = parseMidi(bytes);
  assert.equal(midi.division, 480);
  assert.ok(midi.parsed[0].some((event) => event.kind === 0x51));
  const texts = midi.parsed[0].filter((event) => event.kind === 0x03 || event.kind === 0x01);
  assert.deepEqual(texts.map((event) => event.text), ["Au clair de la lune", "Traditionnel", ""]);
  const notes = midi.parsed[1].filter((event) => (event.status & 0xf0) === 0x90);
  assert.equal(notes[0].data[0], 60);
  const off = midi.parsed[1].find((event) => (event.status & 0xf0) === 0x80 && event.data[0] === 60);
  assert.equal(off.tick - notes[0].tick, 480);
});

test("une percussion part sur le canal MIDI 10", () => {
  const score = createExample();
  score.staves[0].clef = "percussion";
  score.staves[0].instrument = "percussion";
  score.measures[0].events[score.staves[0].id] = [];
  insertEvent(score, score.staves[0].id, 0, 0, makeEvent({
    pitches: [{ step: "c", octave: 4, accidental: null }],
    duration: "q",
  }));
  const midi = parseMidi(exportMidi(score));
  const note = midi.parsed[1].find((event) => (event.status & 0xf0) === 0x90);
  assert.equal(note.status & 0x0f, 9);
});

test("le PDF embarque l'image de la partition", () => {
  const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xd9]);
  const pdf = buildPdf([{ width: 20, height: 10, jpeg }]);
  const text = new TextDecoder().decode(pdf);
  assert.equal(text.startsWith("%PDF-1.4"), true);
  assert.match(text, /\/DCTDecode/);
  assert.equal(text.endsWith("%%EOF"), true);
  assert.ok(pdf.includes(0xff) && pdf.includes(0xd8));
});

test("le PDF est une page portrait et l'image en occupe toute la surface", () => {
  const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xd9]);
  const pdf = buildPdf([{ width: 559, height: 806, jpeg }]);
  const text = new TextDecoder().decode(pdf);
  assert.match(text, /\/MediaBox \[0 0 595 842\]/);
  assert.match(text, /559\.00 0 0 806\.00 18\.00 18\.00 cm/);
});
