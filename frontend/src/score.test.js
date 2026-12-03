import assert from "node:assert/strict";
import test from "node:test";
import {
  addMeasure,
  addPart,
  addStave,
  buildTimeline,
  createExample,
  createScore,
  deleteEvent,
  exportAbc,
  exportMusicXml,
  insertEvent,
  makeEvent,
  setMeter,
  stepCursor,
  togglePitch,
} from "./score.js";

test("cinq noires débordent sur la mesure suivante", () => {
  const score = createScore();
  const staveId = score.staves[0].id;
  let id = null;
  for (let index = 0; index < 5; index += 1) {
    id = insertEvent(score, staveId, 0, index, makeEvent({
      pitches: [{ step: "c", octave: 4, accidental: null }],
      duration: "q",
    }));
  }
  assert.equal(score.measures[0].events[staveId].length, 4);
  assert.equal(score.measures[1].events[staveId].length, 1);
  deleteEvent(score, id);
  assert.equal(score.measures[1].events[staveId].length, 0);
});

test("un triolet de croches tient dans une noire", () => {
  const score = createScore();
  const staveId = score.staves[0].id;
  const group = "trio";
  for (let index = 0; index < 3; index += 1) {
    insertEvent(score, staveId, 0, index, makeEvent({
      pitches: [{ step: "e", octave: 4, accidental: null }],
      duration: "8",
      tupletGroup: group,
    }));
  }
  insertEvent(score, staveId, 0, 3, makeEvent({
    pitches: [{ step: "g", octave: 4, accidental: null }],
    duration: "h",
    dots: 1,
  }));
  assert.equal(score.measures[0].events[staveId].length, 4);
  assert.equal(score.measures[1].events[staveId].length, 0);
});

test("la reprise joue la section deux fois et la volta saute le premier passage", () => {
  const score = createScore();
  score.measures = score.measures.slice(0, 2);
  score.measures[0].startRepeat = true;
  score.measures[0].volta = 1;
  score.measures[1].endRepeat = true;
  score.measures[1].volta = 2;
  const timeline = buildTimeline(score);
  const played = timeline.measures.map((mark) => `${mark.measureIndex}:${mark.pass}`);
  assert.deepEqual(played, ["0:1", "1:2"]);

  const straight = createScore();
  straight.measures = straight.measures.slice(0, 2);
  straight.measures[0].startRepeat = true;
  straight.measures[1].endRepeat = true;
  const repeated = buildTimeline(straight).measures.map((mark) => mark.measureIndex);
  assert.deepEqual(repeated, [0, 1, 0, 1]);
});

test("l'exemple Au clair de la lune se joue, s'exporte et accepte un accord", () => {
  const score = createExample();
  const staveId = score.staves[0].id;
  assert.equal(score.measures.length, 8);
  assert.equal(score.measures.at(-1).endBar, "final");
  const timeline = buildTimeline(score);
  assert.equal(timeline.items[0].event.pitches[0].step, "c");
  assert.ok(timeline.total > 0);
  assert.match(exportAbc(score), /T:Au clair de la lune/);
  assert.match(exportAbc(score), /K:C/);
  assert.match(exportMusicXml(score), /Au clair de la lune/);
  assert.match(exportMusicXml(score), /<fifths>0<\/fifths>/);
  const event = score.measures[0].events[staveId][0];
  togglePitch(event, { step: "e", octave: 4, accidental: null }, score.keySignature);
  assert.equal(event.pitches.length, 2);
  addStave(score, "bass");
  setMeter(score, "3/4");
  assert.equal(score.timeSignature, "3/4");
  assert.equal(score.staves.length, 2);
  assert.ok(score.measures[0].events[score.staves[1].id]);
});

test("une nouvelle partition ouvre seize mesures, puis une de plus quand elles sont pleines", () => {
  const score = createScore();
  const staveId = score.staves[0].id;
  assert.equal(score.measures.length, 16);
  let cursor = { measureIndex: 0, eventIndex: 0 };
  for (let step = 0; step < 15; step += 1) {
    cursor = stepCursor(score, staveId, cursor, 1);
    assert.equal(cursor.extend, false);
  }
  assert.equal(cursor.measureIndex, 15);
  assert.equal(stepCursor(score, staveId, cursor, 1).extend, false);
  assert.equal(stepCursor(score, staveId, cursor, -1).measureIndex, 14);

  for (let measure = 0; measure < 16; measure += 1) {
    for (let index = 0; index < 4; index += 1) {
      insertEvent(score, staveId, measure, index, makeEvent({
        pitches: [{ step: "c", octave: 4, accidental: null }],
        duration: "q",
      }));
    }
  }
  assert.equal(score.measures.length, 16);
  const end = stepCursor(score, staveId, { measureIndex: 15, eventIndex: 4 }, 1);
  assert.equal(end.extend, true);
  addMeasure(score);
  assert.equal(score.measures.length, 17);
  const landed = stepCursor(score, staveId, { measureIndex: 15, eventIndex: 4 }, 1);
  assert.equal(landed.measureIndex, 16);
  assert.equal(landed.eventIndex, 0);
});

test("le chœur, le solo, l'orchestre et l'accompagnement ont chacun leur portée", () => {
  const score = createScore();
  addPart(score, "piano");
  addPart(score, "choir");
  addPart(score, "solo");
  addPart(score, "violin");
  assert.deepEqual(score.staves.map((stave) => stave.name), [
    "Mélodie", "Solo", "Soprano", "Alto", "Ténor", "Basse", "Violon", "Piano", "Piano",
  ]);
  const piano = score.staves.filter((stave) => stave.part === "piano");
  assert.deepEqual(piano.map((stave) => stave.clef), ["treble", "bass"]);
  assert.equal(piano[0].group, "accompaniment");
  assert.equal(score.staves.find((stave) => stave.part === "tenor").clef, "bass");
  assert.equal(score.staves.find((stave) => stave.part === "soprano").instrument, "voice");
  assert.ok(score.measures.every((measure) => measure.events[piano[1].id]));
  const soprano = score.staves.find((stave) => stave.part === "soprano");
  insertEvent(score, soprano.id, 0, 0, makeEvent({ pitches: [{ step: "c", octave: 5 }], duration: "q" }));
  const item = buildTimeline(score).items.find((entry) => entry.staveId === soprano.id);
  assert.equal(item.instrument, "voice");
  addPart(score, "violin");
  assert.equal(score.staves.filter((stave) => stave.part === "violin").at(-1).name, "Violon 2");
});
