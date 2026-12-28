import assert from "node:assert/strict";
import test from "node:test";
import { createScore, makeEvent } from "./score.js";
import { recoverPrintedScore } from "./recover.js";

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

