import assert from "node:assert/strict";
import test from "node:test";
import {
  addChordPitch,
  addMeasure,
  addPart,
  addStaffGroup,
  addInstruments,
  addInstrumentSide,
  addPrelude,
  addInterlude,
  scoreLines,
  borrowInto,
  passageSpans,
  staveOnMeasure,
  systemIndex,
  addWriting,
  cartoucheOf,
  cartoucheStyleAt,
  creditStyleOf,
  styleCartouche,
  styleCartoucheSelection,
  styleCredit,
  writeCartouche,
  isInstrumentStave,
  removeInstrumentStaves,
  removeSystems,
  addStave,
  combineVoices,
  separateVoices,
  buildTimeline,
  capturePassage,
  cloneEvents,
  copyLyricLine,
  createExample,
  createScore,
  deleteEvent,
  deleteEvents,
  deleteMeasures,
  deleteWriting,
  exportAbc,
  exportJson,
  exportMusicXml,
  insertEvent,
  insertMeasures,
  nameVoices,
  insertEvents,
  insertionAfter,
  pastePassage,
  makeEvent,
  moveWriting,
  restEvents,
  removeChordPitch,
  hideRests,
  restMeasures,
  mergeScores,
  neighborNote,
  nextLyricLine,
  endSongLine,
  songEndMeasure,
  pasteLyricLine,
  readLyric,
  lyricToSing,
  lyricAt,
  setMeter,
  shiftEvent,
  shiftPitch,
  staveNotes,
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
  score.arranger = "Durand";
  assert.deepEqual(Object.keys(JSON.parse(exportJson(score))).slice(0, 3), ["title", "composer", "arranger"]);
  const xml = exportMusicXml(score);
  assert.match(xml, /justify="center"/);
  assert.match(xml, /type="arranger"/);
  assert.match(xml, /Durand/);
  const composerAt = xml.indexOf("credit-type>composer");
  const arrangerAt = xml.indexOf("credit-type>arranger");
  const composerY = Number(xml.slice(composerAt, composerAt + 200).match(/default-y="([\d.]+)"/)[1]);
  const arrangerY = Number(xml.slice(arrangerAt, arrangerAt + 200).match(/default-y="([\d.]+)"/)[1]);
  assert.ok(arrangerY < composerY);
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

test("après une note, le curseur attend la suivante dans la mesure", () => {
  const score = createScore();
  const staveId = score.staves[0].id;
  const id = insertEvent(score, staveId, 0, 0, makeEvent({
    pitches: [{ step: "c", octave: 4, accidental: null }],
    duration: "q",
  }));
  const next = insertionAfter(score, staveId, id);
  assert.deepEqual(next, { measureIndex: 0, eventIndex: 1 });
  const stayed = stepCursor(score, staveId, next, 1);
  assert.equal(stayed.measureIndex, 0);
  assert.equal(stayed.eventIndex, 1);
  assert.equal(stayed.extend, false);

  for (let index = 1; index < 4; index += 1) {
    insertEvent(score, staveId, 0, index, makeEvent({
      pitches: [{ step: "d", octave: 4, accidental: null }],
      duration: "q",
    }));
  }
  const full = stepCursor(score, staveId, { measureIndex: 0, eventIndex: 4 }, 1);
  assert.deepEqual({ measureIndex: full.measureIndex, eventIndex: full.eventIndex }, { measureIndex: 1, eventIndex: 0 });
  const last = staveNotes(score, staveId).at(-1);
  assert.deepEqual(insertionAfter(score, staveId, last.event.id), { measureIndex: 1, eventIndex: 0 });
});

test("les flèches choisissent la note suivante et la précédente", () => {
  const score = createScore();
  const staveId = score.staves[0].id;
  for (const step of ["c", "d", "e"]) {
    insertEvent(score, staveId, 0, staveNotes(score, staveId).length, makeEvent({
      pitches: [{ step, octave: 4, accidental: null }],
      duration: "q",
    }));
  }
  const notes = staveNotes(score, staveId);
  const afterLast = { measureIndex: 0, eventIndex: 3 };
  assert.equal(neighborNote(notes, afterLast, -1, -1), 2);
  assert.equal(neighborNote(notes, afterLast, 2, -1), 1);
  assert.equal(neighborNote(notes, afterLast, 1, 1), 2);
  assert.equal(neighborNote(notes, afterLast, 2, 1), -1);
  assert.equal(neighborNote(notes, { measureIndex: 0, eventIndex: 0 }, -1, 1), 0);
});

test("les notes sélectionnées montent ensemble d'un degré", () => {
  const score = createScore();
  const staveId = score.staves[0].id;
  const ids = ["c", "e", "g"].map((step, index) => insertEvent(score, staveId, 0, index, makeEvent({
    pitches: [{ step, octave: 4, accidental: null }],
    duration: "q",
  })));
  for (const id of ids) shiftEvent(score, id, 1);
  assert.deepEqual(
    staveNotes(score, staveId).map((note) => note.event.pitches[0].step),
    ["d", "f", "a"],
  );
  shiftEvent(score, ids[0], -1);
  assert.equal(staveNotes(score, staveId)[0].event.pitches[0].step, "c");
  assert.equal(staveNotes(score, staveId)[1].event.pitches[0].step, "f");
});

test("effacer des notes laisse les suivantes dans leur mesure", () => {
  const score = createScore();
  const staveId = score.staves[0].id;
  const ids = [];
  for (let index = 0; index < 5; index += 1) {
    ids.push(insertEvent(score, staveId, 0, index, makeEvent({
      pitches: [{ step: "c", octave: 4, accidental: null }],
      duration: "q",
    })));
  }
  const measuresBefore = score.measures.length;
  assert.equal(score.measures[0].events[staveId].length, 4);
  assert.equal(score.measures[1].events[staveId][0].id, ids[4]);
  restEvents(score, staveId, [ids[0], ids[1]]);
  assert.equal(score.measures.length, measuresBefore);
  assert.equal(score.measures[0].events[staveId].length, 4);
  assert.equal(score.measures[0].events[staveId][0].rest, true);
  assert.equal(score.measures[0].events[staveId][1].rest, true);
  assert.equal(score.measures[0].events[staveId][0].duration, "q");
  assert.equal(score.measures[0].events[staveId][2].id, ids[2]);
  assert.equal(score.measures[0].events[staveId][3].id, ids[3]);
  assert.equal(score.measures[1].events[staveId][0].id, ids[4]);
  assert.equal(score.measures[1].events[staveId][0].pitches[0].step, "c");
  restMeasures(score, 0, 0);
  assert.equal(score.measures.length, measuresBefore);
  assert.ok(score.measures[0].events[staveId].every((event) => event.rest));
  assert.equal(score.measures[1].events[staveId][0].id, ids[4]);
  assert.equal(score.measures[0].events[staveId][0].placeholder, true);
  const written = makeEvent({ rest: true, duration: "q" });
  insertEvent(score, staveId, 2, 0, written);
  const hidden = hideRests(score, staveId);
  assert.equal(hidden, 4);
  assert.ok(score.measures[0].events[staveId].every((event) => event.hidden));
  assert.equal(score.measures[2].events[staveId][0].hidden, undefined);
  assert.equal(score.measures[0].events[staveId][2].id, ids[2]);
  assert.equal(score.measures[1].events[staveId][0].id, ids[4]);
  const again = hideRests(score, null, [score.measures[2].events[staveId][0].id]);
  assert.equal(again, 1);
  assert.equal(score.measures[2].events[staveId][0].hidden, true);
  assert.equal(score.measures[1].events[staveId][0].pitches[0].step, "c");
});

test("un ensemble de notes se copie, se colle et s'efface", () => {
  const score = createScore();
  const staveId = score.staves[0].id;
  for (const step of ["c", "d", "e", "f"]) {
    insertEvent(score, staveId, 0, staveNotes(score, staveId).length, makeEvent({
      pitches: [{ step, octave: 4, accidental: null }],
      duration: "q",
    }));
  }
  const notes = staveNotes(score, staveId);
  const chosen = notes.slice(1, 3).map((note) => note.event);
  const copies = cloneEvents(chosen);
  assert.equal(copies[0].pitches[0].step, "d");
  assert.notEqual(copies[0].id, chosen[0].id);
  deleteEvents(score, staveId, chosen.map((event) => event.id));
  assert.deepEqual(staveNotes(score, staveId).map((note) => note.event.pitches[0].step), ["c", "f"]);
  insertEvents(score, staveId, 0, 1, copies);
  assert.deepEqual(staveNotes(score, staveId).map((note) => note.event.pitches[0].step), ["c", "d", "e", "f"]);

  const tuplet = ["c", "d", "e"].map((step) => makeEvent({
    pitches: [{ step, octave: 4, accidental: null }],
    duration: "8",
    tupletGroup: "trio",
  }));
  assert.equal(cloneEvents(tuplet.slice(0, 2))[0].tupletGroup, null);
  const whole = cloneEvents(tuplet);
  assert.equal(whole[0].tupletGroup, whole[2].tupletGroup);
  assert.notEqual(whole[0].tupletGroup, "trio");
});

test("un double clic ajoute une note sur la même voix", () => {
  const event = makeEvent({
    pitches: [{ step: "c", octave: 4, accidental: null }],
    duration: "q",
    voice: 1,
    lyric: "do",
  });
  addChordPitch(event, { step: "e", octave: 4, accidental: null }, "C");
  assert.deepEqual(event.pitches.map((pitch) => pitch.step), ["c", "e"]);
  assert.equal(event.voice, 1);
  assert.equal(event.lyric, "do");
  const alone = makeEvent({ pitches: [{ step: "c", octave: 4, accidental: null }], voice: 2 });
  addChordPitch(alone, { step: "c", octave: 4, accidental: null }, "C");
  assert.deepEqual(alone.pitches.map((pitch) => `${pitch.step}${pitch.octave}`), ["c4", "d4"]);
  assert.equal(alone.voice, 2);
  const chord = makeEvent({
    pitches: [{ step: "e", octave: 4, accidental: null }, { step: "c", octave: 4, accidental: null }],
  });
  addChordPitch(chord, { step: "e", octave: 4, accidental: null }, "C");
  assert.deepEqual(chord.pitches.map((pitch) => pitch.step), ["c", "e", "f"]);
  addChordPitch(chord, { step: "c", octave: 4, accidental: null }, "C");
  assert.equal(chord.pitches[0].step, "b");
  assert.equal(chord.pitches[0].octave, 3);
});

test("une note d'accord s'efface seule", () => {
  const event = makeEvent({
    pitches: [
      { step: "c", octave: 4, accidental: null },
      { step: "e", octave: 4, accidental: null },
    ],
    lyric: "Au",
  });
  assert.equal(removeChordPitch(event, 1), true);
  assert.deepEqual(event.pitches.map((pitch) => pitch.step), ["c"]);
  assert.equal(event.lyric, "Au");
  assert.equal(removeChordPitch(event, 0), false);
  assert.equal(event.pitches.length, 1);
});

test("une note de l'accord monte seule", () => {
  const event = makeEvent({
    pitches: [
      { step: "e", octave: 4, accidental: null },
      { step: "c", octave: 4, accidental: null },
      { step: "g", octave: 4, accidental: null },
    ],
  });
  event.pitches = event.pitches.slice().sort((a, b) => a.step.charCodeAt(0) - b.step.charCodeAt(0));
  const index = shiftPitch(event, 2, 1, "C");
  assert.equal(event.pitches[0].step, "c");
  assert.equal(event.pitches[1].step, "e");
  assert.equal(event.pitches[index].step, "a");
  assert.equal(event.pitches[index].octave, 4);
  const back = shiftPitch(event, index, -1, "C");
  assert.equal(event.pitches[back].step, "g");
  assert.deepEqual(event.pitches.map((pitch) => pitch.step), ["c", "e", "g"]);
});

test("un passage se copie sur toutes les portées et se recolle plus loin", () => {
  const score = createScore();
  const upper = score.staves[0].id;
  const lower = addStave(score, "bass");
  const write = (staveId, measureIndex, step, octave) => insertEvent(score, staveId, measureIndex, 0, makeEvent({
    pitches: [{ step, octave, accidental: null }],
    duration: "q",
    lyric: `${step}${measureIndex}`,
  }));
  write(upper, 0, "c", 5);
  write(upper, 1, "d", 5);
  write(lower, 0, "e", 3);
  write(lower, 1, "f", 3);
  score.measures[0].startRepeat = true;
  score.measures[1].endRepeat = true;
  score.measures[1].volta = 1;
  const before = score.measures.length;
  const passage = capturePassage(score, 0, 1);
  const placed = pastePassage(score, 4, passage);
  assert.equal(placed.at, 4);
  assert.equal(placed.count, 2);
  assert.equal(score.measures.length, before + 2);
  assert.equal(score.measures[0].events[upper][0].pitches[0].step, "c");
  assert.equal(score.measures[4].events[upper][0].pitches[0].step, "c");
  assert.equal(score.measures[5].events[upper][0].lyric, "d1");
  assert.equal(score.measures[4].events[lower][0].pitches[0].step, "e");
  assert.equal(score.measures[5].events[lower][0].pitches[0].step, "f");
  assert.equal(score.measures[4].startRepeat, true);
  assert.equal(score.measures[5].endRepeat, true);
  assert.equal(score.measures[5].volta, 1);
  assert.notEqual(score.measures[4].events[upper][0].id, score.measures[0].events[upper][0].id);
  const again = pastePassage(score, 4, passage);
  assert.equal(again.at, 4);
  assert.notEqual(score.measures[4].events[upper][0].id, score.measures[6].events[upper][0].id);
  deleteMeasures(score, 4, 5);
  assert.equal(score.measures[4].events[upper][0].pitches[0].step, "c");
  assert.equal(score.measures.length, before + 2);
});

test("le chœur, le solo, l'orchestre et l'accompagnement ont chacun leur portée", () => {
  const score = createScore();
  addPart(score, "piano");
  addPart(score, "choir");
  addPart(score, "solo");
  addPart(score, "violin");
  assert.deepEqual(score.staves.map((stave) => stave.name), [
    "Mélodie", "Soliste", "Soprano", "Alto", "Tenor", "Basse", "Violon", "Piano", "Piano",
  ]);
  const piano = score.staves.filter((stave) => stave.part === "piano");
  assert.deepEqual(piano.map((stave) => stave.clef), ["treble", "bass"]);
  assert.equal(piano[0].group, "accompaniment");
  assert.equal(score.staves.find((stave) => stave.part === "tenor").clef, "bass");
  assert.equal(score.staves.find((stave) => stave.part === "soprano").instrument, "soprano");
  assert.ok(score.measures.every((measure) => measure.events[piano[1].id]));
  const soprano = score.staves.find((stave) => stave.part === "soprano");
  insertEvent(score, soprano.id, 0, 0, makeEvent({ pitches: [{ step: "c", octave: 5 }], duration: "q" }));
  const item = buildTimeline(score).items.find((entry) => entry.staveId === soprano.id);
  assert.equal(item.instrument, "soprano");
  addPart(score, "violin");
  assert.equal(score.staves.filter((stave) => stave.part === "violin").at(-1).name, "Violon 2");

  const gathered = createScore();
  gathered.staves = [];
  addPart(gathered, "choir");
  const upper = gathered.staves.find((stave) => stave.part === "soprano");
  const middle = gathered.staves.find((stave) => stave.part === "alto");
  const lower = gathered.staves.find((stave) => stave.part === "tenor");
  insertEvent(gathered, upper.id, 0, 0, makeEvent({ pitches: [{ step: "e", octave: 5 }], duration: "q" }));
  insertEvent(gathered, middle.id, 0, 0, makeEvent({ pitches: [{ step: "c", octave: 4 }], duration: "q" }));
  insertEvent(gathered, lower.id, 0, 0, makeEvent({ pitches: [{ step: "g", octave: 3 }], duration: "q" }));
  const combined = combineVoices(gathered, upper.id);
  assert.ok(combined.women);
  assert.ok(combined.men);
  assert.equal(gathered.staves.find((stave) => stave.id === combined.women).name, "Voix de femmes");
  assert.equal(gathered.staves.find((stave) => stave.id === combined.men).name, "Voix d'hommes");
  const women = gathered.measures[0].events[combined.women];
  assert.deepEqual(women.map((event) => event.voice), [1, 2]);
  const together = buildTimeline(gathered).items.filter((item) => item.staveId === combined.women);
  assert.equal(together[0].start, together[1].start);
  assert.equal(gathered.staves.some((stave) => stave.part === "alto" || stave.part === "tenor"), false);
  assert.equal(separateVoices(gathered), true);
  assert.deepEqual(gathered.staves.map((stave) => stave.part), ["soprano", "alto", "tenor", "bass-voice"]);
  assert.equal(gathered.staves.find((stave) => stave.part === "soprano").name, "Soprano");
  assert.equal(gathered.staves.find((stave) => stave.part === "alto").name, "Alto");
  assert.equal(gathered.staves.find((stave) => stave.part === "tenor").name, "Tenor");
  assert.equal(gathered.staves.find((stave) => stave.part === "bass-voice").name, "Basse");
  const restoredSoprano = gathered.staves.find((stave) => stave.part === "soprano");
  const restoredAlto = gathered.staves.find((stave) => stave.part === "alto");
  const restoredTenor = gathered.staves.find((stave) => stave.part === "tenor");
  assert.equal(gathered.measures[0].events[restoredSoprano.id][0].pitches[0].step, "e");
  assert.equal(gathered.measures[0].events[restoredAlto.id][0].pitches[0].step, "c");
  assert.equal(gathered.measures[0].events[restoredTenor.id][0].pitches[0].step, "g");
  assert.equal(gathered.measures[0].events[restoredSoprano.id][0].voice, undefined);
  assert.equal(separateVoices(gathered), false);
});

test("les portées s'ajoutent une par une, par groupe de chœur, ou toutes ensemble", () => {
  const score = createScore();
  addPart(score, "violin");
  const strings = addStaffGroup(score, "strings");
  assert.deepEqual(strings.map((id) => score.staves.find((stave) => stave.id === id).part), ["viola", "cello", "contrabass"]);
  assert.equal(addStaffGroup(score, "strings").length, 0);
  addPart(score, "violin");
  assert.equal(score.staves.filter((stave) => stave.part === "violin").at(-1).name, "Violon 2");

  const women = addStaffGroup(score, "women");
  assert.deepEqual(women.map((id) => score.staves.find((stave) => stave.id === id).name), ["Soprano", "Alto"]);
  const men = addStaffGroup(score, "men");
  assert.deepEqual(men.map((id) => score.staves.find((stave) => stave.id === id).name), ["Tenor", "Basse"]);
  const secondWomen = addStaffGroup(score, "women");
  assert.deepEqual(secondWomen.map((id) => score.staves.find((stave) => stave.id === id).name), [
    "Chœur 2 · Soprano", "Chœur 2 · Alto",
  ]);
  const secondMen = addStaffGroup(score, "men");
  assert.deepEqual(secondMen.map((id) => score.staves.find((stave) => stave.id === id).name), [
    "Chœur 2 · Tenor", "Chœur 2 · Basse",
  ]);
  const third = addStaffGroup(score, "choir-next");
  assert.deepEqual(third.map((id) => score.staves.find((stave) => stave.id === id).name), [
    "Chœur 3 · Soprano", "Chœur 3 · Alto", "Chœur 3 · Tenor", "Chœur 3 · Basse",
  ]);
  const order = score.staves.map((stave) => stave.name);
  assert.ok(order.indexOf("Basse") < order.indexOf("Chœur 2 · Soprano"));
  assert.ok(order.indexOf("Chœur 2 · Basse") < order.indexOf("Chœur 3 · Soprano"));
  assert.ok(order.indexOf("Chœur 3 · Basse") < order.indexOf("Violon"));
  nameVoices(score);
  assert.equal(score.staves.find((stave) => stave.choir === 2 && stave.part === "soprano").name, "Chœur 2 · Soprano");

  const full = createScore();
  const everyone = addStaffGroup(full, "all");
  assert.ok(everyone.length > 10);
  assert.deepEqual(
    full.staves.filter((stave) => stave.part === "piano").map((stave) => stave.clef),
    ["treble", "bass"],
  );
  assert.equal(addStaffGroup(full, "instruments").length, 0);
  assert.equal(addStaffGroup(full, "all").length, 0);
  assert.equal(full.staves.filter((stave) => stave.part === "violin").length, 1);
});

test("un instrument retiré peut revenir, seul ou avec son groupe", () => {
  const score = createScore();
  addPart(score, "violin");
  addPart(score, "piano");
  removeInstrumentStaves(score);
  assert.equal(score.staves.some(isInstrumentStave), false);
  const violin = addInstruments(score, "violin");
  assert.equal(violin.length, 1);
  assert.equal(score.staves.filter((stave) => stave.part === "violin").length, 1);
  assert.equal(addInstruments(score, "violin").length, 1);
  assert.equal(score.staves.filter((stave) => stave.part === "violin").length, 2);
  const strings = addInstruments(score, "group:strings");
  assert.equal(strings.length, 3);
  assert.ok(score.staves.some((stave) => stave.part === "cello"));
  assert.equal(addInstruments(score, "group:strings").length, 0);
  assert.equal(addInstruments(score, "group:choir").length, 0);
  assert.equal(addInstruments(score, "soprano").length, 0);
});

test("un instrument s'ajoute à un système, à plusieurs, ou à tous", () => {
  const score = createScore();
  const one = addInstruments(score, "violin", [1]);
  const violin = score.staves.find((stave) => stave.id === one[0]);
  assert.deepEqual(violin.spans, [{ from: 0, to: 3 }]);
  assert.equal(staveOnMeasure(violin, 0), true);
  assert.equal(staveOnMeasure(violin, 4), false);
  assert.equal(systemIndex(score, 4), 2);
  const several = addInstruments(score, "flute", [2, 4]);
  const flute = score.staves.find((stave) => stave.id === several[0]);
  assert.deepEqual(flute.spans, [{ from: 4, to: 7 }, { from: 12, to: 15 }]);
  const extended = addInstruments(score, "violin", [2]);
  assert.deepEqual(extended, one);
  assert.deepEqual(violin.spans, [{ from: 0, to: 7 }]);
  const second = addInstruments(score, "violin", [1]);
  assert.notEqual(second[0], one[0]);
  assert.equal(score.staves.filter((stave) => stave.part === "violin").length, 2);
  const brass = addInstruments(score, "group:brass", [3]);
  assert.equal(brass.length, 4);
  assert.ok(score.staves.filter((stave) => brass.includes(stave.id)).every((stave) => (
    stave.spans.length === 1 && stave.spans[0].from === 8 && stave.spans[0].to === 11
  )));
  const everywhere = addInstruments(score, "oboe");
  assert.equal(score.staves.find((stave) => stave.id === everywhere[0]).spans, undefined);
  insertEvent(score, violin.id, 0, 0, makeEvent({ pitches: [{ step: "g", octave: 4 }], duration: "q" }));
  insertEvent(score, violin.id, 6, 0, makeEvent({ pitches: [{ step: "a", octave: 4 }], duration: "q" }));
  const before = buildTimeline(score).items.filter((item) => item.staveId === violin.id && !item.event.rest);
  assert.deepEqual(before.map((item) => item.measureIndex), [0, 6]);
  violin.spans = [{ from: 4, to: 7 }];
  const after = buildTimeline(score).items.filter((item) => item.staveId === violin.id && !item.event.rest);
  assert.deepEqual(after.map((item) => item.measureIndex), [6]);
  insertMeasures(score, 0, 4);
  assert.deepEqual(violin.spans, [{ from: 8, to: 11 }]);
});

test("un prélude d'instruments s'ajoute au début d'un chant déjà écrit", () => {
  const score = createScore();
  const melody = score.staves[0].id;
  insertEvent(score, melody, 0, 0, makeEvent({ pitches: [{ step: "c", octave: 4 }], duration: "q", lyric: "Au" }));
  const before = score.measures.length;
  const placed = addPrelude(score, "violin");
  assert.equal(placed.count, 4);
  assert.equal(score.measures.length, before + 4);
  assert.equal(score.measures[4].events[melody][0].lyric, "Au");
  assert.equal(staveOnMeasure(score.staves[0], 0), false);
  assert.equal(staveOnMeasure(score.staves[0], 4), true);
  const violin = score.staves.find((stave) => stave.part === "violin");
  assert.equal(staveOnMeasure(violin, 0), true);
  assert.equal(staveOnMeasure(violin, 4), false);
  const group = createScore();
  insertEvent(group, group.staves[0].id, 0, 0, makeEvent({ pitches: [{ step: "d", octave: 4 }], duration: "q" }));
  const strings = addPrelude(group, "group:strings");
  assert.equal(strings.ids.length, 4);
  assert.equal(group.measures[4].events[group.staves[0].id][0].pitches[0].step, "d");
  assert.ok(group.staves.filter((stave) => stave.part === "cello").every((stave) => staveOnMeasure(stave, 0) && !staveOnMeasure(stave, 4)));
  assert.equal(addPrelude(score, "soprano"), null);
  const together = createScore();
  const both = addPrelude(together, "violin", 4, true);
  const piano = together.staves.filter((stave) => stave.part === "piano");
  assert.equal(piano.length, 2);
  assert.deepEqual(piano.map((stave) => stave.clef), ["treble", "bass"]);
  assert.ok(piano.every((stave) => staveOnMeasure(stave, 0) && !staveOnMeasure(stave, 4)));
  assert.ok(together.staves.some((stave) => stave.part === "violin" && staveOnMeasure(stave, 0)));
  assert.equal(both.ids.length, 3);
  const lined = createScore();
  addPrelude(lined, "violin", null, false, 2);
  assert.equal(lined.preludeMeasures, 4);
  assert.equal(lined.preludePerLine, 2);
  assert.deepEqual(scoreLines(lined, 4).slice(0, 3), [
    { from: 0, count: 2 },
    { from: 2, count: 2 },
    { from: 4, count: 4 },
  ]);
  const wide = createScore();
  addPrelude(wide, "violin", null, false, 6);
  assert.equal(wide.preludeMeasures, 6);
  assert.deepEqual(scoreLines(wide, 4)[0], { from: 0, count: 6 });
  assert.deepEqual(scoreLines(wide, 4)[1], { from: 6, count: 4 });
  const wideViolin = wide.staves.find((stave) => stave.part === "violin");
  assert.equal(staveOnMeasure(wideViolin, 5), true);
  assert.equal(staveOnMeasure(wideViolin, 6), false);
  assert.equal(staveOnMeasure(wide.staves[0], 5), false);
  assert.equal(staveOnMeasure(wide.staves[0], 6), true);
  assert.equal(removeSystems(wide, [1]), 6);
  assert.equal(wide.preludeMeasures, 0);
  assert.equal(wide.preludePerLine, undefined);
});

test("un intermède d'instruments s'insère entre deux systèmes", () => {
  const score = createScore();
  const melody = score.staves[0].id;
  insertEvent(score, melody, 0, 0, makeEvent({ pitches: [{ step: "c", octave: 4 }], duration: "q", lyric: "Au" }));
  insertEvent(score, melody, 4, 0, makeEvent({ pitches: [{ step: "d", octave: 4, accidental: "#" }], duration: "q", lyric: "clair" }));
  const placed = addInterlude(score, "violin", 1, 4, true);
  assert.equal(placed.at, 4);
  assert.equal(placed.count, 4);
  assert.equal(score.measures.length, 20);
  assert.equal(score.measures[0].events[melody][0].lyric, "Au");
  assert.equal(score.measures[8].events[melody][0].lyric, "clair");
  assert.equal(score.measures[8].events[melody][0].pitches[0].accidental, "#");
  assert.equal(staveOnMeasure(score.staves[0], 3), true);
  assert.equal(staveOnMeasure(score.staves[0], 4), false);
  assert.equal(staveOnMeasure(score.staves[0], 8), true);
  const violin = score.staves.find((stave) => stave.part === "violin");
  assert.equal(staveOnMeasure(violin, 4), true);
  assert.equal(staveOnMeasure(violin, 8), false);
  const piano = score.staves.filter((stave) => stave.part === "piano");
  assert.equal(piano.length, 2);
  assert.ok(piano.every((stave) => staveOnMeasure(stave, 4) && !staveOnMeasure(stave, 8)));
  assert.equal(addInterlude(score, "soprano", 1), null);
});

test("un instrument s'ajoute avant ou après un système ou un groupe", () => {
  const score = createScore();
  const melody = score.staves[0].id;
  insertEvent(score, melody, 0, 0, makeEvent({ pitches: [{ step: "c", octave: 4 }], duration: "q", lyric: "Au" }));
  insertEvent(score, melody, 4, 0, makeEvent({ pitches: [{ step: "d", octave: 4 }], duration: "q", lyric: "clair" }));
  insertEvent(score, melody, 8, 0, makeEvent({ pitches: [{ step: "e", octave: 4 }], duration: "q", lyric: "de" }));
  const before = addInstrumentSide(score, "violin", [2], "before", 4);
  assert.equal(before.at, 4);
  assert.equal(before.side, "before");
  assert.equal(score.measures.length, 20);
  assert.equal(score.measures[0].events[melody][0].lyric, "Au");
  assert.equal(score.measures[8].events[melody][0].lyric, "clair");
  assert.equal(staveOnMeasure(score.staves[0], 4), false);
  assert.equal(staveOnMeasure(score.staves[0], 8), true);
  const violin = score.staves.find((stave) => stave.part === "violin");
  assert.equal(staveOnMeasure(violin, 4), true);
  assert.equal(staveOnMeasure(violin, 3), false);
  assert.equal(staveOnMeasure(violin, 8), false);
  const grouped = createScore();
  const groupedMelody = grouped.staves[0].id;
  insertEvent(grouped, groupedMelody, 4, 0, makeEvent({ pitches: [{ step: "d", octave: 4 }], duration: "q", lyric: "clair" }));
  insertEvent(grouped, groupedMelody, 12, 0, makeEvent({ pitches: [{ step: "e", octave: 4 }], duration: "q", lyric: "lune" }));
  const afterGroup = addInstrumentSide(grouped, "group:strings", [2, 3], "after", 4, true);
  assert.equal(afterGroup.side, "after");
  assert.equal(afterGroup.system, 3);
  assert.equal(afterGroup.at, 12);
  assert.equal(grouped.measures[4].events[groupedMelody][0].lyric, "clair");
  assert.equal(grouped.measures[16].events[groupedMelody][0].lyric, "lune");
  assert.equal(staveOnMeasure(grouped.staves[0], 12), false);
  assert.equal(staveOnMeasure(grouped.staves[0], 16), true);
  assert.ok(grouped.staves.some((stave) => stave.part === "cello" && staveOnMeasure(stave, 12) && !staveOnMeasure(stave, 16)));
  assert.equal(grouped.staves.filter((stave) => stave.part === "piano").length, 2);
  const start = createScore();
  insertEvent(start, start.staves[0].id, 0, 0, makeEvent({ pitches: [{ step: "g", octave: 4 }], duration: "q", lyric: "No" }));
  const opening = addInstrumentSide(start, "flute", null, "before", 4);
  assert.equal(opening.at, 0);
  assert.equal(start.measures[4].events[start.staves[0].id][0].lyric, "No");
  assert.equal(staveOnMeasure(start.staves.find((stave) => stave.part === "flute"), 0), true);
  assert.equal(staveOnMeasure(start.staves[0], 0), false);
  assert.equal(addInstrumentSide(grouped, "soprano", [1], "before"), null);
});

test("un système se retire, et le chant garde une mesure", () => {
  const score = createScore();
  insertEvent(score, score.staves[0].id, 0, 0, makeEvent({ pitches: [{ step: "c", octave: 4 }], duration: "q", lyric: "Au" }));
  insertEvent(score, score.staves[0].id, 4, 0, makeEvent({ pitches: [{ step: "d", octave: 4 }], duration: "q", lyric: "clair" }));
  assert.equal(score.measures.length, 16);
  assert.equal(removeSystems(score, [1]), 4);
  assert.equal(score.measures.length, 12);
  assert.equal(score.measures[0].events[score.staves[0].id][0].lyric, "clair");
  score.measures = score.measures.slice(0, 4);
  assert.equal(removeSystems(score, [1]), 0);
  assert.equal(score.measures.length, 4);
});

test("un autre chant s'insère en entier ou par système", () => {
  const target = createScore();
  target.title = "Déjà écrit";
  const melody = target.staves[0].id;
  insertEvent(target, melody, 0, 0, makeEvent({ pitches: [{ step: "c", octave: 4 }], duration: "q", lyric: "Au" }));
  const source = createScore();
  source.title = "Ailleurs";
  addPart(source, "violin");
  const violin = source.staves.find((stave) => stave.part === "violin");
  insertEvent(source, violin.id, 0, 0, makeEvent({ pitches: [{ step: "g", octave: 4 }], duration: "q" }));
  insertEvent(source, violin.id, 5, 0, makeEvent({ pitches: [{ step: "a", octave: 4 }], duration: "q" }));
  addWriting(source, { text: "Refrain", measure: 0, nx: 0.2, ny: 10 });
  const spans = passageSpans(source);
  assert.equal(spans[0].id, "all");
  assert.equal(spans[1].label, "Système 1 · mesures 1 à 4");
  const system = borrowInto(target, source, { from: spans[1].from, to: spans[1].to, at: 2 });
  assert.equal(system.count, 4);
  assert.equal(system.at, 2);
  assert.equal(target.title, "Déjà écrit");
  assert.equal(target.measures[0].events[melody][0].lyric, "Au");
  const brought = target.staves.find((stave) => stave.part === "violin");
  assert.equal(target.measures[2].events[brought.id][0].pitches[0].step, "g");
  assert.equal(target.measures[6].events[brought.id].length, 0);
  assert.equal(target.writings[0].text, "Refrain");
  assert.equal(target.writings[0].measure, 2);
  const before = target.measures.length;
  const whole = borrowInto(target, source, { at: target.measures.length });
  assert.equal(whole.count, source.measures.length);
  assert.equal(target.measures.length, before + source.measures.length);
  assert.equal(target.measures[whole.at + 5].events[brought.id][0].pitches[0].step, "a");
  assert.equal(borrowInto(target, target), null);
});

test("retirer une ligne d'instrument laisse les voix et les autres instruments", () => {
  const score = createScore();
  addPart(score, "choir");
  addPart(score, "solo");
  addPart(score, "violin");
  addPart(score, "piano");
  const violin = score.staves.find((stave) => stave.part === "violin");
  const soprano = score.staves.find((stave) => stave.part === "soprano");
  const piano = score.staves.filter((stave) => stave.part === "piano");
  insertEvent(score, violin.id, 0, 0, makeEvent({ pitches: [{ step: "g", octave: 4 }], duration: "q" }));
  insertEvent(score, soprano.id, 0, 0, makeEvent({ pitches: [{ step: "c", octave: 5 }], duration: "q", lyric: "Au" }));
  assert.equal(isInstrumentStave(violin), true);
  assert.equal(isInstrumentStave(soprano), false);
  assert.equal(isInstrumentStave(score.staves.find((stave) => stave.part === "solo")), false);
  assert.equal(isInstrumentStave(score.staves.find((stave) => stave.part === "melody")), false);

  const refused = removeInstrumentStaves(score, [soprano.id]);
  assert.equal(refused.removed.length, 0);
  assert.equal(score.measures[0].events[soprano.id][0].lyric, "Au");

  const one = removeInstrumentStaves(score, [violin.id, soprano.id]);
  assert.deepEqual(one.removed.map((stave) => stave.part), ["violin"]);
  assert.equal(score.staves.some((stave) => stave.part === "violin"), false);
  assert.equal(score.measures[0].events[violin.id], undefined);
  assert.equal(score.measures[0].events[soprano.id][0].lyric, "Au");
  assert.equal(score.staves.filter((stave) => stave.part === "piano").length, 2);

  const treble = removeInstrumentStaves(score, [piano[0].id]);
  assert.deepEqual(treble.removed.map((stave) => stave.clef), ["treble"]);
  assert.equal(score.staves.filter((stave) => stave.part === "piano").length, 1);

  const rest = removeInstrumentStaves(score);
  assert.equal(rest.removed.some((stave) => stave.part === "piano"), true);
  assert.equal(score.staves.some(isInstrumentStave), false);
  assert.deepEqual(
    score.staves.map((stave) => stave.part),
    ["melody", "solo", "soprano", "alto", "tenor", "bass-voice"],
  );
});

test("les paroles se copient sur une autre ligne et sur une autre voix", () => {
  const score = createScore();
  const upper = score.staves[0].id;
  addStave(score, "bass");
  const lower = score.staves[1].id;
  ["Au", "clair"].forEach((text, index) => {
    insertEvent(score, upper, 0, index, makeEvent({
      pitches: [{ step: "c", octave: 5 }],
      duration: "q",
      lyric: text,
    }));
    insertEvent(score, lower, 0, index, makeEvent({
      pitches: [{ step: "c", octave: 3 }],
      duration: "q",
    }));
  });
  const copied = copyLyricLine(score, upper, 1, 1);
  assert.deepEqual(copied.map((item) => item.text), ["Au", "clair"]);
  pasteLyricLine(score, upper, 1, 2, copied);
  const notes = score.measures[0].events[upper];
  assert.equal(readLyric(notes[0], 1), "Au");
  assert.equal(readLyric(notes[0], 2), "Au");
  assert.equal(readLyric(notes[1], 2), "clair");
  const clone = cloneEvents([notes[0]])[0];
  clone.verses[0] = "autre";
  assert.equal(notes[0].verses[0], "Au");
  pasteLyricLine(score, lower, 1, 1, copied);
  assert.equal(score.measures[0].events[lower][0].lyric, "Au");
  assert.equal(score.measures[0].events[lower][1].lyric, "clair");
  const shorter = createScore();
  insertEvent(shorter, shorter.staves[0].id, 0, 0, makeEvent({ pitches: [{ step: "d", octave: 4 }], duration: "q" }));
  assert.equal(pasteLyricLine(shorter, shorter.staves[0].id, 1, 1, copied), 1);
  assert.equal(shorter.measures[0].events[shorter.staves[0].id][0].lyric, "Au");
  assert.match(exportMusicXml(score), /<lyric number="2"><text>Au<\/text><\/lyric>/);
  assert.equal(nextLyricLine(score, upper, 1), 3);
});

test("la fin de chant envoie la mesure suivante à la ligne suivante", () => {
  const score = createScore();
  const stave = score.staves[0].id;
  insertEvent(score, stave, 0, 0, makeEvent({ pitches: [{ step: "c", octave: 4 }], duration: "q" }));
  insertEvent(score, stave, 1, 0, makeEvent({ pitches: [{ step: "d", octave: 4 }], duration: "q" }));
  insertEvent(score, stave, 2, 0, makeEvent({ pitches: [{ step: "e", octave: 4 }], duration: "q" }));
  const ended = endSongLine(score, 1);
  assert.equal(ended.next, 2);
  assert.equal(score.measures[1].endBar, "final");
  score.measures[score.measures.length - 1].endBar = "final";
  endSongLine(score, 1);
  assert.equal(score.measures[1].endBar, "final");
  assert.equal(score.measures.at(-1).endBar, "single");
  assert.deepEqual(score.lineBreaks, [1]);
  assert.deepEqual(scoreLines(score, 4).slice(0, 2), [
    { from: 0, count: 2 },
    { from: 2, count: 4 },
  ]);
  assert.equal(systemIndex(score, 2), 2);
  assert.equal(score.measures[2].events[stave][0].pitches[0].step, "e");
  assert.equal(songEndMeasure({ measureIndex: 2, eventIndex: 0 }, undefined, true), 1);
  assert.equal(songEndMeasure({ measureIndex: 2, eventIndex: 0 }, 1, true), 1);
  assert.equal(songEndMeasure({ measureIndex: 2, eventIndex: 0 }, undefined, false), 2);
  const last = createScore();
  last.measures = last.measures.slice(0, 2);
  const closed = endSongLine(last, 1);
  assert.equal(closed.next, 2);
  assert.equal(last.measures.length, 3);
  assert.deepEqual(scoreLines(last, 4), [
    { from: 0, count: 2 },
    { from: 2, count: 1 },
  ]);
});

test("les chanteurs lisent la syllabe écrite, et un tiret la prolonge", () => {
  const score = createScore();
  const event = makeEvent({ pitches: [{ step: "c", octave: 4 }], lyric: "Au", verses: ["Dans"] });
  assert.equal(lyricToSing(score, event), "Au");
  score.lyricLine = 2;
  assert.equal(lyricToSing(score, event), "Dans");
  event.verses[0] = "-";
  assert.equal(lyricToSing(score, event), "-");
  score.lyricLine = 1;
  event.lyric = "-";
  event.verses = ["Dans"];
  assert.equal(lyricToSing(score, event), "-");
  const bare = makeEvent({ pitches: [{ step: "a", octave: 3 }] });
  const written = makeEvent({ pitches: [{ step: "c", octave: 4 }], lyric: "Au" });
  assert.equal(lyricAt(score, bare, [written]), "Au");
  assert.equal(lyricAt(score, event, [written]), "-");
});

test("la copie la plus récente d'une partition l'emporte", () => {
  const older = createScore();
  older.id = "chant";
  older.title = "Ancien";
  older.updated = 10;
  const newer = createScore();
  newer.id = "chant";
  newer.title = "Nouveau";
  newer.updated = 20;
  const other = createScore();
  other.id = "autre";
  other.title = "Autre";
  other.updated = 15;
  const merged = mergeScores([older, other], [newer]);
  assert.deepEqual(merged.map((item) => item.title), ["Nouveau", "Autre"]);
});

test("Lutrin1 à Lutrin5 deviennent Soliste, Soprano, Alto, Tenor et Basse", () => {
  const score = createScore();
  score.staves = ["Lutrin1", "Lutrin2", "Lutrin3", "Lutrin4", "Lutrin5"].map((name, index) => ({
    id: `s${index}`,
    name,
    short: "lutr",
    clef: index >= 3 ? "bass" : "treble",
  }));
  nameVoices(score);
  assert.deepEqual(score.staves.map((stave) => stave.name), ["Soliste", "Soprano", "Alto", "Tenor", "Basse"]);
  assert.deepEqual(score.staves.map((stave) => stave.short), ["Sol", "Sop", "Alt", "Ten", "Bas"]);
  const choir = createScore();
  addPart(choir, "solo");
  addPart(choir, "choir");
  assert.deepEqual(
    choir.staves.filter((stave) => ["solo", "soprano", "alto", "tenor", "bass-voice"].includes(stave.part)).map((stave) => stave.short),
    ["Sol", "Sop", "Alt", "Ten", "Bas"],
  );
});

test("des mesures s'insèrent à l'endroit demandé", () => {
  const score = createScore();
  const before = score.measures.length;
  insertMeasures(score, 2, 3);
  assert.equal(score.measures.length, before + 3);
  assert.ok(score.staves.every((stave) => score.measures[2].events[stave.id]));
});

test("un texte libre se pose, se déplace et reste distinct des paroles", () => {
  const score = createScore();
  const item = addWriting(score, { text: "Refrain", measure: 1, nx: 0.25, ny: -20 });
  assert.equal(item.text, "Refrain");
  assert.notEqual(item.id, score.measures[0].events[score.staves[0].id][0]?.id);
  moveWriting(score, item.id, { measure: 3, nx: 2, ny: -400 });
  assert.equal(item.measure, 3);
  assert.equal(item.nx, 1);
  assert.equal(item.ny, -120);
  insertMeasures(score, 2, 1);
  assert.equal(item.measure, 4);
  deleteMeasures(score, 4, 4);
  assert.equal(score.writings.length, 0);
  const kept = addWriting(score, { text: "Solo", measure: 0, nx: 0.5, ny: 12 });
  assert.equal(deleteWriting(score, kept.id), true);
  assert.deepEqual(score.writings, []);
  assert.ok(!JSON.parse(exportJson(score)).measures[0].events[score.staves[0].id].some((event) => event.lyric === "Solo"));
});

test("le cartouche du bas garde son texte et son style", () => {
  const score = createScore();
  const empty = cartoucheOf(score);
  assert.equal(empty.text, "");
  assert.equal(empty.align, "center");
  assert.equal(empty.italic, true);
  writeCartouche(score, "Pour la chorale\nde la paroisse");
  styleCartouche(score, {
    font: "Caveat",
    size: 48,
    bold: true,
    italic: false,
    underline: true,
    align: "left",
    color: "#8C2F2A",
    background: "#fff4d6",
    border: "rouge",
  });
  const look = cartoucheOf(score);
  assert.equal(look.text, "Pour la chorale\nde la paroisse");
  assert.equal(look.font, "Caveat");
  assert.equal(look.size, 36);
  assert.equal(look.bold, true);
  assert.equal(look.italic, false);
  assert.equal(look.underline, true);
  assert.equal(look.align, "left");
  assert.equal(look.color, "#8c2f2a");
  assert.equal(look.background, "#fff4d6");
  assert.equal(look.border, "#8c2f2a");
  const saved = JSON.parse(exportJson(score));
  assert.equal(saved.cartouche.text, look.text);
  assert.equal(saved.cartouche.font, "Caveat");
});

test("le compositeur et l'arrangement gardent chacun leur police", () => {
  const score = createScore();
  assert.equal(creditStyleOf(score, "composer").font, "Georgia");
  assert.equal(creditStyleOf(score, "arranger").size, 13);
  styleCredit(score, "composer", { font: "Caveat", size: 40, bold: true, italic: true, color: "#8C2F2A" });
  styleCredit(score, "arranger", { font: "Outfit", size: 8, color: "#1d4e89" });
  const composer = creditStyleOf(score, "composer");
  const arranger = creditStyleOf(score, "arranger");
  assert.equal(composer.font, "Caveat");
  assert.equal(composer.size, 22);
  assert.equal(composer.bold, true);
  assert.equal(composer.italic, true);
  assert.equal(composer.color, "#8c2f2a");
  assert.equal(arranger.font, "Outfit");
  assert.equal(arranger.size, 10);
  assert.equal(arranger.color, "#1d4e89");
  const saved = JSON.parse(exportJson(score));
  assert.equal(saved.creditStyle.composer.font, "Caveat");
  assert.equal(saved.creditStyle.arranger.font, "Outfit");
});

test("une sélection du cartouche ne change que les mots choisis", () => {
  const score = createScore();
  writeCartouche(score, "Pour la chorale");
  styleCartoucheSelection(score, 8, 15, { font: "Caveat", color: "#8C2F2A", background: "#fff4d6", bold: true });
  const start = cartoucheStyleAt(score, 0);
  const chosen = cartoucheStyleAt(score, 8);
  assert.equal(start.font, "Literata");
  assert.equal(start.color, "#221c16");
  assert.equal(start.highlight, "");
  assert.equal(chosen.font, "Caveat");
  assert.equal(chosen.color, "#8c2f2a");
  assert.equal(chosen.highlight, "#fff4d6");
  assert.equal(chosen.bold, true);
  assert.equal(cartoucheOf(score).background, "#fffaf2");
  writeCartouche(score, "Pour la chorale !");
  assert.equal(cartoucheStyleAt(score, 8).font, "Caveat");
  const saved = JSON.parse(exportJson(score));
  assert.equal(saved.cartouche.runs.some((run) => run.text.includes("chorale") && run.font === "Caveat"), true);
});

test("le titre du chant garde sa police, son fond et sa forme", () => {
  const score = createScore();
  assert.equal(creditStyleOf(score, "title").size, 22);
  styleCredit(score, "title", { font: "Caveat", size: 48, bold: true, italic: true, underline: true, color: "#1d4e89", background: "#fff4d6" });
  const title = creditStyleOf(score, "title");
  assert.equal(title.font, "Caveat");
  assert.equal(title.size, 40);
  assert.equal(title.bold, true);
  assert.equal(title.underline, true);
  assert.equal(title.background, "#fff4d6");
  assert.equal(creditStyleOf(score, "composer").font, "Georgia");
  const saved = JSON.parse(exportJson(score));
  assert.equal(saved.creditStyle.title.font, "Caveat");
});
