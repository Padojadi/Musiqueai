import assert from "node:assert/strict";
import test from "node:test";
import { buildPdf, pageBreaks, spreadPage } from "./pdf.js";

test("les pages du PDF coupent entre les systèmes", () => {
  const spans = [
    { top: 0, height: 400 },
    { top: 400, height: 400 },
    { top: 800, height: 400 },
  ];
  const pages = pageBreaks(spans, 700);
  assert.equal(pages.length, 3);
  assert.deepEqual(pages[0], { top: 0, height: 400 });
  assert.deepEqual(pages[1], { top: 400, height: 400 });
  assert.ok(pages.every((page) => page.height <= 700));
  const packed = pageBreaks([
    { top: 0, height: 300 },
    { top: 300, height: 300 },
    { top: 600, height: 300 },
  ], 700);
  assert.equal(packed.length, 2);
  assert.deepEqual(packed[0], { top: 0, height: 600 });
  assert.deepEqual(packed[1], { top: 600, height: 300 });
});

test("une page pleine écarte les systèmes sans étirer les notes", () => {
  const placed = spreadPage([
    { top: 10, height: 300 },
    { top: 310, height: 280 },
  ], 800, true);
  assert.equal(placed.height, 800);
  assert.equal(placed.systems[0].sourceHeight, 300);
  assert.equal(placed.systems[0].y, 0);
  assert.equal(placed.systems[1].sourceTop, 310);
  assert.equal(placed.systems[1].y, 520);
  const last = spreadPage([{ top: 0, height: 300 }], 800, false);
  assert.equal(last.height, 300);
});

test("le PDF tient sur une page portrait", () => {
  const pdf = new TextDecoder().decode(buildPdf([{
    width: 200,
    height: 280,
    jpeg: Uint8Array.from([0xff, 0xd8, 0xff, 0xd9]),
  }]));
  assert.match(pdf, /MediaBox \[0 0 595 842\]/);
});
