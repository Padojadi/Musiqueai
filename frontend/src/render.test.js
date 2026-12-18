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
  const bassLyricGap = pairedLyrics[1] - pairedStaff[9];
  assert.ok(bassLyricGap > 36 && bassLyricGap < 52, `basse ${bassLyricGap}`);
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
  assert.ok(Math.abs(Number(title.getAttribute("x")) - 400) < 1);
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

test("les voix réunies se superposent sur chaque syllabe", async () => {
  const dom = new JSDOM("<!doctype html><html><body><div id='score'></div></body></html>");
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.SVGElement = dom.window.SVGElement;
  globalThis.HTMLElement = dom.window.HTMLElement;
  dom.window.SVGElement.prototype.getBBox = () => ({ x: 0, y: 0, width: 16, height: 16 });
  const { createExample, combineVoices } = await import("./score.js");
  const { harmonize } = await import("./harmony.js");
  const { renderScore } = await import("./render.js");
  const score = createExample();
  harmonize(score);
  combineVoices(score, score.staves[0].id);
  const host = document.getElementById("score");
  renderScore(host, score, { width: 1200 });
  const headX = (event) => {
    const el = host.querySelector(`[id="vf-${event.id}"]`);
    assert.equal(el?.getAttribute("data-note-id"), event.id);
    return Number((el.querySelector(".vf-notehead path")?.getAttribute("d") || "").match(/M([0-9.]+)/)?.[1]);
  };
  for (const part of ["women", "men"]) {
    const stave = score.staves.find((item) => item.part === part);
    const upper = [];
    const lower = [];
    for (const measure of score.measures) {
      for (const event of measure.events[stave.id] || []) {
        if (event.rest) continue;
        (event.voice === 2 ? lower : upper).push(headX(event));
      }
    }
    assert.ok(upper.length >= 4);
    assert.equal(upper.length, lower.length);
    upper.forEach((x, index) => assert.ok(Math.abs(x - lower[index]) < 1, `${part} ${index}`));
  }
  const aus = [...host.querySelectorAll("[data-lyric]")].filter((el) => el.textContent === "Au");
  const rows = new Set(aus.map((el) => el.getAttribute("y")));
  assert.equal(aus.length, rows.size);
  assert.ok(aus.length >= 1);
});

test("le PDF paysage aligne les barres et garde chaque mesure complète", async () => {
  const dom = new JSDOM("<!doctype html><html><body><div id='score'></div></body></html>");
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.SVGElement = dom.window.SVGElement;
  globalThis.HTMLElement = dom.window.HTMLElement;
  dom.window.SVGElement.prototype.getBBox = () => ({ x: 0, y: 0, width: 16, height: 16 });
  const { createExample, createScore, combineVoices, insertEvent, makeEvent, measureUsed } = await import("./score.js");
  const { harmonize } = await import("./harmony.js");
  const { renderScore } = await import("./render.js");
  const { PDF_SCORE_WIDTH } = await import("./pdf.js");
  const { measureUnits } = await import("./theory.js");
  const host = document.getElementById("score");

  function systemsOf(score) {
    renderScore(host, score, { width: PDF_SCORE_WIDTH });
    const rows = [];
    for (const el of host.querySelectorAll(".vf-stavebarline rect")) {
      const x = Math.round(Number(el.getAttribute("x")));
      const y = Number(el.getAttribute("y"));
      const row = rows.find((item) => Math.abs(item.y - y) < 8);
      if (row) row.xs.push(x);
      else rows.push({ y, xs: [x] });
    }
    const systems = [];
    for (const row of rows) {
      const key = [...row.xs].sort((a, b) => a - b).join(",");
      const last = systems.at(-1);
      if (last && last.key === key) last.rows.push(row);
      else systems.push({ key, rows: [row] });
    }
    const notes = [...host.querySelectorAll(".vf-stavenote")].flatMap((el) => {
      if (el.getAttribute("data-rest")) return [];
      const path = el.querySelector(".vf-notehead path")?.getAttribute("d") || "";
      const xs = [...path.matchAll(/[ML]([0-9.]+)/g)].map((match) => Number(match[1]));
      const ys = [...path.matchAll(/[ML][0-9.]+ ([0-9.]+)/g)].map((match) => Number(match[1]));
      if (!xs.length) return [];
      return [{ left: Math.min(...xs), right: Math.max(...xs), y: Math.min(...ys) }];
    });
    return { systems, notes };
  }

  const score = createExample();
  harmonize(score);
  combineVoices(score, score.staves[0].id);
  const capacity = measureUnits(score.timeSignature);
  for (const stave of score.staves) {
    for (const measure of score.measures) {
      const events = measure.events[stave.id] || [];
      if (!events.length) continue;
      for (const voice of [1, 2]) {
        const layer = events.filter((event) => (event.voice === 2 ? 2 : 1) === voice);
        if (!layer.length) continue;
        assert.equal(measureUsed(layer), capacity, stave.part || stave.name);
      }
    }
  }
  const drawn = systemsOf(score);
  assert.ok(drawn.systems.length >= 2);
  assert.equal(drawn.systems[0].rows.length, score.staves.length);
  assert.ok(drawn.systems[0].key.split(",").length >= 5);
  for (const note of drawn.notes) {
    const row = drawn.systems.flatMap((system) => system.rows).reduce((best, item) => (
      !best || Math.abs(item.y - note.y) < Math.abs(best.y - note.y) ? item : best
    ), null);
    const bars = [...row.xs].sort((a, b) => a - b);
    const mid = (note.left + note.right) / 2;
    let left = bars[0];
    let right = bars.at(-1);
    for (let index = 0; index < bars.length - 1; index += 1) {
      if (mid >= bars[index] && mid <= bars[index + 1]) {
        left = bars[index];
        right = bars[index + 1];
        break;
      }
    }
    assert.ok(note.left >= left - 1 && note.right <= right + 1);
  }

  const dense = createScore();
  dense.showLyrics = true;
  const staveId = dense.staves[0].id;
  for (let measure = 0; measure < 4; measure += 1) {
    for (let index = 0; index < 16; index += 1) {
      insertEvent(dense, staveId, measure, index, makeEvent({
        duration: "16",
        lyric: "la",
        pitches: [{ step: "c", octave: 4 }],
      }));
    }
    assert.equal(measureUsed(dense.measures[measure].events[staveId]), measureUnits(dense.timeSignature));
  }
  const packed = systemsOf(dense);
  assert.equal(packed.systems[0].key.split(",").length, 5);
  for (const note of packed.notes) {
    const bars = packed.systems[0].rows[0].xs;
    const mid = (note.left + note.right) / 2;
    const home = bars.findIndex((bar, index) => index < bars.length - 1 && mid >= bar && mid <= bars[index + 1]);
    assert.ok(home >= 0);
    assert.ok(note.left >= bars[home] - 1 && note.right <= bars[home + 1] + 1);
  }
});
