import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";

test("la partition s'écrit en SVG, avec les notes, l'armure et les deux portées", async () => {
  const dom = new JSDOM("<!doctype html><html><body><div id='score'></div></body></html>");
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.HTMLElement = dom.window.HTMLElement;
  globalThis.SVGElement = dom.window.SVGElement;
  globalThis.Element = dom.window.Element;
  globalThis.Node = dom.window.Node;
  dom.window.SVGElement.prototype.getBBox = () => ({ x: 0, y: 0, width: 16, height: 16 });
  dom.window.HTMLElement.prototype.getBBox = () => ({ x: 0, y: 0, width: 16, height: 16 });

  const { addPart, addStave, createExample, createScore, insertEvent, makeEvent } = await import("./score.js");
  const { hitAt, renderScore } = await import("./render.js");
  const host = document.getElementById("score");
  const example = createExample();
  const exampleHits = renderScore(host, example, { selectedId: example.measures[0].events[example.staves[0].id][0].id, width: 1100 });
  const svg = host.querySelector("svg");
  assert.ok(svg);
  assert.match(svg.style.width, /^\d+px$/);
  assert.match(svg.style.height, /^\d+px$/);
  assert.match(svg.getAttribute("viewBox"), /^0 0 \d+ \d+$/);
  assert.ok(Number(svg.style.height.replace("px", "")) > 80);
  assert.ok(svg.querySelectorAll("path").length > 20);
  assert.ok(svg.querySelectorAll("[data-system]").length >= 1);
  assert.equal(exampleHits.filter((hit) => hit.kind === "note").length, example.measures.flatMap((measure) => measure.events[example.staves[0].id]).length);

  const score = createScore();
  score.keySignature = "D";
  score.timeSignature = "6/8";
  addStave(score, "bass");
  const treble = score.staves[0].id;
  insertEvent(score, treble, 0, 0, makeEvent({
    pitches: [{ step: "f", octave: 5, accidental: "#" }, { step: "a", octave: 4, accidental: null }],
    duration: "8",
    dots: 1,
    articulations: ["a.", "a>"],
    ornament: "tr",
    dynamic: "f",
    lyric: "la",
    chord: "D",
    slur: true,
    hairpin: "cresc",
  }));
  insertEvent(score, treble, 0, 1, makeEvent({
    pitches: [{ step: "g", octave: 4, accidental: null }],
    duration: "8",
    tupletGroup: "t",
  }));
  insertEvent(score, treble, 0, 2, makeEvent({
    pitches: [{ step: "a", octave: 4, accidental: null }],
    duration: "8",
    tupletGroup: "t",
    tie: true,
  }));
  insertEvent(score, treble, 0, 3, makeEvent({
    pitches: [{ step: "a", octave: 4, accidental: null }],
    duration: "8",
    tupletGroup: "t",
  }));
  insertEvent(score, score.staves[1].id, 0, 0, makeEvent({
    pitches: [{ step: "d", octave: 3, accidental: null }],
    duration: "q",
    articulations: ["a@a"],
  }));
  score.measures[0].startRepeat = true;
  score.measures[0].volta = 1;
  const hits = renderScore(host, score, {
    width: 900,
    cursor: { staveId: treble, measureIndex: 0, eventIndex: 1 },
  });
  assert.ok(host.querySelector("svg"));
  assert.ok(host.querySelector("[data-caret]"));
  const note = hits.find((hit) => hit.kind === "note");
  assert.equal(hitAt(hits, note.x + 2, note.y + 2)?.kind, "note");

  const open = createScore();
  open.measures = open.measures.slice(0, 4);
  renderScore(host, open, { width: 1100 });
  const staffLines = [...host.querySelectorAll("[data-staff-line]")];
  const drawn = Number(host.querySelector("svg").style.width.replace("px", ""));
  assert.equal(staffLines.length, 5);
  const spans = staffLines.map((line) => Number(line.getAttribute("x2")) - Number(line.getAttribute("x1")));
  assert.ok(spans.every((span) => span > drawn * 0.7));
  assert.ok(Math.max(...spans) - Math.min(...spans) < 1);

  const choir = createScore();
  choir.measures = choir.measures.slice(0, 4);
  addPart(choir, "choir");
  renderScore(host, choir, { width: 1100 });
  const groupingBars = [...host.querySelectorAll("rect")].filter((rect) => (
    Number(rect.getAttribute("height")) > 80 && !rect.hasAttribute("data-barline")
  ));
  assert.equal(groupingBars.length, 2);
  const left = Math.min(...groupingBars.map((rect) => Number(rect.getAttribute("x"))));
  assert.ok(groupingBars.every((rect) => Math.abs(Number(rect.getAttribute("x")) - left) < 12));

  const beamed = createScore();
  beamed.measures = beamed.measures.slice(0, 2);
  const melody = beamed.staves[0].id;
  for (const [index, duration] of ["8", "8", "16", "16"].entries()) {
    insertEvent(beamed, melody, 0, index, makeEvent({
      pitches: [{ step: "c", octave: 4, accidental: null }],
      duration,
    }));
  }
  insertEvent(beamed, melody, 1, 0, makeEvent({
    pitches: [{ step: "d", octave: 4, accidental: null }],
    duration: "8",
  }));
  renderScore(host, beamed, { width: 900 });
  const drawnNotes = [...host.querySelectorAll(".vf-stavenote")];
  const flagged = drawnNotes.filter((note) => note.querySelectorAll("path").length > 2);
  assert.equal(drawnNotes.length, 5);
  assert.equal(flagged.length, 1);
  const beam = host.querySelector(".vf-beam");
  assert.ok(beam);
  assert.ok(beam.querySelectorAll("path").length >= 2);
  const stems = [...host.querySelectorAll(".vf-stavenote[data-stem]")].slice(0, 4).map((note) => note.getAttribute("data-stem"));
  assert.equal(stems.length, 4);
  assert.equal(new Set(stems).size, 1);

  beamed.showLyrics = true;
  beamed.measures[0].events[melody][0].lyric = "do";
  beamed.measures[0].events[melody][0].pitches[0].octave = 5;
  beamed.measures[0].events[melody][1].pitches[0].octave = 3;
  renderScore(host, beamed, { width: 900 });
  const beamedStems = [...host.querySelectorAll(".vf-stavenote[data-stem]")].slice(0, 4).map((note) => note.getAttribute("data-stem"));
  assert.equal(beamedStems.length, 4);
  assert.equal(new Set(beamedStems).size, 1);
  assert.ok(host.querySelector("[data-lyric-line]"));
  assert.equal(host.querySelector("[data-lyric]")?.textContent, "do");
  assert.equal(host.querySelector("[data-lyric]")?.getAttribute("font-size"), "22");

  beamed.lyricStyle = {
    font: "Outfit",
    size: 28,
    bold: true,
    italic: true,
    underline: true,
    highlight: "#ffe08a",
    color: "#8c2f2a",
  };
  renderScore(host, beamed, { width: 900 });
  const styled = host.querySelector("[data-lyric]");
  assert.equal(styled.getAttribute("font-size"), "28");
  assert.match(styled.getAttribute("font-family"), /Outfit/);
  assert.equal(styled.getAttribute("font-weight"), "700");
  assert.equal(styled.getAttribute("font-style"), "italic");
  assert.equal(styled.getAttribute("text-decoration"), "underline");
  assert.equal(styled.getAttribute("fill"), "#8c2f2a");
  assert.equal(host.querySelector("[data-lyric-mark]")?.getAttribute("fill"), "#ffe08a");
  beamed.lyricStyle = null;

  const paired = createScore();
  paired.showLyrics = true;
  paired.measures = paired.measures.slice(0, 2);
  addStave(paired, "bass");
  insertEvent(paired, paired.staves[0].id, 0, 0, makeEvent({
    pitches: [{ step: "c", octave: 4, accidental: null }],
    duration: "q",
    lyric: "la",
  }));
  renderScore(host, paired, { width: 900 });
  const pairedStaff = [...new Set([...host.querySelectorAll("[data-staff-line]")].map((line) => Number(line.getAttribute("y1"))))].sort((a, b) => a - b);
  const pairedLyrics = [...host.querySelectorAll("[data-lyric-line]")].map((line) => Number(line.getAttribute("y1"))).sort((a, b) => a - b);
  assert.equal(pairedStaff.length, 10);
  assert.equal(pairedLyrics.length, 2);
  assert.ok(Math.abs(pairedLyrics[0] - (pairedStaff[4] + pairedStaff[5]) / 2) < 1);
  assert.ok(pairedLyrics[1] > pairedStaff[9]);

  const stacked = createScore();
  stacked.showLyrics = true;
  stacked.measures = stacked.measures.slice(0, 8);
  insertEvent(stacked, stacked.staves[0].id, 0, 0, makeEvent({
    pitches: [{ step: "e", octave: 4, accidental: null }],
    duration: "q",
    lyric: "do",
  }));
  renderScore(host, stacked, { width: 900 });
  const stackedStaff = [...new Set([...host.querySelectorAll("[data-staff-line]")].map((line) => Number(line.getAttribute("y1"))))].sort((a, b) => a - b);
  const stackedLyrics = [...host.querySelectorAll("[data-lyric-line]")].map((line) => Number(line.getAttribute("y1"))).sort((a, b) => a - b);
  assert.equal(stackedStaff.length, 10);
  assert.ok(Math.abs(stackedLyrics[0] - (stackedStaff[4] + stackedStaff[5]) / 2) < 1);
  assert.ok(Math.abs((stackedLyrics[1] - stackedStaff[9]) - (stackedStaff[5] - stackedStaff[4]) / 2) < 1);

  const verses = createScore();
  verses.showLyrics = true;
  verses.measures = verses.measures.slice(0, 2);
  addStave(verses, "bass");
  insertEvent(verses, verses.staves[0].id, 0, 0, makeEvent({
    pitches: [{ step: "c", octave: 4, accidental: null }],
    duration: "q",
    lyric: "Au",
    verses: ["Dans"],
  }));
  renderScore(host, verses, { width: 900 });
  const verseStaff = [...new Set([...host.querySelectorAll("[data-staff-line]")].map((line) => Number(line.getAttribute("y1"))))].sort((a, b) => a - b);
  const verseLines = [...host.querySelectorAll("[data-lyric-line]")].map((line) => Number(line.getAttribute("y1"))).sort((a, b) => a - b);
  assert.equal(verseStaff.length, 10);
  assert.ok(verseLines.length >= 3);
  assert.ok(Math.abs(verseLines[0] - (verseStaff[4] + verseStaff[5]) / 2) < 1);
  assert.ok(verseLines[1] > verseLines[0]);
  assert.ok(verseLines[1] < verseStaff[5]);
  assert.deepEqual([...host.querySelectorAll("[data-lyric]")].map((node) => node.textContent), ["Au", "Dans"]);

  const headed = createScore();
  headed.title = "Chant du soir";
  headed.composer = "Martin";
  headed.arranger = "Durand";
  renderScore(host, headed, { width: 800 });
  const title = host.querySelector("[data-heading='title']");
  const composer = host.querySelector("[data-heading='composer']");
  const arranger = host.querySelector("[data-heading='arranger']");
  assert.equal(title.textContent, "Chant du soir");
  assert.equal(title.getAttribute("text-anchor"), "middle");
  const pageWidth = Number(host.querySelector("svg").style.width.replace("px", ""));
  assert.ok(Math.abs(Number(title.getAttribute("x")) - pageWidth / 2) < 1);
  assert.equal(composer.textContent, "Martin");
  assert.equal(arranger.textContent, "Durand");
  assert.equal(composer.getAttribute("text-anchor"), "end");
  assert.ok(Number(composer.getAttribute("x")) > Number(title.getAttribute("x")));
  assert.ok(Number(arranger.getAttribute("y")) > Number(composer.getAttribute("y")));

  const rested = createScore();
  rested.measures = rested.measures.slice(0, 2);
  const lower = addStave(rested, "bass");
  insertEvent(rested, rested.staves[0].id, 0, 0, makeEvent({ rest: true, duration: "h" }));
  insertEvent(rested, lower, 0, 0, makeEvent({ rest: true, duration: "q" }));
  insertEvent(rested, lower, 0, 1, makeEvent({ rest: true, duration: "w", voice: 2 }));
  renderScore(host, rested, { width: 900 });
  const restStaff = [...new Set([...host.querySelectorAll("[data-staff-line]")].map((line) => Number(line.getAttribute("y1"))))].sort((a, b) => a - b);
  const restHeads = [...host.querySelectorAll("[data-rest] .vf-notehead path")].map((path) => {
    const match = path.getAttribute("d").match(/[ML]\s*[\d.]+\s+([\d.]+)/);
    return match ? Number(match[1]) : NaN;
  });
  assert.equal(host.querySelectorAll("[data-rest]").length >= 3, true);
  assert.ok(restHeads.some((y) => y > restStaff[0] && y < restStaff[4]));
  assert.ok(restHeads.some((y) => y > restStaff[5] && y < restStaff[9] + 16));

  const writing = createScore();
  writing.showLyrics = true;
  writing.lyricLine = 2;
  writing.measures = writing.measures.slice(0, 2);
  insertEvent(writing, writing.staves[0].id, 0, 0, makeEvent({
    pitches: [{ step: "c", octave: 5 }],
    duration: "q",
    lyric: "Au",
    verses: ["Dans"],
  }));
  renderScore(host, writing, {
    width: 900,
    cursor: { staveId: writing.staves[0].id, measureIndex: 0, eventIndex: 1 },
  });
  const writingStaff = [...new Set([...host.querySelectorAll("[data-staff-line]")].map((line) => Number(line.getAttribute("y1"))))].sort((a, b) => a - b);
  const caret = host.querySelector("[data-caret-lyric]");
  assert.ok(caret);
  const caretTop = Number(caret.getAttribute("y1"));
  const caretBottom = Number(caret.getAttribute("y2"));
  assert.ok(caretTop > writingStaff[4]);
  assert.ok(caretBottom - caretTop < 40);
  assert.ok(caretBottom > caretTop);
});

test("un texte libre s'écrit sur la partition, à part des paroles", async () => {
  const dom = new JSDOM("<!doctype html><html><body><div id='score'></div></body></html>");
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.SVGElement = dom.window.SVGElement;
  dom.window.SVGElement.prototype.getBBox = () => ({ x: 40, y: 80, width: 48, height: 18 });
  const { createScore, addWriting } = await import("./score.js");
  const { frameAt, renderScore } = await import("./render.js");
  const host = document.getElementById("score");
  const score = createScore();
  const item = addWriting(score, { text: "À Dieu", measure: 0, nx: 0.2, ny: -30 });
  const hits = renderScore(host, score, { width: 1000, writingId: item.id });
  const text = host.querySelector("[data-writing-id]");
  assert.equal(text.textContent, "À Dieu");
  assert.equal(text.getAttribute("font-style"), "italic");
  assert.equal(text.getAttribute("fill"), "#8c2f2a");
  assert.equal(host.querySelectorAll("[data-lyric-row]").length, 0);
  const frame = frameAt(hits, 20, hits.find((hit) => hit.kind === "frame").originY);
  assert.equal(frame.measureIndex, 0);
});

test("la page portrait garde chaque syllabe sur sa note, avec quatre mesures par ligne", async () => {
  const dom = new JSDOM("<!doctype html><html><body><div id='score'></div></body></html>");
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.HTMLElement = dom.window.HTMLElement;
  globalThis.SVGElement = dom.window.SVGElement;
  dom.window.SVGElement.prototype.getBBox = () => ({ x: 0, y: 0, width: 16, height: 16 });
  const { createExample, writeLyric } = await import("./score.js");
  const { measuresOnLine, portraitWidth, renderScore } = await import("./render.js");
  const host = document.getElementById("score");
  const example = createExample();
  const staveId = example.staves[0].id;
  const before = example.measures.map((measure) => (measure.events[staveId] || []).map((event) => ({
    id: event.id,
    lyric: event.lyric || "",
    duration: event.duration,
    step: event.pitches[0]?.step || "r",
  })));
  const sheet = portraitWidth(1400, 1000);
  assert.equal(measuresOnLine(sheet), 4);
  renderScore(host, example, { width: 1400, viewHeight: 1000 });
  const after = example.measures.map((measure) => (measure.events[staveId] || []).map((event) => ({
    id: event.id,
    lyric: event.lyric || "",
    duration: event.duration,
    step: event.pitches[0]?.step || "r",
  })));
  assert.deepEqual(after, before);
  const drawnWidth = Number(host.querySelector("svg").style.width.replace("px", ""));
  const perLine = measuresOnLine(drawnWidth);
  assert.equal(perLine, 4);
  assert.equal(host.querySelectorAll("[data-system]").length, Math.ceil(example.measures.length / perLine));
  const positions = [...host.querySelectorAll("[data-lyric]")].map((text) => ({
    id: text.getAttribute("data-note-id"),
    x: text.getAttribute("x"),
    lyric: text.textContent,
  }));
  assert.ok(positions.length >= 8);
  for (const text of positions) {
    const owner = before.flat().find((event) => event.id === text.id);
    assert.equal(text.lyric, owner.lyric);
    assert.ok(host.querySelector(`.vf-stavenote[data-note-id="${text.id}"]`));
  }
  const target = before.flat().find((event) => event.lyric === "clair");
  writeLyric(example.measures.flatMap((measure) => measure.events[staveId] || []).find((event) => event.id === target.id), 1, "Anticonstitutionnellement");
  renderScore(host, example, { width: 1400, viewHeight: 1000 });
  const again = [...host.querySelectorAll("[data-lyric]")].map((text) => ({
    id: text.getAttribute("data-note-id"),
    x: text.getAttribute("x"),
    size: Number(text.getAttribute("font-size")),
  }));
  for (const text of positions) {
    const next = again.find((item) => item.id === text.id);
    assert.equal(next.x, text.x);
  }
  const sizes = new Set(again.map((item) => item.size));
  assert.deepEqual([...sizes], [22]);
  const families = new Set([...host.querySelectorAll("[data-lyric]")].map((node) => node.getAttribute("font-family")));
  assert.equal(families.size, 1);
});

test("la mesure s'élargit avec le nombre de notes", async () => {
  const dom = new JSDOM("<!doctype html><html><body><div id='score'></div></body></html>");
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.HTMLElement = dom.window.HTMLElement;
  globalThis.SVGElement = dom.window.SVGElement;
  dom.window.SVGElement.prototype.getBBox = () => ({ x: 0, y: 0, width: 16, height: 16 });
  const { createScore, insertEvent, makeEvent } = await import("./score.js");
  const { noteCountIn, renderScore } = await import("./render.js");
  const score = createScore();
  score.measures = score.measures.slice(0, 3);
  score.showLyrics = true;
  const staveId = score.staves[0].id;
  const fill = (measure, count, duration) => {
    for (let index = 0; index < count; index += 1) {
      insertEvent(score, staveId, measure, index, makeEvent({
        pitches: [{ step: "c", octave: 4, accidental: null }],
        duration,
        lyric: "la",
      }));
    }
  };
  fill(0, 4, "q");
  fill(1, 2, "h");
  fill(2, 8, "8");
  assert.deepEqual(score.measures.map((measure) => noteCountIn(measure, score.staves)), [4, 2, 8]);
  const host = document.getElementById("score");
  renderScore(host, score, { width: 1200 });
  const widths = [...host.querySelectorAll("[data-measure-span]")].map((node) => Number(node.getAttribute("width")));
  assert.equal(widths.length, 3);
  assert.ok(Math.abs(widths[0] / widths[1] - 2) < 0.08);
  assert.ok(Math.abs(widths[2] / widths[0] - 2) < 0.08);
  const lyricSizes = new Set([...host.querySelectorAll("[data-lyric]")].map((node) => node.getAttribute("font-size")));
  assert.deepEqual([...lyricSizes], ["22"]);

  const rested = createScore();
  rested.measures = rested.measures.slice(0, 3);
  const restStave = rested.staves[0].id;
  insertEvent(rested, restStave, 0, 0, makeEvent({
    pitches: [{ step: "c", octave: 4, accidental: null }],
    duration: "q",
  }));
  insertEvent(rested, restStave, 1, 0, makeEvent({
    pitches: [{ step: "d", octave: 4, accidental: null }],
    duration: "h",
  }));
  insertEvent(rested, restStave, 1, 1, makeEvent({ rest: true, duration: "h" }));
  insertEvent(rested, restStave, 2, 0, makeEvent({
    pitches: [{ step: "e", octave: 4, accidental: null }],
    duration: "h",
  }));
  insertEvent(rested, restStave, 2, 1, makeEvent({
    pitches: [{ step: "c", octave: 4, accidental: null }],
    duration: "h",
  }));
  assert.deepEqual(rested.measures.map((measure) => noteCountIn(measure, rested.staves)), [4, 2, 2]);
  renderScore(host, rested, { width: 1200 });
  const restWidths = [...host.querySelectorAll("[data-measure-span]")].map((node) => Number(node.getAttribute("width")));
  assert.ok(Math.abs(restWidths[0] / restWidths[1] - 2) < 0.08);
  assert.ok(Math.abs(restWidths[1] / restWidths[2] - 1) < 0.08);

  const stemmed = createScore();
  stemmed.measures = stemmed.measures.slice(0, 1);
  insertEvent(stemmed, stemmed.staves[0].id, 0, 0, makeEvent({
    pitches: [{ step: "c", octave: 4, accidental: null }],
    duration: "q",
  }));
  renderScore(host, stemmed, { width: 900 });
  const stem = host.querySelector(".vf-stem path");
  const points = [...stem.getAttribute("d").matchAll(/-?\d+(?:\.\d+)?/g)].map((item) => Number(item[0]));
  const ys = points.filter((_, index) => index % 2 === 1);
  const stemHeight = Math.max(...ys) - Math.min(...ys);
  assert.ok(Math.abs(stemHeight - 27.75) < 0.6, `hampe ${stemHeight}`);
});

test("une barre se décale, et les mesures sélectionnées offrent une croix", async () => {
  const dom = new JSDOM("<!doctype html><html><body><div id='score'></div></body></html>");
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.HTMLElement = dom.window.HTMLElement;
  globalThis.SVGElement = dom.window.SVGElement;
  globalThis.Element = dom.window.Element;
  globalThis.Node = dom.window.Node;
  dom.window.SVGElement.prototype.getBBox = () => ({ x: 0, y: 0, width: 16, height: 16 });
  const { createScore } = await import("./score.js");
  const { hitAt, renderScore, setBarShare } = await import("./render.js");
  const host = document.getElementById("score");
  const score = createScore();
  score.measures = score.measures.slice(0, 4);
  assert.equal(setBarShare(score, 0, 0.75, { left: 1, right: 1 }), true);
  assert.equal(setBarShare(score, 3, 0.2), false);
  renderScore(host, score, { width: 1100, passage: { from: 1, to: 2 }, barline: 0 });
  const widths = [...host.querySelectorAll("[data-measure-span]")].map((node) => Number(node.getAttribute("width")));
  assert.equal(widths.length, 4);
  assert.ok(Math.abs(widths[0] / widths[1] - 3) < 0.08);
  assert.equal(host.querySelectorAll("[data-barline]").length, 3);
  assert.ok(host.querySelector("[data-barline-selected='0']"));
  assert.ok(host.querySelector("[data-delete-measures]"));
  const bar = [...host.querySelectorAll("[data-barline]")].map((node) => ({
    x: Number(node.getAttribute("x")) + 8,
    y: Number(node.getAttribute("y")) + 8,
  }))[0];
  const hits = renderScore(host, score, { width: 1100 });
  assert.equal(hitAt(hits, bar.x, bar.y)?.kind, "barline");
});
