import { buildTimeline } from "./score.js";
import { DYNAMIC_VELOCITY, INSTRUMENTS, heardInstrument, midiOf } from "./theory.js";

const PPQ = 480;
const UNIT = PPQ / 96;
const PROGRAM = Object.fromEntries(INSTRUMENTS.map((item) => [item.id, item.program]));

function bytesOf(values) {
  return Uint8Array.from(values);
}

function varLen(value) {
  const bytes = [value & 0x7f];
  let rest = value >> 7;
  while (rest > 0) {
    bytes.unshift((rest & 0x7f) | 0x80);
    rest >>= 7;
  }
  return bytes;
}

function textBytes(value) {
  return Array.from(new TextEncoder().encode(String(value).slice(0, 80)));
}

function textMeta(order, type, value) {
  const bytes = textBytes(value);
  return { tick: 0, order, bytes: [0xff, type, ...varLen(bytes.length), ...bytes] };
}

function soundingUnits(event, units) {
  const marks = event.articulations || [];
  let gate = 1;
  if (marks.includes("av")) gate = 0.3;
  else if (marks.includes("a.")) gate = 0.45;
  if (marks.includes("a@a")) gate *= 1.5;
  return Math.max(1, Math.round(units * gate));
}

function performance(score) {
  const timeline = buildTimeline(score);
  const byStave = new Map();
  for (const item of timeline.items) {
    const list = byStave.get(item.staveId) || [];
    list.push({ ...item, skip: false, soundEnd: item.start + item.duration });
    byStave.set(item.staveId, list);
  }
  for (const list of byStave.values()) {
    for (let index = 1; index < list.length; index += 1) {
      const previous = list[index - 1];
      const current = list[index];
      if (!previous.event.tie || previous.event.rest || current.event.rest) continue;
      const before = previous.event.pitches.map((pitch) => midiOf(pitch, score.keySignature));
      const after = new Set(current.event.pitches.map((pitch) => midiOf(pitch, score.keySignature)));
      if (!before.length || !before.every((midi) => after.has(midi))) continue;
      let head = index - 1;
      while (head > 0 && list[head].skip) head -= 1;
      list[head].soundEnd = current.start + current.duration;
      current.skip = true;
    }
  }
  return byStave;
}

function track(events) {
  const sorted = [...events].sort((a, b) => a.tick - b.tick || a.order - b.order);
  const data = [];
  let tick = 0;
  for (const event of sorted) {
    data.push(...varLen(event.tick - tick), ...event.bytes);
    tick = event.tick;
  }
  data.push(...varLen(0), 0xff, 0x2f, 0x00);
  const length = data.length;
  return bytesOf([
    ..."MTrk".split("").map((char) => char.charCodeAt(0)),
    (length >> 24) & 0xff,
    (length >> 16) & 0xff,
    (length >> 8) & 0xff,
    length & 0xff,
    ...data,
  ]);
}

function channelOf(score) {
  const channels = new Map();
  let next = 0;
  for (const stave of score.staves) {
    const percussion = stave.clef === "percussion" || (stave.instrument || score.instrument) === "percussion";
    if (percussion) {
      channels.set(stave.id, 9);
      continue;
    }
    if (next === 9) next += 1;
    channels.set(stave.id, next % 16);
    next += 1;
  }
  return channels;
}

export function exportMidi(score) {
  const channels = channelOf(score);
  const played = performance(score);
  const [beats, beatType] = String(score.timeSignature || "4/4").split("/").map(Number);
  const tempo = Math.round(60000000 / Math.max(1, score.tempo || 96));
  const tempoTrack = track([
    textMeta(0, 0x03, score.title || "Sans titre"),
    textMeta(1, 0x01, score.composer || ""),
    textMeta(2, 0x01, score.arranger || ""),
    {
      tick: 0,
      order: 3,
      bytes: [0xff, 0x51, 0x03, (tempo >> 16) & 0xff, (tempo >> 8) & 0xff, tempo & 0xff],
    },
    {
      tick: 0,
      order: 4,
      bytes: [0xff, 0x58, 0x04, beats || 4, Math.round(Math.log2(beatType || 4)), 24, 8],
    },
  ]);
  const tracks = [tempoTrack];
  for (const stave of score.staves) {
    const channel = channels.get(stave.id);
    const instrument = heardInstrument(score, stave);
    const events = [{
      tick: 0,
      order: 0,
      bytes: [0xc0 | channel, PROGRAM[instrument] ?? 0],
    }, {
      tick: 0,
      order: 1,
      bytes: [0xff, 0x03, ...varLen(textBytes(stave.name || "Portée").length), ...textBytes(stave.name || "Portée")],
    }];
    for (const item of played.get(stave.id) || []) {
      if (item.skip || item.event.rest || !item.event.pitches.length) continue;
      const velocity = Math.max(1, Math.min(127, Math.round(((DYNAMIC_VELOCITY[item.dynamic] || 0.68) + (item.boost || 0)) * 110)));
      const start = Math.round(item.start * UNIT);
      const end = start + soundingUnits(item.event, item.soundEnd - item.start) * UNIT;
      if (item.event.lyric) {
        const lyric = textBytes(item.event.lyric);
        events.push({ tick: start, order: 2, bytes: [0xff, 0x05, ...varLen(lyric.length), ...lyric] });
      }
      for (const pitch of item.event.pitches) {
        const note = Math.max(0, Math.min(127, midiOf(pitch, score.keySignature)));
        events.push({ tick: start, order: 3, bytes: [0x90 | channel, note, velocity] });
        events.push({ tick: Math.max(start + 1, end), order: 2, bytes: [0x80 | channel, note, 0] });
      }
    }
    tracks.push(track(events));
  }
  const header = bytesOf([
    ..."MThd".split("").map((char) => char.charCodeAt(0)),
    0, 0, 0, 6,
    0, 1,
    (tracks.length >> 8) & 0xff, tracks.length & 0xff,
    (PPQ >> 8) & 0xff, PPQ & 0xff,
  ]);
  const size = tracks.reduce((sum, item) => sum + item.length, header.length);
  const file = new Uint8Array(size);
  file.set(header, 0);
  let offset = header.length;
  for (const item of tracks) {
    file.set(item, offset);
    offset += item.length;
  }
  return file;
}
