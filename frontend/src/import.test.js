import assert from "node:assert/strict";
import test from "node:test";
import { deflateRawSync, deflateSync } from "node:zlib";
import { importDocument, importMusicXml, importPdf, pdfPageImages } from "./import.js";
import { attachScore, buildPdf } from "./pdf.js";
import { exportMidi } from "./midi.js";
import { createScore, exportMusicXml, insertEvent, makeEvent } from "./score.js";
import { midiOf } from "./theory.js";

function sungScore() {
  const score = createScore();
  score.title = "Chant du soir";
  score.composer = "Martin";
  score.arranger = "Durand";
  score.keySignature = "G";
  score.tempo = 88;
  const stave = score.staves[0].id;
  insertEvent(score, stave, 0, 0, makeEvent({
    pitches: [{ step: "f", octave: 4 }],
    duration: "q",
    lyric: "la",
  }));
  return score;
}

test("une partition MusicXML revient avec son titre, sa note et son texte", async () => {
  const score = sungScore();
  const imported = await importDocument("chant.musicxml", new TextEncoder().encode(exportMusicXml(score)));
  assert.equal(imported.title, "Chant du soir");
  assert.equal(imported.composer, "Martin");
  assert.equal(imported.arranger, "Durand");
  assert.equal(imported.keySignature, "G");
  assert.equal(imported.tempo, 88);
  const note = imported.measures[0].events[imported.staves[0].id][0];
  assert.equal(note.lyric, "la");
  assert.equal(note.pitches[0].step, "f");
  assert.equal(midiOf(note.pitches[0], imported.keySignature), 66);
  assert.equal(imported.staves[0].instrument, "melody");
  assert.equal(imported.showLyrics, true);
});

test("un fichier MIDI revient avec la hauteur et le texte", async () => {
  const score = sungScore();
  const imported = await importDocument("chant.mid", exportMidi(score));
  assert.equal(imported.title, "Chant du soir");
  assert.equal(imported.tempo, 88);
  const note = imported.measures.flatMap((measure) => measure.events[imported.staves[0].id] || []).find((event) => !event.rest);
  assert.ok(note);
  assert.equal(note.lyric, "la");
  assert.equal(midiOf(note.pitches[0], imported.keySignature), midiOf(score.measures[0].events[score.staves[0].id][0].pitches[0], "G"));
});

test("un PDF qui contient le MusicXML se chante, une image seule non", async () => {
  const xml = exportMusicXml(sungScore());
  const plain = new TextEncoder().encode(`%PDF-1.4\n${xml}\n%%EOF`);
  const fromPlain = await importPdf(plain);
  assert.equal(fromPlain.title, "Chant du soir");
  const packed = deflateSync(Buffer.from(xml));
  const stream = Buffer.concat([
    Buffer.from("%PDF-1.4\n1 0 obj\n<< /Length "),
    Buffer.from(String(packed.length)),
    Buffer.from(" >>\nstream\n"),
    packed,
    Buffer.from("\nendstream\nendobj\n%%EOF"),
  ]);
  const fromStream = await importPdf(stream);
  assert.equal(fromStream.measures[0].events[fromStream.staves[0].id][0].lyric, "la");
  await assert.rejects(() => importDocument("image.pdf", new TextEncoder().encode("%PDF-1.4\nimage")), (error) => error.message === "pdf");
  const raw = deflateRawSync(Buffer.from(xml));
  const compressed = Buffer.concat([
    Buffer.from("%PDF-1.4\n1 0 obj\n<< /Filter /FlateDecode /Length "),
    Buffer.from(String(raw.length)),
    Buffer.from(" >>\nstream\n"),
    raw,
    Buffer.from("\nendstream\nendobj\n%%EOF"),
  ]);
  const fromRaw = await importPdf(compressed);
  assert.equal(fromRaw.title, "Chant du soir");
  const indirect = Buffer.concat([
    Buffer.from("%PDF-1.4\n2 0 obj\n"),
    Buffer.from(String(raw.length)),
    Buffer.from("\nendobj\n1 0 obj\n<< /Filter /FlateDecode /Length 2 0 R >>\nstream\n"),
    raw,
    Buffer.from("\nendstream\nendobj\n%%EOF"),
  ]);
  const fromIndirect = await importPdf(indirect);
  assert.equal(fromIndirect.title, "Chant du soir");
  assert.equal(fromIndirect.measures[0].events[fromIndirect.staves[0].id][0].lyric, "la");
  const wrapped = attachScore(buildPdf([{ width: 2, height: 1, jpeg: Uint8Array.from([0xff, 0xd8, 0xff, 0xd9]) }]), xml);
  const fromLutrin = await importPdf(wrapped);
  assert.equal(fromLutrin.title, "Chant du soir");
  assert.equal(fromLutrin.measures[0].events[fromLutrin.staves[0].id][0].lyric, "la");
  const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0xff, 0xd9]);
  const pages = pdfPageImages(buildPdf([{ width: 2, height: 1, jpeg }]));
  assert.equal(pages.length, 1);
  assert.equal(pages[0].mime, "image/jpeg");
  assert.equal(pages[0].bytes.length, jpeg.length);
  assert.equal(pages[0].bytes[0], 0xff);
  assert.equal(pages[0].bytes[1], 0xd8);
  assert.equal(pages[0].bytes[pages[0].bytes.length - 1], 0xd9);
});

test("un PDF qui embarque une archive MusicXML s'ouvre", async () => {
  const xml = exportMusicXml(sungScore());
  const name = Buffer.from("score.xml");
  const file = Buffer.from(xml);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(name.length, 26);
  local.writeUInt32LE(file.length, 18);
  local.writeUInt32LE(file.length, 22);
  const packed = Buffer.concat([Buffer.from("%PDF-1.4\n"), local, name, file, Buffer.from("\n%%EOF")]);
  const score = await importPdf(packed);
  assert.equal(score.title, "Chant du soir");
  const direct = await importDocument("chant.mxl", Buffer.concat([local, name, file]));
  assert.equal(direct.measures[0].events[direct.staves[0].id][0].lyric, "la");
});

test("deux portées MusicXML restent deux portées", () => {
  const xml = `<?xml version="1.0"?>
<score-partwise version="3.1">
  <work><work-title>Duo</work-title></work>
  <part-list>
    <score-part id="P1"><part-name>Soprano</part-name></score-part>
    <score-part id="P2"><part-name>Piano</part-name></score-part>
  </part-list>
  <part id="P1">
    <measure number="1">
      <attributes><divisions>1</divisions><key><fifths>0</fifths><mode>major</mode></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>
      <note><pitch><step>C</step><octave>5</octave></pitch><duration>1</duration><type>quarter</type><lyric><text>do</text></lyric></note>
    </measure>
  </part>
  <part id="P2">
    <measure number="1">
      <note><pitch><step>C</step><octave>3</octave></pitch><duration>1</duration><type>quarter</type></note>
    </measure>
  </part>
</score-partwise>`;
  const score = importMusicXml(xml);
  assert.equal(score.staves[0].instrument, "soprano");
  assert.equal(score.staves[1].instrument, "piano");
  assert.equal(score.measures[0].events[score.staves[0].id][0].lyric, "do");
  assert.equal(score.measures[0].events[score.staves[1].id][0].pitches[0].octave, 3);
});

test("plusieurs lignes de paroles MusicXML restent séparées", () => {
  const xml = `<?xml version="1.0"?>
<score-partwise version="3.1">
  <part-list><score-part id="P1"><part-name>Mélodie</part-name></score-part></part-list>
  <part id="P1"><measure number="1">
    <attributes><divisions>1</divisions><clef><sign>G</sign><line>2</line></clef></attributes>
    <note><pitch><step>C</step><octave>5</octave></pitch><duration>1</duration><type>quarter</type>
      <lyric number="1"><text>Au</text></lyric>
      <lyric number="2"><text>Dans</text></lyric>
    </note>
  </measure></part>
</score-partwise>`;
  const score = importMusicXml(xml);
  const event = score.measures[0].events[score.staves[0].id][0];
  assert.equal(event.lyric, "Au");
  assert.deepEqual(event.verses, ["Dans"]);
});

test("les silences masqués, les liaisons et les reprises reviennent du MusicXML", () => {
  const score = sungScore();
  const stave = score.staves[0].id;
  score.measures[0].startRepeat = true;
  score.measures[0].endRepeat = true;
  const note = score.measures[0].events[stave][0];
  note.tie = true;
  insertEvent(score, stave, 0, 1, makeEvent({ rest: true, pitches: [], duration: "q" }));
  score.measures[0].events[stave][1].hidden = true;
  const xml = exportMusicXml(score);
  assert.match(xml, /print-object="no"/);
  assert.match(xml, /<tie type="start"\/>/);
  assert.match(xml, /repeat direction="forward"/);
  assert.match(xml, /repeat direction="backward"/);
  const imported = importMusicXml(xml);
  const events = imported.measures[0].events[imported.staves[0].id];
  assert.equal(events[0].tie, true);
  assert.equal(events[1].hidden, true);
  assert.equal(imported.measures[0].startRepeat, true);
  assert.equal(imported.measures[0].endRepeat, true);
});

test("un PDF Lutrin rend la partition JSON sans perdre les silences masqués", async () => {
  const score = sungScore();
  const stave = score.staves[0].id;
  insertEvent(score, stave, 0, 1, makeEvent({ rest: true, pitches: [], duration: "q" }));
  score.measures[0].events[stave][1].hidden = true;
  score.measures[0].startRepeat = true;
  const { exportJson } = await import("./score.js");
  const pdf = attachScore(
    buildPdf([{ width: 2, height: 1, jpeg: Uint8Array.from([0xff, 0xd8, 0xff, 0xd9]) }]),
    exportMusicXml(score),
    exportJson(score),
  );
  const imported = await importPdf(pdf);
  assert.equal(imported.measures[0].events[imported.staves[0].id][1].hidden, true);
  assert.equal(imported.measures[0].startRepeat, true);
});

test("une mesure incomplète ou trop longue est recalée sur le chiffrage", () => {
  const xml = `<?xml version="1.0"?><score-partwise><part-list><score-part id="P1"><part-name>Chant</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type></note></measure><measure number="2"><note><rest/><duration>6</duration><type>whole</type><dot/></note></measure><measure number="3"><note><pitch><step>E</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type></note><note><chord/><pitch><step>E</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type></note><note><pitch><step>G</step><octave>4</octave></pitch><duration>3</duration><type>half</type><dot/></note></measure></part></score-partwise>`;
  const imported = importMusicXml(xml);
  const stave = imported.staves[0].id;
  const first = imported.measures[0].events[stave];
  const filled = first.reduce((sum, event) => sum + ({ w: 4, h: 2, q: 1, 8: 0.5 }[event.duration] || 0) * (event.dots ? 1.5 : 1), 0);
  assert.equal(filled, 4);
  assert.equal(first[0].pitches[0].step, "c");
  assert.ok(first.slice(1).every((event) => event.rest && event.hidden));
  const second = imported.measures[1].events[stave];
  assert.equal(second.length, 1);
  assert.equal(second[0].duration, "w");
  assert.equal(second[0].dots, 0);
  assert.deepEqual(imported.measures[2].events[stave][0].pitches.map((pitch) => pitch.step), ["e"]);
});

test("un MusicXML UTF-16 est lu", async () => {
  const xml = exportMusicXml(sungScore());
  const utf16 = Buffer.from(`\uFEFF${xml}`, "utf16le");
  const imported = await importDocument("chant.xml", utf16);
  assert.equal(imported.title, "Chant du soir");
  assert.equal(imported.measures[0].events[imported.staves[0].id][0].lyric, "la");
});
