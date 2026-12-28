import assert from "node:assert/strict";
import test from "node:test";
import { addPart, createScore, makeEvent } from "./score.js";
import { alignChoirSyllables, recoverPrintedScore } from "./recover.js";

function blankPage(width, height) {
  return { width, height, gray: new Uint8Array(width * height).fill(255) };
}

function ink(page, x, y) {
  if (x < 0 || y < 0 || x >= page.width || y >= page.height) return;
  page.gray[y * page.width + x] = 0;
}

function drawStaff(page, top, left, right, spacing) {
  for (let line = 0; line < 5; line += 1) {
    const y = top + line * spacing;
    for (let x = left; x <= right; x += 1) ink(page, x, y);
  }
  for (let y = top; y <= top + spacing * 4; y += 1) {
    ink(page, left, y);
    ink(page, right, y);
  }
}

function blot(page, x, y, w, h) {
  for (let dy = 0; dy < h; dy += 1) {
    for (let dx = 0; dx < w; dx += 1) ink(page, x + dx, y + dy);
  }
}

test("un silence de complément reste masqué si le PDF n'en montre pas", () => {
  const spacing = 16;
  const page = blankPage(420, 160);
  drawStaff(page, 40, 24, 390, spacing);
  blot(page, 176, 52, 10, 18);
  blot(page, 266, 58, 8, 14);
  const score = createScore();
  const stave = score.staves[0];
  score.measures = [{
    events: {
      [stave.id]: [
        makeEvent({ pitches: [{ step: "c", octave: 4 }], duration: "q" }),
        makeEvent({ rest: true, pitches: [], duration: "8" }),
        makeEvent({ rest: true, pitches: [], duration: "8", hidden: true }),
      ],
    },
  }];
  recoverPrintedScore(score, [page]);
  const events = score.measures[0].events[stave.id];
  assert.ok(!events[1].hidden);
  assert.equal(events[2].hidden, true);
});

test("un silence imprimé reste visible même s'il n'est pas au milieu du temps", () => {
  const spacing = 16;
  const page = blankPage(420, 180);
  drawStaff(page, 40, 24, 390, spacing);
  blot(page, 196, 70, 12, 12);
  for (let y = 56; y < 82; y += 1) {
    ink(page, 214, y);
    ink(page, 215, y);
  }
  blot(page, 216, 56, 8, 4);
  blot(page, 318, 68, 16, 8);
  const score = createScore();
  const stave = score.staves[0];
  score.measures = [{
    events: {
      [stave.id]: [
        makeEvent({ pitches: [{ step: "e", octave: 4 }], duration: "q", dots: 1 }),
        makeEvent({ rest: true, pitches: [], duration: "8" }),
        makeEvent({ rest: true, pitches: [], duration: "h" }),
      ],
    },
  }];
  recoverPrintedScore(score, [page]);
  const events = score.measures[0].events[stave.id];
  assert.equal(events[1].hidden, undefined);
  assert.equal(events[2].hidden, undefined);
});

test("un silence de mesure entière imprimé redevient visible", () => {
  const spacing = 16;
  const page = blankPage(420, 160);
  drawStaff(page, 40, 24, 390, spacing);
  blot(page, 190, 57, 16, 8);
  const score = createScore();
  const stave = score.staves[0];
  score.measures = [{
    events: {
      [stave.id]: [
        makeEvent({ rest: true, pitches: [], duration: "w", hidden: true }),
      ],
    },
  }];
  recoverPrintedScore(score, [page]);
  assert.ok(!score.measures[0].events[stave.id][0].hidden);
  assert.equal(score.measures[0].events[stave.id][0].duration, "w");
});

test("une pause imprimée remplace la demi-pause du fichier", () => {
  const spacing = 16;
  const page = blankPage(420, 160);
  drawStaff(page, 40, 24, 390, spacing);
  blot(page, 190, 57, 16, 8);
  const score = createScore();
  const stave = score.staves[0];
  score.measures = [{
    events: {
      [stave.id]: [
        makeEvent({ rest: true, pitches: [], duration: "h" }),
        makeEvent({ rest: true, pitches: [], duration: "h", hidden: true }),
      ],
    },
  }];
  recoverPrintedScore(score, [page]);
  const events = score.measures[0].events[stave.id];
  assert.equal(events[0].duration, "w");
  assert.equal(events[0].hidden, undefined);
  assert.equal(events.length, 1);
});

test("une pause pointée imprimée reste visible même si elle dépasse la mesure", () => {
  const spacing = 16;
  const page = blankPage(420, 160);
  drawStaff(page, 40, 24, 390, spacing);
  blot(page, 186, 57, 16, 8);
  blot(page, 208, 62, 3, 3);
  const score = createScore();
  const stave = score.staves[0];
  score.measures = [{
    events: {
      [stave.id]: [
        makeEvent({ rest: true, pitches: [], duration: "w" }),
      ],
    },
  }];
  recoverPrintedScore(score, [page]);
  const events = score.measures[0].events[stave.id];
  assert.equal(events[0].duration, "w");
  assert.equal(events[0].dots, 1);
  assert.ok(!events[0].hidden);
  assert.equal(events.length, 1);
});

test("une demi-pause pointée imprimée remplace la pause trop longue", () => {
  const spacing = 16;
  const page = blankPage(420, 160);
  drawStaff(page, 40, 24, 390, spacing);
  blot(page, 186, 65, 16, 8);
  blot(page, 206, 68, 3, 3);
  const score = createScore();
  const stave = score.staves[0];
  score.measures = [{
    events: {
      [stave.id]: [
        makeEvent({ rest: true, pitches: [], duration: "w" }),
      ],
    },
  }];
  recoverPrintedScore(score, [page]);
  const events = score.measures[0].events[stave.id];
  assert.equal(events[0].duration, "h");
  assert.equal(events[0].dots, 1);
  assert.ok(!events[0].hidden);
  assert.ok(events.slice(1).every((event) => event.rest && event.hidden));
});

test("une liaison imprimée entre deux notes de même hauteur est rétablie", () => {
  const spacing = 16;
  const page = blankPage(420, 180);
  drawStaff(page, 40, 24, 390, spacing);
  const y = 80;
  blot(page, 214, y - 4, 12, 9);
  blot(page, 286, y - 4, 12, 9);
  for (let x = 228; x <= 284; x += 1) {
    const t = (x - 228) / 56;
    const curve = Math.round(y - 12 - Math.sin(Math.PI * t) * 6);
    ink(page, x, curve);
    ink(page, x, curve + 1);
  }
  const score = createScore();
  const stave = score.staves[0];
  score.measures = [{
    events: {
      [stave.id]: [
        makeEvent({ pitches: [{ step: "a", octave: 4 }], duration: "h" }),
        makeEvent({ pitches: [{ step: "a", octave: 4 }], duration: "h" }),
      ],
    },
  }];
  recoverPrintedScore(score, [page]);
  assert.equal(score.measures[0].events[stave.id][0].tie, true);
});

test("deux notes voisines sans courbe imprimée restent sans liaison", () => {
  const spacing = 16;
  const page = blankPage(420, 180);
  drawStaff(page, 40, 24, 390, spacing);
  blot(page, 214, 76, 12, 9);
  blot(page, 286, 76, 12, 9);
  const score = createScore();
  const stave = score.staves[0];
  score.measures = [{
    events: {
      [stave.id]: [
        makeEvent({ pitches: [{ step: "a", octave: 4 }], duration: "h" }),
        makeEvent({ pitches: [{ step: "a", octave: 4 }], duration: "h" }),
      ],
    },
  }];
  recoverPrintedScore(score, [page]);
  assert.equal(score.measures[0].events[stave.id][0].tie, false);
});

function choirMeasure(score, eventsByPart) {
  addPart(score, "choir");
  const ids = Object.fromEntries(score.staves.filter((stave) => stave.part).map((stave) => [stave.part, stave.id]));
  const events = {};
  for (const stave of score.staves) events[stave.id] = [];
  for (const [part, list] of Object.entries(eventsByPart)) events[ids[part]] = list;
  score.measures = [{ events }];
  return ids;
}

function sharedEntrance() {
  return [
    makeEvent({ rest: true, duration: "q", dots: 1 }),
    makeEvent({ pitches: [{ step: "c", octave: 5 }], duration: "8", lyric: "Bé" }),
    makeEvent({ pitches: [{ step: "c", octave: 5 }], duration: "8", lyric: "nis" }),
    makeEvent({ pitches: [{ step: "c", octave: 5 }], duration: "8", lyric: "ceux" }),
    makeEvent({ pitches: [{ step: "c", octave: 5 }], duration: "8", lyric: "qui" }),
    makeEvent({ pitches: [{ step: "c", octave: 5 }], duration: "8", lyric: "tra" }),
  ];
}

test("l'alto rejoint le rythme des trois autres voix quand les syllabes sont les mêmes", () => {
  const score = createScore();
  const ids = choirMeasure(score, {
    soprano: sharedEntrance(),
    tenor: sharedEntrance(),
    "bass-voice": sharedEntrance(),
    alto: [
      makeEvent({ rest: true, duration: "q" }),
      makeEvent({ pitches: [{ step: "e", octave: 4 }], duration: "8", lyric: "Bé" }),
      makeEvent({ pitches: [{ step: "e", octave: 4 }], duration: "8", lyric: "nis" }),
      makeEvent({ pitches: [{ step: "e", octave: 4 }], duration: "8", lyric: "ceux" }),
      makeEvent({ pitches: [{ step: "e", octave: 4 }], duration: "8", lyric: "qui" }),
      makeEvent({ pitches: [{ step: "e", octave: 4 }], duration: "8", lyric: "tra" }),
      makeEvent({ rest: true, duration: "8" }),
    ],
  });
  alignChoirSyllables(score);
  const alto = score.measures[0].events[ids.alto];
  assert.equal(alto.length, 6);
  assert.equal(alto[0].duration, "q");
  assert.equal(alto[0].dots, 1);
  assert.equal(alto[1].lyric, "Bé");
  assert.equal(alto[1].pitches[0].step, "e");
  assert.equal(alto[1].duration, "8");
});

test("une note d'alto sans syllabe disparaît si les trois autres voix chantent le même texte", () => {
  const score = createScore();
  const ending = () => [
    makeEvent({ pitches: [{ step: "c", octave: 5 }], duration: "q", dots: 1, lyric: "vant" }),
    makeEvent({ pitches: [{ step: "b", octave: 4 }], duration: "8", lyric: "le" }),
    makeEvent({ pitches: [{ step: "a", octave: 4 }], duration: "h", lyric: "Pè" }),
  ];
  const ids = choirMeasure(score, {
    soprano: ending(),
    tenor: ending(),
    "bass-voice": ending(),
    alto: [
      makeEvent({ pitches: [{ step: "e", octave: 4 }], duration: "q", lyric: "vant" }),
      makeEvent({ pitches: [{ step: "e", octave: 4 }], duration: "8" }),
      makeEvent({ pitches: [{ step: "d", octave: 4 }], duration: "8", lyric: "le" }),
      makeEvent({ pitches: [{ step: "c", octave: 4 }], duration: "h", lyric: "Pè" }),
    ],
  });
  alignChoirSyllables(score);
  const alto = score.measures[0].events[ids.alto];
  assert.equal(alto.length, 3);
  assert.equal(alto[0].duration, "q");
  assert.equal(alto[0].dots, 1);
  assert.equal(alto[0].lyric, "vant");
  assert.equal(alto[1].lyric, "le");
  assert.equal(alto[2].pitches[0].step, "c");
});

test("un accent différent n'empêche pas l'alto de rejoindre les autres voix", () => {
  const score = createScore();
  const ending = (lyric) => [
    makeEvent({ pitches: [{ step: "c", octave: 5 }], duration: "q", dots: 1, lyric: "vant" }),
    makeEvent({ pitches: [{ step: "b", octave: 4 }], duration: "8", lyric: "le" }),
    makeEvent({ pitches: [{ step: "a", octave: 4 }], duration: "h", lyric }),
  ];
  const ids = choirMeasure(score, {
    soprano: ending("Pé"),
    tenor: ending("Pé"),
    "bass-voice": ending("Pé"),
    alto: [
      makeEvent({ pitches: [{ step: "e", octave: 4 }], duration: "q", lyric: "vant" }),
      makeEvent({ pitches: [{ step: "e", octave: 4 }], duration: "8" }),
      makeEvent({ pitches: [{ step: "d", octave: 4 }], duration: "8", lyric: "le" }),
      makeEvent({ pitches: [{ step: "c", octave: 4 }], duration: "h", lyric: "Pè" }),
    ],
  });
  alignChoirSyllables(score);
  const alto = score.measures[0].events[ids.alto];
  assert.equal(alto.length, 3);
  assert.equal(alto[0].dots, 1);
  assert.equal(alto[2].lyric, "Pè");
});

test("une entrée décalée reste en place quand les syllabes diffèrent", () => {
  const score = createScore();
  const ids = choirMeasure(score, {
    soprano: [
      makeEvent({ pitches: [{ step: "c", octave: 5 }], duration: "q", lyric: "ver" }),
      makeEvent({ pitches: [{ step: "b", octave: 4 }], duration: "q", dots: 1, lyric: "Sei" }),
      makeEvent({ pitches: [{ step: "a", octave: 4 }], duration: "q", lyric: "gneur" }),
    ],
    alto: [
      makeEvent({ pitches: [{ step: "e", octave: 4 }], duration: "q", lyric: "ver" }),
      makeEvent({ pitches: [{ step: "d", octave: 4 }], duration: "q", dots: 1, lyric: "Sei" }),
      makeEvent({ pitches: [{ step: "c", octave: 4 }], duration: "q", lyric: "gneur" }),
    ],
    tenor: [
      makeEvent({ rest: true, duration: "q", dots: 1 }),
      makeEvent({ pitches: [{ step: "g", octave: 3 }], duration: "q", lyric: "Sei" }),
      makeEvent({ pitches: [{ step: "g", octave: 3 }], duration: "q", lyric: "gneur" }),
      makeEvent({ rest: true, duration: "8" }),
    ],
    "bass-voice": [
      makeEvent({ rest: true, duration: "q", dots: 1 }),
      makeEvent({ pitches: [{ step: "c", octave: 3 }], duration: "q", lyric: "Sei" }),
      makeEvent({ pitches: [{ step: "c", octave: 3 }], duration: "q", lyric: "gneur" }),
      makeEvent({ rest: true, duration: "8" }),
    ],
  });
  alignChoirSyllables(score);
  const tenor = score.measures[0].events[ids.tenor];
  assert.equal(tenor[0].rest, true);
  assert.equal(tenor[0].dots, 1);
  assert.equal(tenor[1].lyric, "Sei");
});

