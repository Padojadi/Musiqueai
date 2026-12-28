import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";

function lyricBaselines(host) {
  return [...host.querySelectorAll("[data-lyric]")].map((text) => {
    const size = Number(text.getAttribute("font-size")) || 22;
    return Number(text.getAttribute("y")) + Math.max(6, size * 0.28);
  }).sort((a, b) => a - b);
}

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
  open.measures = open.measures.slice(0, 5);
  renderScore(host, open, { width: 1100 });
  const staffLines = [...host.querySelectorAll("[data-staff-line]")];
  assert.equal(staffLines.length, 10);
  const spans = staffLines.map((line) => Number(line.getAttribute("x2")) - Number(line.getAttribute("x1")));
  assert.ok(spans.every((span) => span > 900));
  assert.ok(Math.max(...spans) - Math.min(...spans) < 1);

  const choir = createScore();
  choir.measures = choir.measures.slice(0, 4);
  addPart(choir, "choir");
  renderScore(host, choir, { width: 1100 });
  const groupingBars = [...host.querySelectorAll("rect")].filter((rect) => Number(rect.getAttribute("height")) > 80);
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
  assert.equal(host.querySelector("[data-lyric-line]"), null);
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
  const pairedLyrics = lyricBaselines(host);
  assert.equal(pairedStaff.length, 10);
  assert.equal(pairedLyrics.length, 1);
  assert.ok(Math.abs(pairedLyrics[0] - (pairedStaff[4] + pairedStaff[5]) / 2) < 1);
  assert.equal(host.querySelector("[data-lyric-line]"), null);
  const stem = host.querySelector(".vf-stem path");
  const points = [...stem.getAttribute("d").matchAll(/-?\d+(?:\.\d+)?/g)].map((item) => Number(item[0]));
  const ys = points.filter((_, index) => index % 2 === 1);
  const stemHeight = Math.max(...ys) - Math.min(...ys);
  assert.ok(Math.abs(stemHeight - 27.75) < 0.6, `hampe ${stemHeight}`);

  const stacked = createScore();
  stacked.showLyrics = true;
  stacked.measures = stacked.measures.slice(0, 5);
  insertEvent(stacked, stacked.staves[0].id, 0, 0, makeEvent({
    pitches: [{ step: "e", octave: 4, accidental: null }],
    duration: "q",
    lyric: "do",
  }));
  renderScore(host, stacked, { width: 900 });
  const stackedStaff = [...new Set([...host.querySelectorAll("[data-staff-line]")].map((line) => Number(line.getAttribute("y1"))))].sort((a, b) => a - b);
  const stackedLyrics = lyricBaselines(host);
  assert.equal(stackedStaff.length, 10);
  assert.ok(Math.abs(stackedLyrics[0] - (stackedStaff[4] + stackedStaff[5]) / 2) < 1);
  assert.equal(new Set([...host.querySelectorAll("[data-lyric]")].map((node) => node.getAttribute("font-size"))).size, 1);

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
  const verseLines = lyricBaselines(host);
  assert.equal(verseStaff.length, 10);
  assert.equal(verseLines.length, 2);
  assert.ok(Math.abs(verseLines[0] - (verseStaff[4] + verseStaff[5]) / 2) < 1);
  assert.ok(verseLines[1] > verseLines[0]);
  assert.ok(verseLines[1] < verseStaff[5]);
  assert.deepEqual([...new Set([...host.querySelectorAll("[data-lyric]")].map((node) => node.getAttribute("font-size")))], ["22"]);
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
  assert.ok(Math.abs(Number(title.getAttribute("x")) - 400) < 1);
  assert.equal(composer.textContent, "Martin");
  assert.equal(arranger.textContent, "Durand");
  assert.equal(composer.getAttribute("text-anchor"), "end");
  assert.ok(Number(composer.getAttribute("x")) > Number(title.getAttribute("x")));
  assert.ok(Number(arranger.getAttribute("y")) > Number(composer.getAttribute("y")));
  assert.equal(Number(composer.getAttribute("y")), 8 + 13 + 1.5 + 2 * (6 + 13));
  assert.equal(Number(arranger.getAttribute("y")), 14 + 13 + 13 + 1.5 + 2 * (6 + 13));
  headed.creditStyle = {
    composer: { font: "Caveat", size: 18, bold: true, italic: true, color: "#8c2f2a" },
    arranger: { font: "Outfit", size: 12, color: "#1d4e89" },
  };
  renderScore(host, headed, { width: 800 });
  const styledComposer = host.querySelector("[data-heading='composer']");
  const styledArranger = host.querySelector("[data-heading='arranger']");
  assert.match(styledComposer.getAttribute("font-family"), /Caveat/);
  assert.equal(styledComposer.getAttribute("font-size"), "18");
  assert.equal(styledComposer.getAttribute("font-weight"), "700");
  assert.equal(styledComposer.getAttribute("font-style"), "italic");
  assert.equal(styledComposer.getAttribute("fill"), "#8c2f2a");
  assert.match(styledArranger.getAttribute("font-family"), /Outfit/);
  assert.equal(styledArranger.getAttribute("font-size"), "12");
  assert.equal(styledArranger.getAttribute("fill"), "#1d4e89");
  headed.creditStyle.title = { font: "Caveat", size: 30, bold: true, color: "#8c2f2a", background: "#fff4d6" };
  renderScore(host, headed, { width: 800 });
  const styledTitle = host.querySelector("[data-heading='title']");
  assert.match(styledTitle.getAttribute("font-family"), /Caveat/);
  assert.equal(styledTitle.getAttribute("font-size"), "30");
  assert.equal(styledTitle.getAttribute("font-weight"), "700");
  assert.equal(styledTitle.getAttribute("fill"), "#8c2f2a");
  assert.equal(host.querySelector("[data-heading-background='title']")?.getAttribute("fill"), "#fff4d6");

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

test("les portées d'instruments s'écartent, les voix gardent leur écart", async () => {
  const dom = new JSDOM("<!doctype html><html><body><div id='score'></div></body></html>");
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.SVGElement = dom.window.SVGElement;
  dom.window.SVGElement.prototype.getBBox = () => ({ x: 0, y: 0, width: 16, height: 16 });
  const { addPart, createExample, createScore } = await import("./score.js");
  const { renderScore } = await import("./render.js");
  const host = document.getElementById("score");
  const score = createScore();
  score.measures = score.measures.slice(0, 2);
  addPart(score, "soprano");
  addPart(score, "alto");
  addPart(score, "violin");
  addPart(score, "viola");
  addPart(score, "piano");
  renderScore(host, score, { width: 900 });
  const ys = [...new Set([...host.querySelectorAll("[data-staff-line]")].map((line) => Number(line.getAttribute("y1"))))].sort((a, b) => a - b);
  const tops = ys.filter((y, index) => index === 0 || y - ys[index - 1] > 15);
  const gaps = tops.slice(1).map((y, index) => y - tops[index]);
  assert.deepEqual(score.staves.map((stave) => stave.part), ["melody", "soprano", "alto", "violin", "viola", "piano", "piano"]);
  assert.equal(gaps.length, 6);
  assert.ok(Math.abs(gaps[0] - 82) < 1);
  assert.ok(Math.abs(gaps[1] - 82) < 1);
  assert.ok(gaps.slice(2).every((gap) => Math.abs(gap - 160) < 1));

  const limited = createScore();
  limited.measures = limited.measures.slice(0, 8);
  const { addInstruments } = await import("./score.js");
  addInstruments(limited, "violin", [1]);
  renderScore(host, limited, { width: 1100 });
  const limitedYs = [...new Set([...host.querySelectorAll("[data-staff-line]")].map((line) => Number(line.getAttribute("y1"))))].sort((a, b) => a - b);
  const limitedTops = limitedYs.filter((y, index) => index === 0 || y - limitedYs[index - 1] > 15);
  assert.equal(limitedTops.length, 3);

  const prelude = createScore();
  prelude.preludeMeasures = 4;
  prelude.preludePerLine = 2;
  renderScore(host, prelude, { width: 1100 });
  assert.equal(host.querySelectorAll("[data-system]").length, 5);

  const printed = createExample();
  renderScore(host, printed, { width: 1120 });
  assert.equal(host.querySelectorAll("[data-system]").length, 2);
  assert.equal(host.querySelector("[data-lyric]")?.getAttribute("font-size"), "22");
  assert.equal(host.querySelector("[data-heading='title']")?.getAttribute("font-size"), "22");
  renderScore(host, printed, { width: 1120, compact: true });
  assert.equal(host.querySelectorAll("[data-system]").length, 2);
  assert.equal(host.querySelector("[data-lyric]")?.getAttribute("font-size"), "23");
  assert.equal(host.querySelector("[data-heading='title']")?.getAttribute("font-size"), "25");
  assert.equal(host.querySelector("[data-rest]") != null, true);
});

test("un punctum, un podatus et une psalmodie s'écrivent en notes carrées", async () => {
  const dom = new JSDOM("<!doctype html><html><body><div id='score'></div></body></html>");
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.SVGElement = dom.window.SVGElement;
  dom.window.SVGElement.prototype.getBBox = () => ({ x: 0, y: 0, width: 16, height: 16 });
  const { createScore, insertEvent, makeEvent } = await import("./score.js");
  const { renderScore } = await import("./render.js");
  const host = document.getElementById("score");
  const score = createScore();
  score.measures = score.measures.slice(0, 1);
  const stave = score.staves[0].id;
  insertEvent(score, stave, 0, 0, makeEvent({
    neume: "punctum",
    duration: "q",
    pitches: [{ step: "d", octave: 4 }],
  }));
  insertEvent(score, stave, 0, 1, makeEvent({
    neume: "podatus",
    duration: "q",
    pitches: [{ step: "c", octave: 4 }, { step: "e", octave: 4 }],
  }));
  insertEvent(score, stave, 0, 2, makeEvent({
    neume: "psalm",
    free: true,
    duration: "h",
    lyric: "Le Seigneur est",
    pitches: [{ step: "g", octave: 4 }],
  }));
  renderScore(host, score, { width: 900 });
  const punctum = host.querySelector("[data-neume='punctum']");
  const podatus = host.querySelector("[data-neume='podatus']");
  const psalm = host.querySelector("[data-neume='psalm']");
  assert.equal(punctum.querySelectorAll("rect").length, 1);
  assert.equal(podatus.querySelectorAll("rect").length, 2);
  assert.equal(psalm.getAttribute("data-free"), "1");
  assert.equal(psalm.querySelector("rect").getAttribute("fill"), "none");
  assert.ok(psalm.querySelector("line"));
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

test("un cartouche ovale se place tout en bas de la partition", async () => {
  const dom = new JSDOM("<!doctype html><html><body><div id='score'></div></body></html>");
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.SVGElement = dom.window.SVGElement;
  dom.window.SVGElement.prototype.getBBox = () => ({ x: 40, y: 80, width: 48, height: 18 });
  const { createScore, writeCartouche, styleCartouche } = await import("./score.js");
  const { renderScore } = await import("./render.js");
  const host = document.getElementById("score");
  const score = createScore();
  writeCartouche(score, "À la chorale");
  styleCartouche(score, {
    font: "Outfit",
    size: 22,
    bold: true,
    italic: false,
    underline: true,
    align: "left",
    color: "#1d4e89",
    background: "#c9ddff",
    border: "#1f6b4a",
  });
  const hits = renderScore(host, score, { width: 1000 });
  const oval = host.querySelector("[data-cartouche] ellipse");
  const text = host.querySelector("[data-cartouche-text]");
  const svg = host.querySelector("svg");
  const systems = [...host.querySelectorAll("[data-system]")];
  const last = systems[systems.length - 1];
  assert.ok(oval);
  assert.equal(oval.getAttribute("fill"), "#c9ddff");
  assert.equal(oval.getAttribute("stroke"), "#1f6b4a");
  assert.equal([...host.querySelectorAll("[data-cartouche-text]")].map((node) => node.textContent).join(""), "À la chorale");
  assert.match(text.getAttribute("font-family"), /Outfit/);
  assert.equal(text.getAttribute("font-size"), "22");
  assert.equal(text.getAttribute("font-weight"), "700");
  assert.equal(text.getAttribute("font-style"), "normal");
  assert.equal(text.getAttribute("text-decoration"), "underline");
  assert.equal(text.getAttribute("text-anchor"), "start");
  assert.equal(text.getAttribute("fill"), "#1d4e89");
  const { styleCartoucheSelection } = await import("./score.js");
  styleCartoucheSelection(score, 2, 4, { font: "Caveat", color: "#8c2f2a", highlight: "#fff4d6" });
  renderScore(host, score, { width: 1000 });
  const pieces = [...host.querySelectorAll("[data-cartouche-text]")];
  assert.equal(pieces.map((node) => node.textContent).join(""), "À la chorale");
  assert.ok(pieces.some((node) => node.textContent.includes("la") && /Caveat/.test(node.getAttribute("font-family")) && node.getAttribute("fill") === "#8c2f2a"));
  assert.ok(pieces.some((node) => node.textContent.includes("chorale") && /Outfit/.test(node.getAttribute("font-family"))));
  assert.equal(host.querySelector("[data-cartouche-highlight]")?.getAttribute("fill"), "#fff4d6");
  assert.ok(hits.some((hit) => hit.kind === "cartouche"));
  const ovalBottom = Number(oval.getAttribute("cy")) + Number(oval.getAttribute("ry"));
  assert.ok(ovalBottom <= Number(svg.getAttribute("height")));
  assert.ok(Number(oval.getAttribute("cy")) > Number(last.getAttribute("data-top")));
  assert.equal(
    Number(last.getAttribute("data-top")) + Number(last.getAttribute("data-height")),
    Number(svg.getAttribute("height")),
  );
});

test("le PDF garde une seule taille pour toutes les paroles", async () => {
  const dom = new JSDOM("<!doctype html><html><body><div id='score'></div></body></html>");
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.SVGElement = dom.window.SVGElement;
  const boxOf = (el) => {
    if (el.hasAttribute?.("data-lyric")) {
      const size = Number(el.getAttribute("font-size")) || 22;
      const width = Math.max(8, String(el.textContent || "").length * size * 0.62);
      const x = Number(el.getAttribute("x")) || 0;
      const y = Number(el.getAttribute("y")) || 0;
      return { x: x - width / 2, y: y - size, width, height: size };
    }
    const parent = el.parentNode;
    const bars = parent ? [...parent.querySelectorAll?.(".vf-stavebarline") || []] : [];
    const bar = el.classList?.contains("vf-stavebarline") ? el : el.closest?.(".vf-stavebarline");
    if (bar && bars.length) {
      const index = bars.indexOf(bar);
      return { x: 36 + index * 250, y: 40, width: 2, height: 80 };
    }
    if (el.classList?.contains("vf-notehead") || el.closest?.("[data-note-id]")) {
      const note = el.closest?.("[data-note-id]") || el;
      const notes = [...(note.parentNode?.querySelectorAll?.("[data-note-id]") || [])];
      const index = Math.max(0, notes.indexOf(note));
      return { x: 70 + index * 48, y: 70, width: 12, height: 12 };
    }
    return { x: 40, y: 40, width: 16, height: 16 };
  };
  dom.window.SVGElement.prototype.getBBox = function getBBox() { return boxOf(this); };

  const { createScore, insertEvent, makeEvent } = await import("./score.js");
  const { renderScore } = await import("./render.js");
  const host = document.getElementById("score");
  const score = createScore();
  score.showLyrics = true;
  score.composer = "Martin Dupont";
  score.arranger = "Atelier";
  score.measures = score.measures.slice(0, 4);
  const stave = score.staves[0].id;
  ["Au", "clair", "de", "Seigneur", "la", "lune"].forEach((lyric, index) => {
    insertEvent(score, stave, 0, index, makeEvent({
      pitches: [{ step: "c", octave: 4, accidental: null }],
      duration: "q",
      lyric,
    }));
  });
  renderScore(host, score, { width: 1120, compact: true });
  const sizes = [...host.querySelectorAll("[data-lyric]")].map((node) => node.getAttribute("font-size"));
  assert.equal(sizes.length, 6);
  assert.deepEqual([...new Set(sizes)], ["23"]);
  assert.equal(host.querySelector("[data-lyric-line]"), null);
  assert.equal(Number(host.querySelector("[data-heading='composer']").getAttribute("y")), 8 + 18 + 1.5 + 2 * (6 + 18));
  assert.equal(Number(host.querySelector("[data-heading='arranger']").getAttribute("y")), 14 + 18 + 18 + 1.5 + 2 * (6 + 18));
});

test("les mesures chargées s'élargissent, les mesures légères se resserrent", async () => {
  const dom = new JSDOM("<!doctype html><html><body><div id='score'></div></body></html>");
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.SVGElement = dom.window.SVGElement;
  dom.window.SVGElement.prototype.getBBox = () => ({ x: 0, y: 0, width: 16, height: 16 });

  const { createScore, insertEvent, makeEvent } = await import("./score.js");
  const { renderScore } = await import("./render.js");
  const host = document.getElementById("score");
  const score = createScore();
  score.measures = score.measures.slice(0, 4);
  const stave = score.staves[0].id;
  for (let index = 0; index < 4; index += 1) {
    insertEvent(score, stave, 0, index, makeEvent({
      pitches: [{ step: "c", octave: 4, accidental: null }],
      duration: "q",
    }));
  }
  insertEvent(score, stave, 1, 0, makeEvent({
    pitches: [{ step: "e", octave: 4, accidental: null }],
    duration: "h",
  }));
  insertEvent(score, stave, 1, 1, makeEvent({
    pitches: [{ step: "d", octave: 4, accidental: null }],
    duration: "h",
  }));
  insertEvent(score, stave, 2, 0, makeEvent({
    pitches: [{ step: "c", octave: 4, accidental: null }],
    duration: "w",
  }));
  for (let index = 0; index < 8; index += 1) {
    insertEvent(score, stave, 3, index, makeEvent({
      pitches: [{ step: "g", octave: 4, accidental: null }],
      duration: "8",
    }));
  }
  for (const compact of [false, true]) {
    renderScore(host, score, { width: 1120, compact });
    const widths = [0, 1, 2, 3].map((measure) => Number(host.querySelector(`[data-measure-width="${measure}"]`)?.getAttribute("data-width")));
    assert.equal(host.querySelector('[data-measure-width="0"]')?.getAttribute("data-figures"), "4");
    assert.equal(host.querySelector('[data-measure-width="1"]')?.getAttribute("data-figures"), "2");
    assert.equal(host.querySelector('[data-measure-width="2"]')?.getAttribute("data-figures"), "1");
    assert.equal(host.querySelector('[data-measure-width="3"]')?.getAttribute("data-figures"), "8");
    assert.ok(widths[0] > widths[1]);
    assert.ok(widths[1] > widths[2]);
    assert.ok(widths[3] > widths[0]);
    assert.ok(widths[3] > widths[1]);
    assert.ok(widths.every((width) => width > 40));
  }
});

test("les notes simultanées de deux voix restent alignées dans l'éditeur", async () => {
  const dom = new JSDOM("<!doctype html><html><body><div id='score'></div></body></html>");
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.HTMLElement = dom.window.HTMLElement;
  globalThis.SVGElement = dom.window.SVGElement;
  globalThis.Element = dom.window.Element;
  globalThis.Node = dom.window.Node;
  dom.window.SVGElement.prototype.getBBox = () => ({ x: 0, y: 0, width: 16, height: 16 });
  dom.window.HTMLElement.prototype.getBBox = () => ({ x: 0, y: 0, width: 16, height: 16 });

  const { addPart, createScore, insertEvent, makeEvent } = await import("./score.js");
  const { renderScore } = await import("./render.js");
  const host = document.getElementById("score");
  const score = createScore();
  score.keySignature = "Eb";
  score.staves = [];
  score.measures = [];
  addPart(score, "soprano");
  addPart(score, "alto");
  const [soprano, alto] = score.staves;
  for (let index = 0; index < 4; index += 1) {
    insertEvent(score, soprano.id, 0, index, makeEvent({
      pitches: [{ step: "b", octave: 4, accidental: null }],
      duration: "q",
    }));
    insertEvent(score, alto.id, 0, index, makeEvent({
      pitches: [{ step: "e", octave: 4, accidental: null }],
      duration: "q",
    }));
  }
  renderScore(host, score, { width: 1100 });
  const sopranoIds = score.measures[0].events[soprano.id].map((event) => event.id);
  const altoIds = score.measures[0].events[alto.id].map((event) => event.id);
  const xOf = (id) => {
    const path = host.querySelector(`[data-note-id="${id}"] .vf-notehead path`)?.getAttribute("d") || "";
    const match = path.match(/M\s*(-?\d+(?:\.\d+)?)/);
    return match ? Number(match[1]) : NaN;
  };
  for (let index = 0; index < 4; index += 1) {
    const sopranoX = xOf(sopranoIds[index]);
    const altoX = xOf(altoIds[index]);
    assert.ok(Number.isFinite(sopranoX) && Number.isFinite(altoX));
    assert.ok(Math.abs(sopranoX - altoX) < 2, `voix décalées : ${sopranoX} / ${altoX}`);
  }
});

test("les notes de même départ restent alignées quand les voix n'ont pas le même rythme", async () => {
  const dom = new JSDOM("<!doctype html><html><body><div id='score'></div></body></html>");
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.HTMLElement = dom.window.HTMLElement;
  globalThis.SVGElement = dom.window.SVGElement;
  globalThis.Element = dom.window.Element;
  globalThis.Node = dom.window.Node;
  dom.window.SVGElement.prototype.getBBox = () => ({ x: 0, y: 0, width: 16, height: 16 });
  dom.window.HTMLElement.prototype.getBBox = () => ({ x: 0, y: 0, width: 16, height: 16 });

  const { addPart, createScore, insertEvent, makeEvent } = await import("./score.js");
  const { renderScore } = await import("./render.js");
  const host = document.getElementById("score");
  const score = createScore();
  score.staves = [];
  score.measures = [];
  addPart(score, "soprano");
  addPart(score, "alto");
  const [soprano, alto] = score.staves;
  insertEvent(score, soprano.id, 0, 0, makeEvent({ rest: true, pitches: [], duration: "q" }));
  insertEvent(score, soprano.id, 0, 1, makeEvent({ pitches: [{ step: "g", octave: 4 }], duration: "q" }));
  insertEvent(score, soprano.id, 0, 2, makeEvent({ pitches: [{ step: "a", octave: 4 }], duration: "h" }));
  insertEvent(score, alto.id, 0, 0, makeEvent({ pitches: [{ step: "e", octave: 4 }], duration: "h" }));
  insertEvent(score, alto.id, 0, 1, makeEvent({ pitches: [{ step: "f", octave: 4 }], duration: "q" }));
  insertEvent(score, alto.id, 0, 2, makeEvent({ pitches: [{ step: "g", octave: 4 }], duration: "q" }));
  renderScore(host, score, { width: 1100 });
  const xOf = (id) => {
    const path = host.querySelector(`[data-note-id="${id}"] .vf-notehead path`)?.getAttribute("d") || "";
    const match = path.match(/M\s*(-?\d+(?:\.\d+)?)/);
    return match ? Number(match[1]) : NaN;
  };
  const sopranoLate = xOf(score.measures[0].events[soprano.id][2].id);
  const altoLate = xOf(score.measures[0].events[alto.id][1].id);
  assert.ok(Number.isFinite(sopranoLate) && Number.isFinite(altoLate));
  assert.ok(Math.abs(sopranoLate - altoLate) < 2, `voix décalées : ${sopranoLate} / ${altoLate}`);
});
