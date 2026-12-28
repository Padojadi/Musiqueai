import { pitchFromMidi } from "./sing.js";
import { blankMeasure, createScore, isScore, makeEvent, nameVoices, uid } from "./score.js";
import { eventUnits, measureUnits, signatureMap } from "./theory.js";
import { alignChoirSyllables, decodePdfPages, recoverPrintedScore } from "./recover.js";

const MAJOR_KEYS = ["Cb", "Gb", "Db", "Ab", "Eb", "Bb", "F", "C", "G", "D", "A", "E", "B", "F#", "C#"];
const MINOR_KEYS = ["Abm", "Ebm", "Bbm", "Fm", "Cm", "Gm", "Dm", "Am", "Em", "Bm", "F#m", "C#m", "G#m", "D#m", "A#m"];
const TYPE = {
  whole: "w", half: "h", quarter: "q", eighth: "8",
  "16th": "16", "32nd": "32", "64th": "64", "128th": "128",
};
const GRID = [
  [384, "w", 0], [336, "h", 2], [288, "h", 1], [192, "h", 0],
  [168, "q", 2], [144, "q", 1], [96, "q", 0], [84, "8", 2], [72, "8", 1],
  [48, "8", 0], [36, "16", 1], [24, "16", 0], [18, "32", 1], [12, "32", 0],
  [6, "64", 0], [3, "128", 0],
];
const PROGRAMS = {
  0: "piano", 1: "piano-bright", 4: "piano-electric", 6: "harpsichord", 7: "clavinet",
  16: "organ", 19: "organ", 21: "accordion", 22: "harmonica",
  24: "guitar-nylon", 25: "guitar", 40: "violin", 41: "viola", 42: "cello", 43: "contrabass",
  45: "pizzicato", 46: "harp", 48: "string-ensemble",
  52: "soprano", 53: "melody", 54: "solo",
  56: "trumpet", 57: "trombone", 58: "tuba", 60: "horn",
  64: "soprano-sax", 65: "alto-sax", 66: "tenor-sax", 67: "baritone-sax",
  68: "oboe", 69: "english-horn", 70: "bassoon", 71: "clarinet", 72: "piccolo", 73: "flute", 74: "recorder",
};

function decode(value) {
  return String(value)
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", "\"")
    .replaceAll("&apos;", "'")
    .replaceAll("&amp;", "&");
}

function parseXml(source) {
  const xml = String(source).replace(/^\uFEFF/, "").replace(/<\?[\s\S]*?\?>/g, "").replace(/<!DOCTYPE[\s\S]*?>/g, "");
  let index = 0;
  function nodes(stop) {
    const list = [];
    while (index < xml.length) {
        if (xml.startsWith("</", index)) {
        const end = xml.indexOf(">", index);
        const tag = xml.slice(index + 2, end < 0 ? xml.length : end).trim().replace(/^.*:/, "");
        if (stop && tag === stop) {
          index = (end < 0 ? xml.length : end) + 1;
          return list;
        }
        break;
      }
      if (xml.startsWith("<!--", index)) {
        const end = xml.indexOf("-->", index);
        index = end < 0 ? xml.length : end + 3;
        continue;
      }
      if (xml[index] !== "<") {
        const next = xml.indexOf("<", index);
        const raw = xml.slice(index, next < 0 ? xml.length : next);
        index = next < 0 ? xml.length : next;
        const text = raw.replace(/\s+/g, " ").trim();
        if (text) list.push(decode(text));
        continue;
      }
      const end = xml.indexOf(">", index);
      if (end < 0) break;
      let head = xml.slice(index + 1, end).trim();
      index = end + 1;
      if (!head || head.startsWith("!") || head.startsWith("?")) continue;
      const self = head.endsWith("/");
      if (self) head = head.slice(0, -1).trim();
      const name = head.split(/\s/)[0].replace(/^.*:/, "");
      const attrs = {};
      const attrRe = /([\w:.-]+)\s*=\s*("([^"]*)"|'([^']*)')/g;
      let match = attrRe.exec(head);
      while (match) {
        attrs[match[1].replace(/^.*:/, "")] = decode(match[3] ?? match[4] ?? "");
        match = attrRe.exec(head);
      }
      list.push({ name, attrs, children: self ? [] : nodes(name) });
    }
    return list;
  }
  return nodes(null)[0] || null;
}

function elements(node) {
  return (node?.children || []).filter((child) => child && typeof child === "object");
}

function textOf(node) {
  if (!node) return "";
  return node.children.filter((child) => typeof child === "string").join("").trim();
}

function first(node, name) {
  return elements(node).find((child) => child.name === name) || null;
}

function all(node, name) {
  return elements(node).filter((child) => child.name === name);
}

function childText(node, name) {
  return textOf(first(node, name));
}

function keyFromFifths(fifths, mode) {
  const at = Math.max(0, Math.min(14, Number(fifths || 0) + 7));
  return mode === "minor" ? MINOR_KEYS[at] : MAJOR_KEYS[at];
}

function clefOf(sign, line) {
  if (sign === "F") return "bass";
  if (sign === "C") return Number(line) >= 4 ? "tenor" : "alto";
  if (sign === "percussion") return "percussion";
  return "treble";
}

function fitDuration(units) {
  const size = Math.max(3, Math.round(units));
  let best = GRID[GRID.length - 1];
  for (const row of GRID) {
    if (row[0] <= size + 2 && row[0] >= best[0]) best = row;
  }
  return { duration: best[1], dots: best[2] };
}

function voiceIdentity(name, program) {
  const folded = String(name || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const named = (
    /piano/.test(folded) ? "piano"
    : /contrebasse|contrabass/.test(folded) ? "contrabass"
    : /violoncelle|cello/.test(folded) ? "cello"
    : /saxophone/.test(folded) ? "alto-sax"
    : /violon|violin/.test(folded) ? "violin"
    : /viola/.test(folded) ? "viola"
    : /basson|bassoon/.test(folded) ? "bassoon"
    : /clarinette|clarinet/.test(folded) ? "clarinet"
    : /hautbois|oboe/.test(folded) ? "oboe"
    : /flute/.test(folded) ? "flute"
    : /trompette|trumpet/.test(folded) ? "trumpet"
    : /trombone/.test(folded) ? "trombone"
    : /guitare|guitar/.test(folded) ? "guitar"
    : /orgue|organ/.test(folded) ? "organ"
    : /harpe|harp/.test(folded) ? "harp"
    : null
  );
  if (named) {
    const clef = /cello|contrabass|bassoon|trombone/.test(named) ? "bass" : named === "viola" ? "alto" : "treble";
    return { instrument: named, clef, group: named === "piano" ? "accompaniment" : undefined };
  }
  if (/sopran/.test(folded)) return { instrument: "soprano", part: "soprano", clef: "treble", group: "choir" };
  if (/mezzo|contralto|(^|[^a-z])alto([^a-z]|$)/.test(folded)) return { instrument: "alto", part: "alto", clef: "treble", group: "choir" };
  if (/tenor/.test(folded)) return { instrument: "tenor", part: "tenor", clef: "bass", group: "choir" };
  if (/(^|[^a-z])(basse|bass)([^a-z]|$)/.test(folded)) return { instrument: "bass", part: "bass-voice", clef: "bass", group: "choir" };
  if (/solo/.test(folded)) return { instrument: "solo", part: "solo", clef: "treble", group: "solo" };
  if (/melod|chant|voix|voice|choir|choeur/.test(folded)) return { instrument: "melody", part: "melody", clef: "treble", group: "choir" };
  if (program != null && PROGRAMS[program]) {
    const instrument = PROGRAMS[program];
    if (["melody", "solo", "soprano", "alto", "tenor", "bass"].includes(instrument)) {
      return {
        instrument,
        part: instrument === "bass" ? "bass-voice" : instrument,
        clef: instrument === "tenor" || instrument === "bass" ? "bass" : "treble",
        group: "choir",
      };
    }
    return { instrument, clef: /cello|contrabass|bassoon|trombone|tuba/.test(instrument) ? "bass" : "treble" };
  }
  return { instrument: "piano", clef: "treble" };
}

function asPartwise(root) {
  if (!root || root.name !== "score-timewise") return root;
  const measures = all(root, "measure");
  const ids = [];
  for (const measure of measures) {
    for (const part of all(measure, "part")) {
      if (part.attrs.id && !ids.includes(part.attrs.id)) ids.push(part.attrs.id);
    }
  }
  const parts = ids.map((id) => ({
    name: "part",
    attrs: { id },
    children: measures.map((measure) => ({
      name: "measure",
      attrs: measure.attrs,
      children: (all(measure, "part").find((part) => part.attrs.id === id) || { children: [] }).children,
    })),
  }));
  return {
    name: "score-partwise",
    attrs: root.attrs,
    children: [...elements(root).filter((child) => child.name !== "measure"), ...parts],
  };
}

function accidentalFromAlter(step, alter, key) {
  if (alter == null || alter === "") return null;
  const value = Number(alter);
  const mark = value === 1 ? "#" : value === -1 ? "b" : value === 2 ? "##" : value === -2 ? "bb" : "n";
  const signed = signatureMap(key)[step] || null;
  if (mark === "n") return signed ? "n" : null;
  if (mark === signed) return null;
  return mark;
}

function tieStarts(note) {
  if (all(note, "tie").some((tie) => tie.attrs.type === "start")) return true;
  const notations = first(note, "notations");
  return Boolean(notations && all(notations, "tied").some((tie) => tie.attrs.type === "start"));
}

function lyricParts(note) {
  const lines = [];
  for (const lyric of all(note, "lyric")) {
    const number = Number(lyric.attrs.number || lines.length + 1);
    const text = childText(lyric, "text") || textOf(lyric);
    if (!text) continue;
    lines[Math.max(0, number - 1)] = text;
  }
  return {
    lyric: lines[0] || "",
    verses: lines.slice(1).map((line) => line || ""),
  };
}

export function importMusicXml(source) {
  const root = asPartwise(parseXml(source));
  if (!root || (root.name !== "score-partwise" && root.name !== "score-timewise")) {
    throw new Error("xml");
  }
  const work = childText(first(root, "work"), "work-title");
  const identification = first(root, "identification");
  const creators = identification ? all(identification, "creator") : [];
  const creator = (type) => textOf(creators.find((item) => item.attrs.type === type));
  const credits = all(root, "credit");
  const credit = (type) => {
    const block = credits.find((item) => all(item, "credit-type").some((entry) => textOf(entry) === type) || item.attrs["page"] != null && false);
    const typed = credits.find((item) => all(item, "credit-type").some((entry) => textOf(entry) === type));
    return typed ? childText(typed, "credit-words") || textOf(typed) : (block ? "" : "");
  };
  const partList = first(root, "part-list");
  const declared = partList ? all(partList, "score-part") : [];
  const parts = all(root, "part");
  const described = parts.map((part, index) => {
    const info = declared.find((item) => item.attrs.id === part.attrs.id) || declared[index] || null;
    const name = info ? childText(info, "part-name") : "";
    const programText = info ? childText(first(info, "midi-instrument"), "midi-program") : "";
    const program = programText === "" ? null : Number(programText) - 1;
    return { part, name: name || `Portée ${index + 1}`, program };
  });
  let tempo = 96;
  let timeSignature = "4/4";
  let keySignature = "C";
  const staves = [];
  const columns = [];
  const repeats = [];
  described.forEach((entry, partIndex) => {
    const identity = voiceIdentity(entry.name, Number.isFinite(entry.program) ? entry.program : null);
    const clefs = {};
    let staffCount = 1;
    const measures = all(entry.part, "measure");
    measures.forEach((measure) => {
      for (const attributes of all(measure, "attributes")) {
        const count = Number(childText(attributes, "staves"));
        if (count > staffCount) staffCount = count;
        for (const clef of all(attributes, "clef")) {
          const number = Number(clef.attrs.number || 1);
          if (number > staffCount) staffCount = number;
          clefs[number] = clefOf(childText(clef, "sign"), childText(clef, "line"));
        }
      }
    });
    const ids = [];
    for (let staff = 1; staff <= staffCount; staff += 1) {
      const clef = clefs[staff] || (staff === 1 ? identity.clef : "bass");
      const id = uid("s");
      ids.push(id);
      staves.push({
        id,
        name: staffCount > 1 ? `${entry.name} ${staff}` : entry.name,
        short: staffShort(staffCount > 1 ? `${entry.name} ${staff}` : entry.name),
        clef,
        instrument: staff === 1 ? identity.instrument : (identity.instrument === "piano" ? "piano" : identity.instrument),
        part: staff === 1 ? identity.part : undefined,
        group: identity.group,
        rank: partIndex * 10 + staff,
      });
    }
    let divisions = 1;
    let sungPart = false;
    measures.forEach((measure, measureIndex) => {
      let cursor = 0;
      let dynamic = null;
      for (const child of elements(measure)) {
        if (child.name === "attributes") {
          const next = Number(childText(child, "divisions"));
          if (next > 0) divisions = next;
          const key = first(child, "key");
          if (key) keySignature = keyFromFifths(childText(key, "fifths"), childText(key, "mode"));
          const time = first(child, "time");
          if (time) timeSignature = `${childText(time, "beats") || 4}/${childText(time, "beat-type") || 4}`;
        }
        if (child.name === "direction") {
          const sound = first(child, "sound");
          if (sound?.attrs.tempo) tempo = clampTempo(sound.attrs.tempo);
          const perMinute = childText(first(first(child, "direction-type"), "metronome"), "per-minute");
          if (perMinute) tempo = clampTempo(perMinute);
          const mark = first(first(child, "direction-type"), "dynamics");
          const named = mark ? elements(mark)[0]?.name : "";
          if (named) dynamic = named;
        }
        if (child.name === "backup") cursor = Math.max(0, cursor - unitsOf(childText(child, "duration"), divisions));
        if (child.name === "forward") cursor += unitsOf(childText(child, "duration"), divisions);
        if (child.name === "barline") {
          const repeat = first(child, "repeat");
          const direction = repeat?.attrs.direction || "";
          const slot = repeats[measureIndex] || (repeats[measureIndex] = { start: false, end: false });
          if (direction === "forward" || child.attrs.location === "left" && repeat) slot.start = true;
          if (direction === "backward") slot.end = true;
        }
        if (child.name !== "note" || first(child, "grace")) continue;
        const staff = Math.max(1, Math.min(staffCount, Number(childText(child, "staff") || 1)));
        const staveId = ids[staff - 1];
        const duration = unitsOf(childText(child, "duration"), divisions);
        const type = TYPE[childText(child, "type")] || null;
        const dots = all(child, "dot").length;
        const shaped = type ? { duration: type, dots: Math.min(2, dots) } : fitDuration(duration || 96);
        const chord = Boolean(first(child, "chord"));
        const pitch = first(child, "pitch");
        const rest = Boolean(first(child, "rest")) || !pitch;
        const step = pitch ? childText(pitch, "step").toLowerCase() : "c";
        const octave = pitch ? Number(childText(pitch, "octave")) : 4;
        const accidental = pitch ? accidentalFromAlter(step, childText(pitch, "alter"), keySignature) : null;
        const column = columns[measureIndex] || (columns[measureIndex] = []);
        if (chord) {
          const previous = [...column].reverse().find((item) => item.staveId === staveId && !item.rest);
          if (previous && pitch && !previous.pitches.some((item) => item.step === step && item.octave === octave && (item.accidental || null) === (accidental || null))) {
            previous.pitches.push({ step, octave, accidental });
          }
          continue;
        }
        const parts = lyricParts(child);
        if (parts.lyric || parts.verses.some(Boolean)) sungPart = true;
        column.push({
          staveId,
          start: cursor,
          rest,
          pitches: rest ? [] : [{ step, octave, accidental }],
          ...shaped,
          lyric: parts.lyric,
          verses: parts.verses,
          tie: tieStarts(child),
          dynamic,
          hidden: rest && child.attrs["print-object"] === "no",
          voice: Number(childText(child, "voice") || 1) > 1 ? 2 : 1,
        });
        dynamic = null;
        cursor += duration || 96;
      }
    });
    const generic = /^(lutrin|part|partie|piste|score|music|untitled|sans titre|voix|voice|portee|portée)$/i.test(entry.name.trim());
    if (sungPart && generic) {
      for (const id of ids) {
        const stave = staves.find((item) => item.id === id);
        if (!stave || stave.instrument !== "piano") continue;
        stave.instrument = "melody";
        stave.part = "melody";
        stave.group = "choir";
      }
    }
  });
  const score = finishScore({
    title: work || credit("title") || "Partition importée",
    composer: creator("composer") || credit("composer"),
    arranger: creator("arranger") || credit("arranger"),
    tempo,
    timeSignature,
    keySignature,
    staves,
    columns,
  });
  repeats.forEach((repeat, index) => {
    if (!repeat || !score.measures[index]) return;
    if (repeat.start) score.measures[index].startRepeat = true;
    if (repeat.end) score.measures[index].endRepeat = true;
  });
  return alignChoirSyllables(repairImportedDurations(score));
}

function pitchKey(pitch) {
  return `${pitch.step}:${pitch.octave}:${pitch.accidental || ""}`;
}

function restChain(units) {
  const rests = [];
  let left = Math.round(units);
  while (left >= 3) {
    const fit = fitDuration(left);
    const got = unitsGuess(fit);
    if (got < 3 || got > left + 2) break;
    rests.push(makeEvent({ rest: true, pitches: [], duration: fit.duration, dots: fit.dots, hidden: true }));
    left -= got;
  }
  return rests;
}

export function repairImportedDurations(score) {
  if (!score?.measures?.length || !score.staves?.length) return score;
  let capacity = 384;
  try {
    capacity = measureUnits(score.timeSignature);
  } catch {
    capacity = 384;
  }
  for (const measure of score.measures) {
    for (const stave of score.staves) {
      const events = measure.events[stave.id] || (measure.events[stave.id] = []);
      for (const event of events) {
        if (event.rest || !event.pitches?.length) continue;
        const seen = new Set();
        event.pitches = event.pitches.filter((pitch) => {
          const key = pitchKey(pitch);
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
      }
      const voiceLength = (voice) => events
        .filter((event) => (event.voice === 2 ? 2 : 1) === voice)
        .reduce((sum, event) => sum + eventUnits(event, Boolean(event.tupletGroup)), 0);
      let total = voiceLength(1);
      if (total > capacity + 2) {
        let overflow = total - capacity;
        for (let index = events.length - 1; index >= 0 && overflow > 2; index -= 1) {
          const event = events[index];
          if (!event.rest || event.voice === 2) continue;
          const length = eventUnits(event, Boolean(event.tupletGroup));
          if (length <= overflow + 2) {
            events.splice(index, 1);
            overflow -= length;
          } else {
            const fit = fitDuration(length - overflow);
            event.duration = fit.duration;
            event.dots = fit.dots;
            overflow = 0;
          }
        }
      }
      total = voiceLength(1);
      if (total + 2 < capacity) events.push(...restChain(capacity - total));
    }
  }
  return score;
}

function unitsOf(value, divisions) {
  const duration = Number(value);
  if (!Number.isFinite(duration) || duration <= 0) return 0;
  return Math.max(3, Math.round((duration / Math.max(1, divisions)) * 96));
}

function clampTempo(value) {
  const tempo = Math.round(Number(value));
  if (!Number.isFinite(tempo)) return 96;
  return Math.max(36, Math.min(240, tempo));
}

function staffShort(name) {
  const folded = String(name || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  if (/lutrin\s*1\b|soliste|^solo$/.test(folded)) return "Sol";
  if (/sopran/.test(folded)) return "Sop";
  if (/lutrin\s*3\b|(^| )alto$/.test(folded) && !/violon/.test(folded)) return "Alt";
  if (/lutrin\s*4\b|tenor/.test(folded)) return "Ten";
  if (/lutrin\s*5\b|^bass$|^basse$/.test(folded)) return "Bas";
  if (/lutrin\s*2\b/.test(folded)) return "Sop";
  if (/melod|^lutrin$/.test(folded)) return "";
  return String(name || "").slice(0, 4);
}

function finishScore({ title, composer, arranger, tempo, timeSignature, keySignature, staves, columns }) {
  const score = createScore();
  score.title = title || "Partition importée";
  score.composer = composer || "";
  score.arranger = arranger || "";
  score.tempo = tempo || 96;
  score.timeSignature = timeSignature || "4/4";
  score.keySignature = keySignature || "C";
  score.instrument = "piano";
  score.staves = staves.length ? staves : score.staves;
  score.measures = [];
  const count = Math.max(1, columns.length);
  for (let index = 0; index < count; index += 1) score.measures.push(blankMeasure(score));
  let sung = false;
  columns.forEach((column, measureIndex) => {
    const measure = score.measures[measureIndex];
    const byStave = new Map();
    for (const item of column || []) {
      const list = byStave.get(item.staveId) || [];
      list.push(item);
      byStave.set(item.staveId, list);
    }
    for (const [staveId, list] of byStave) {
      list.sort((a, b) => a.start - b.start);
      let clock = 0;
      for (const item of list) {
        if (item.voice !== 2 && item.start > clock + 8) {
          const rest = fitDuration(item.start - clock);
          measure.events[staveId].push(makeEvent({ rest: true, pitches: [], duration: rest.duration, dots: rest.dots }));
        }
        if (item.lyric || (item.verses || []).some(Boolean)) sung = true;
        measure.events[staveId].push(makeEvent({
          rest: item.rest,
          pitches: item.pitches,
          duration: item.duration,
          dots: item.dots,
          lyric: item.lyric,
          verses: item.verses,
          tie: item.tie,
          dynamic: item.dynamic,
          ...(item.hidden ? { hidden: true } : {}),
          ...(item.voice === 2 ? { voice: 2 } : {}),
        }));
        if (item.voice !== 2) clock = Math.max(clock, item.start + unitsGuess(item));
      }
    }
  });
  score.showLyrics = sung;
  return nameVoices(score);
}

function unitsGuess(item) {
  const base = { w: 384, h: 192, q: 96, 8: 48, 16: 24, 32: 12, 64: 6, 128: 3 }[item.duration] || 96;
  return item.dots === 2 ? base + base / 2 + base / 4 : item.dots === 1 ? base + base / 2 : base;
}

function readVar(bytes, cursor) {
  let value = 0;
  let byte = 0;
  do {
    byte = bytes[cursor.i] || 0;
    cursor.i += 1;
    value = (value << 7) | (byte & 0x7f);
  } while (byte & 0x80 && cursor.i <= bytes.length);
  return value;
}

function textAt(bytes, start, length) {
  return new TextDecoder().decode(bytes.subarray(start, start + length)).replace(/\0/g, "").trim();
}

export function importMidi(bytes) {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (data.length < 14 || textAt(data, 0, 4) !== "MThd") throw new Error("midi");
  const tracks = (data[10] << 8) | data[11];
  let ppq = (data[12] << 8) | data[13];
  if (ppq & 0x8000 || ppq <= 0) ppq = 480;
  let cursor = { i: 14 };
  let tempo = 96;
  let beats = 4;
  let beatType = 4;
  let keySignature = "C";
  let title = "";
  let composer = "";
  const channels = new Map();
  for (let track = 0; track < tracks && cursor.i + 8 <= data.length; track += 1) {
    if (textAt(data, cursor.i, 4) !== "MTrk") break;
    const length = (data[cursor.i + 4] << 24) | (data[cursor.i + 5] << 16) | (data[cursor.i + 6] << 8) | data[cursor.i + 7];
    cursor.i += 8;
    const end = Math.min(data.length, cursor.i + length);
    let tick = 0;
    let status = 0;
    let name = "";
    let lyric = "";
    const open = new Map();
    const notes = [];
    const programs = new Map();
    while (cursor.i < end) {
      tick += readVar(data, cursor);
      let byte = data[cursor.i] || 0;
      if (byte === 0xff) {
        cursor.i += 1;
        const type = data[cursor.i] || 0;
        cursor.i += 1;
        const size = readVar(data, cursor);
        const payload = data.subarray(cursor.i, cursor.i + size);
        cursor.i += size;
        if (type === 0x51 && size >= 3) tempo = clampTempo(60000000 / ((payload[0] << 16) | (payload[1] << 8) | payload[2]));
        if (type === 0x58 && size >= 2) {
          beats = payload[0] || 4;
          beatType = 2 ** (payload[1] || 2);
        }
        if (type === 0x59 && size >= 2) keySignature = keyFromFifths(payload[0] > 127 ? payload[0] - 256 : payload[0], payload[1] ? "minor" : "major");
        if (type === 0x03) name = textAt(payload, 0, payload.length) || name;
        if (type === 0x01 && !composer && track === 0) composer = textAt(payload, 0, payload.length);
        if ((type === 0x01 || type === 0x03) && track === 0 && !title && type === 0x03) title = textAt(payload, 0, payload.length);
        if (type === 0x05) lyric = textAt(payload, 0, payload.length);
        if (type === 0x2f) break;
        continue;
      }
      if (byte === 0xf0 || byte === 0xf7) {
        cursor.i += 1;
        const size = readVar(data, cursor);
        cursor.i += size;
        continue;
      }
      if (byte & 0x80) {
        status = byte;
        cursor.i += 1;
      }
      const kind = status & 0xf0;
      const channel = status & 0x0f;
      if (kind === 0xc0) {
        programs.set(channel, data[cursor.i] || 0);
        cursor.i += 1;
        continue;
      }
      if (kind === 0xd0) {
        cursor.i += 1;
        continue;
      }
      const data1 = data[cursor.i] || 0;
      cursor.i += 1;
      let data2 = 0;
      if (kind !== 0xc0 && kind !== 0xd0) {
        data2 = data[cursor.i] || 0;
        cursor.i += 1;
      }
      if (kind === 0x90 && data2 > 0) {
        const key = `${channel}:${data1}`;
        open.set(key, { tick, lyric });
        lyric = "";
      } else if (kind === 0x80 || (kind === 0x90 && data2 === 0)) {
        const key = `${channel}:${data1}`;
        const started = open.get(key);
        open.delete(key);
        if (started) notes.push({ channel, midi: data1, start: started.tick, end: Math.max(started.tick + 1, tick), lyric: started.lyric });
      }
    }
    cursor.i = end;
    for (const [channel, list] of groupNotes(notes)) {
      const current = channels.get(channel) || { notes: [], name: "", program: programs.get(channel) };
      current.notes.push(...list);
      current.name = current.name || name;
      if (programs.has(channel)) current.program = programs.get(channel);
      channels.set(channel, current);
    }
    if (track === 0 && name && !title) title = name;
  }
  const timeSignature = `${beats}/${beatType}`;
  const capacity = measureCapacity(timeSignature);
  const staves = [];
  const columns = [];
  let index = 0;
  for (const [channel, track] of [...channels.entries()].sort((a, b) => a[0] - b[0])) {
    const percussion = channel === 9;
    const identity = percussion
      ? { instrument: "percussion", clef: "percussion" }
      : voiceIdentity(track.name, track.program);
    const staveId = uid("s");
    staves.push({
      id: staveId,
      name: track.name || (percussion ? "Percussion" : `Portée ${index + 1}`),
      short: (track.name || "P").slice(0, 4),
      clef: identity.clef,
      instrument: identity.instrument,
      part: identity.part,
      group: identity.group,
      rank: index,
    });
    index += 1;
    const chords = chordNotes(track.notes.map((note) => ({
      ...note,
      start: quantize(note.start / ppq * 96),
      end: quantize(note.end / ppq * 96),
    })));
    for (const chord of chords) {
      let at = chord.start;
      while (at < chord.end - 1) {
        const measure = Math.floor(at / capacity);
        const cut = Math.min(chord.end, (measure + 1) * capacity);
        const shaped = fitDuration(cut - at);
        const column = columns[measure] || (columns[measure] = []);
        column.push({
          staveId,
          start: at - measure * capacity,
          rest: false,
          pitches: chord.midis.map((midi) => pitchFromMidi(midi, keySignature)),
          duration: shaped.duration,
          dots: shaped.dots,
          lyric: at === chord.start ? chord.lyric : "",
          tie: cut < chord.end - 1,
          dynamic: null,
          voice: chord.voice,
        });
        at = cut;
      }
    }
  }
  return finishScore({
    title: title || "Partition MIDI",
    composer,
    arranger: "",
    tempo,
    timeSignature,
    keySignature,
    staves,
    columns,
  });
}

function groupNotes(notes) {
  const map = new Map();
  for (const note of notes) {
    const list = map.get(note.channel) || [];
    list.push(note);
    map.set(note.channel, list);
  }
  return map;
}

function quantize(units) {
  return Math.max(0, Math.round(units / 12) * 12);
}

function chordNotes(notes) {
  const sorted = [...notes].sort((a, b) => a.start - b.start || a.end - b.end);
  const chords = [];
  for (const note of sorted) {
    if (note.end <= note.start) continue;
    const same = [...chords].reverse().find((chord) => Math.abs(chord.start - note.start) <= 6 && Math.abs(chord.end - note.end) <= 6 && chord.voice === 1);
    if (same) {
      if (!same.midis.includes(note.midi)) same.midis.push(note.midi);
      if (note.lyric) same.lyric = note.lyric;
      continue;
    }
    const overlaps = chords.some((chord) => chord.voice === 1 && note.start < chord.end - 6 && note.end > chord.start + 6);
    chords.push({
      start: note.start,
      end: note.end,
      midis: [note.midi],
      lyric: note.lyric || "",
      voice: overlaps ? 2 : 1,
    });
  }
  return chords;
}

function measureCapacity(timeSignature) {
  const [beats, beatType] = String(timeSignature || "4/4").split("/").map(Number);
  return Math.round((beats || 4) * (96 * 4 / (beatType || 4)));
}

async function inflate(bytes) {
  const found = [];
  if (typeof DecompressionStream !== "function") return found;
  for (const format of ["deflate", "deflate-raw", "gzip"]) {
    try {
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream(format));
      found.push(new Uint8Array(await new Response(stream).arrayBuffer()));
    } catch {
      /* le flux suivant peut être dans un autre format */
    }
  }
  return found;
}

function objectBody(raw, id) {
  const found = new RegExp(`(?:^|\\n)${id} 0 obj\\b`).exec(raw);
  if (!found) return "";
  const start = found.index + found[0].length;
  const end = raw.indexOf("endobj", start);
  return raw.slice(start, end < 0 ? Math.min(raw.length, start + 48) : end);
}

function lengthOf(dict, raw) {
  const indirect = /\/Length\s+(\d+)\s+0\s+R/g;
  let nested = null;
  let found = indirect.exec(dict);
  while (found) {
    nested = found;
    found = indirect.exec(dict);
  }
  if (nested) {
    const value = /^\s*(\d+)/.exec(objectBody(raw, nested[1]));
    if (value) return Number(value[1]);
  }
  const direct = [...dict.matchAll(/\/Length\s+(\d+)(?!\s+\d)/g)];
  return direct.length ? Number(direct[direct.length - 1][1]) : 0;
}

function streamPayloads(bytes) {
  const raw = latin1(bytes);
  const payloads = [];
  const marker = /stream\r?\n/g;
  let match = marker.exec(raw);
  while (match) {
    const dict = raw.slice(Math.max(0, match.index - 500), match.index);
    const start = match.index + match[0].length;
    if (!/\/(?:Subtype\s*\/Image|DCTDecode|JPXDecode|CCITTFaxDecode)/.test(dict)) {
      const length = lengthOf(dict, raw);
      if (length > 0 && start + length <= bytes.length) payloads.push(bytes.subarray(start, start + length));
      else {
        const end = raw.indexOf("endstream", start);
        if (end > start && end - start <= 2_000_000) payloads.push(bytes.subarray(start, end));
      }
    }
    match = marker.exec(raw);
  }
  return payloads;
}

function zipEntries(bytes) {
  const entries = [];
  for (let offset = 0; offset + 30 < bytes.length; offset += 1) {
    if (bytes[offset] !== 0x50 || bytes[offset + 1] !== 0x4b || bytes[offset + 2] !== 0x03 || bytes[offset + 3] !== 0x04) continue;
    const method = bytes[offset + 8] | (bytes[offset + 9] << 8);
    const size = bytes[offset + 18] | (bytes[offset + 19] << 8) | (bytes[offset + 20] << 16) | (bytes[offset + 21] << 24);
    const nameLength = bytes[offset + 26] | (bytes[offset + 27] << 8);
    const extraLength = bytes[offset + 28] | (bytes[offset + 29] << 8);
    const start = offset + 30 + nameLength + extraLength;
    if (!size || start + size > bytes.length || size > 8_000_000) continue;
    const name = new TextDecoder().decode(bytes.subarray(offset + 30, offset + 30 + nameLength));
    entries.push({ name, method, data: bytes.subarray(start, start + size) });
    offset = start + size - 1;
  }
  return entries;
}

async function xmlInContainer(bytes) {
  const direct = xmlFrom(bytes);
  if (direct) return direct;
  for (const entry of zipEntries(bytes)) {
    const candidates = entry.method === 0 ? [entry.data] : await inflate(entry.data);
    for (const stored of candidates) {
      const xml = stored && xmlFrom(stored);
      if (xml) return xml;
    }
  }
  return null;
}

function xmlFrom(bytes) {
  const raw = latin1(bytes);
  const pattern = /<score-partwise[\s\S]*?<\/score-partwise>|<score-timewise[\s\S]*?<\/score-timewise>/g;
  let match = null;
  let found = pattern.exec(raw);
  while (found) {
    match = found;
    found = pattern.exec(raw);
  }
  if (!match) return null;
  return new TextDecoder("utf-8").decode(bytes.subarray(match.index, match.index + match[0].length));
}

function jsonFrom(bytes) {
  const raw = latin1(bytes);
  const marker = raw.lastIndexOf("%LUTRINJSON");
  if (marker < 0) return null;
  const start = raw.indexOf("{", marker);
  const end = raw.indexOf("%LUTRIN", marker + 11);
  const stop = end > start ? end : raw.length;
  if (start < 0 || start > stop) return null;
  try {
    const score = JSON.parse(new TextDecoder("utf-8").decode(bytes.subarray(start, stop)).trim());
    return isScore(score) ? score : null;
  } catch {
    return null;
  }
}

async function recoverImportedPdf(score, bytes) {
  if (!score) return score;
  const embedded = jsonFrom(bytes);
  if (embedded) return embedded;
  repairImportedDurations(score);
  try {
    const pages = await decodePdfPages(pdfPageImages(bytes));
    if (pages.length) recoverPrintedScore(score, pages);
  } catch {
    // La lecture du PDF peut échouer ; l'alignement des voix reste possible.
  }
  return alignChoirSyllables(score);
}

function latin1(bytes) {
  const chars = new Array(bytes.length);
  for (let index = 0; index < bytes.length; index += 1) chars[index] = String.fromCharCode(bytes[index]);
  return chars.join("");
}

async function scoreFromXml(xml) {
  if (!xml) return null;
  try {
    return importMusicXml(xml);
  } catch {
    return null;
  }
}

function jpegImage(payload, dict) {
  if (!payload || payload.length < 4 || payload[0] !== 0xff || payload[1] !== 0xd8) return null;
  let end = payload.length;
  for (let index = payload.length - 2; index >= 2; index -= 1) {
    if (payload[index] === 0xff && payload[index + 1] === 0xd9) {
      end = index + 2;
      break;
    }
  }
  const width = Number((/\/Width\s+(\d+)/.exec(dict) || [])[1]) || 0;
  const height = Number((/\/Height\s+(\d+)/.exec(dict) || [])[1]) || 0;
  return { mime: "image/jpeg", bytes: payload.subarray(0, end), width, height };
}

function streamStart(raw, from) {
  const at = raw.indexOf("stream", from);
  if (at < 0) return -1;
  let start = at + 6;
  if (raw[start] === "\r") start += 1;
  if (raw[start] === "\n") start += 1;
  return start;
}

function imageFromObject(bytes, raw, id) {
  const found = new RegExp(`(?:^|\\n)${id} 0 obj\\b`).exec(raw);
  if (!found) return null;
  const body = found.index + found[0].length;
  const streamAt = raw.indexOf("stream", body);
  if (streamAt < 0 || streamAt - body > 1600) return null;
  const dict = raw.slice(body, streamAt);
  if (!/\/Subtype\s*\/Image/.test(dict)) return null;
  const payloadStart = streamStart(raw, body);
  if (payloadStart < 0) return null;
  const length = lengthOf(dict, raw);
  let payload;
  if (length > 0 && payloadStart + length <= bytes.length) payload = bytes.subarray(payloadStart, payloadStart + length);
  else {
    const end = raw.indexOf("endstream", payloadStart);
    if (end < 0) return null;
    payload = bytes.subarray(payloadStart, end);
  }
  return jpegImage(payload, dict);
}

function nestedDict(raw, from) {
  const open = raw.indexOf("<<", from);
  if (open < 0) return "";
  let depth = 0;
  for (let index = open; index < raw.length - 1; index += 1) {
    if (raw[index] === "<" && raw[index + 1] === "<") {
      depth += 1;
      index += 1;
    } else if (raw[index] === ">" && raw[index + 1] === ">") {
      depth -= 1;
      index += 1;
      if (depth === 0) return raw.slice(open + 2, index - 1);
    }
  }
  return "";
}

function resourceBody(raw, pageBody) {
  const indirect = /\/Resources\s+(\d+)\s+0\s+R/.exec(pageBody);
  if (indirect) return objectBody(raw, indirect[1]);
  const at = pageBody.search(/\/Resources\s*<</);
  return at < 0 ? "" : nestedDict(pageBody, at);
}

function pageImageIds(raw) {
  const ids = [];
  const pages = /\/Type\s*\/Page(?!s)\b/g;
  let match = pages.exec(raw);
  while (match) {
    const obj = raw.lastIndexOf(" obj", match.index);
    const end = raw.indexOf("endobj", match.index);
    const pageBody = raw.slice(obj < 0 ? match.index : obj, end < 0 ? match.index + 400 : end);
    const resources = resourceBody(raw, pageBody);
    const xobject = /\/XObject\s*<<([^>]*)>>/.exec(resources);
    if (xobject) {
      const refs = xobject[1].matchAll(/\/[^\s/]+\s+(\d+)\s+0\s+R/g);
      for (const ref of refs) ids.push(ref[1]);
    }
    match = pages.exec(raw);
  }
  return ids;
}

function imagesInFileOrder(bytes, raw) {
  const images = [];
  const marker = /stream\r?\n/g;
  let match = marker.exec(raw);
  while (match) {
    const objAt = raw.lastIndexOf(" obj", match.index);
    const dict = raw.slice(objAt < 0 ? Math.max(0, match.index - 800) : objAt, match.index);
    if (/\/Subtype\s*\/Image/.test(dict)) {
      const start = match.index + match[0].length;
      const length = lengthOf(dict, raw);
      let payload;
      if (length > 0 && start + length <= bytes.length) payload = bytes.subarray(start, start + length);
      else {
        const end = raw.indexOf("endstream", start);
        payload = end > start ? bytes.subarray(start, end) : null;
      }
      const image = jpegImage(payload, dict);
      if (image) images.push(image);
    }
    match = marker.exec(raw);
  }
  return images;
}

/** Pages JPEG d'un PDF, dans l'ordre des pages quand le fichier les range ainsi. */
export function pdfPageImages(bytes) {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (!data.length) return [];
  const raw = latin1(data);
  const ordered = [];
  for (const id of pageImageIds(raw)) {
    const image = imageFromObject(data, raw, id);
    if (image) ordered.push(image);
  }
  return ordered.length ? ordered : imagesInFileOrder(data, raw);
}

export async function importPdf(bytes) {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const embedded = jsonFrom(data);
  if (embedded) return embedded;
  const plain = await scoreFromXml(xmlFrom(data)) || await scoreFromXml(await xmlInContainer(data));
  if (plain) return recoverImportedPdf(plain, data);
  for (const payload of streamPayloads(data)) {
    const stored = await scoreFromXml(xmlFrom(payload)) || await scoreFromXml(await xmlInContainer(payload));
    if (stored) return recoverImportedPdf(stored, data);
    for (const inflated of await inflate(payload)) {
      const found = await scoreFromXml(xmlFrom(inflated)) || await scoreFromXml(await xmlInContainer(inflated));
      if (found) return recoverImportedPdf(found, data);
    }
  }
  return null;
}

export async function importDocument(name, bytes) {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const lower = String(name || "").toLowerCase();
  const head = latin1(data.subarray(0, 16));
  if (lower.endsWith(".json") || head.trim().startsWith("{")) {
    const score = JSON.parse(new TextDecoder().decode(data));
    if (!isScore(score)) throw new Error("json");
    return score;
  }
  if (lower.endsWith(".mid") || lower.endsWith(".midi") || head.startsWith("MThd")) return importMidi(data);
  if (lower.endsWith(".mxl") || (data[0] === 0x50 && data[1] === 0x4b)) {
    const xml = await xmlInContainer(data);
    if (xml) return importMusicXml(xml);
  }
  if (lower.endsWith(".pdf") || head.startsWith("%PDF")) {
    const score = await importPdf(data);
    if (!score) {
      const error = new Error("pdf");
      error.code = "pdf";
      throw error;
    }
    return score;
  }
  const text = decodeText(data);
  if (text.includes("<score-partwise") || text.includes("<score-timewise")) return importMusicXml(text);
  throw new Error("type");
}

function decodeText(data) {
  if (data.length >= 2 && data[0] === 0xff && data[1] === 0xfe) return new TextDecoder("utf-16le").decode(data);
  if (data.length >= 2 && data[0] === 0xfe && data[1] === 0xff) return new TextDecoder("utf-16be").decode(data);
  return new TextDecoder("utf-8").decode(data);
}
