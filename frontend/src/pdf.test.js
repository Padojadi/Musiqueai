import assert from "node:assert/strict";
import test from "node:test";
import { pageBreaks } from "./pdf.js";

test("la page PDF reste en portrait", async () => {
  const { PAGE_HEIGHT, PAGE_WIDTH } = await import("./pdf.js");
  assert.ok(PAGE_HEIGHT > PAGE_WIDTH);
});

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

test("une bibliothèque trop lourde laisse encore ouvrir le chant", async () => {
  const source = await import("node:fs").then((fs) => fs.readFileSync(new URL("./app.js", import.meta.url), "utf8"));
  assert.match(source, /function saveLibrary\(scores\)/);
  assert.match(source, /QuotaExceededError/);
  assert.match(source, /kept = kept\.slice\(0, -1\)/);
  const receive = source.slice(source.indexOf("async function receiveFile"), source.indexOf("async function takeInbox"));
  assert.match(receive, /data = await importDocument\(name, bytes\)/);
  assert.doesNotMatch(receive, /openScore\(data\);\n    pinStatus[\s\S]*catch \(error\)/);
});

test("le PDF garde la police du cartouche", async () => {
  const source = await import("node:fs").then((fs) => fs.readFileSync(new URL("./pdf.js", import.meta.url), "utf8"));
  assert.match(source, /data-heading='title'/);
  assert.match(source, /data-heading='composer'/);
  assert.match(source, /data-heading='arranger'/);
});
