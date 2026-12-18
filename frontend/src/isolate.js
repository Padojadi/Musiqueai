import { addPart, makeEvent, uid } from "./score.js";
import { separate } from "./tools/audio.js";
import { eventUnits, measureUnits, midiOf } from "./theory.js";
import { SINGER_ORDER, SINGERS, singerIdFor, voiceCarrier } from "./voice.js";

const RESTS = [
  [384, "w", 0], [288, "h", 1], [192, "h", 0], [144, "q", 1], [96, "q", 0],
  [72, "8", 1], [48, "8", 0], [36, "16", 1], [24, "16", 0], [18, "32", 1],
  [12, "32", 0], [6, "64", 0], [3, "128", 0],
];

/** Une note par voix, choisie dans sa tessiture écrite. Le soliste reprend le soprano. */
const VOICE_LINES = [
  { part: "soprano", low: 60, high: 81, pick: "high", lyric: true },
  { part: "alto", low: 55, high: 74, pick: "high" },
  { part: "tenor", low: 48, high: 67, pick: "high" },
  { part: "bass-voice", low: 40, high: 60, pick: "low" },
];

/** Une note par instrument, à part le piano qui conserve tous ses sons. */
const INSTRUMENT_LINES = [
  { part: "violin", low: 67, high: 108, pick: "high" },
  { part: "contrabass", low: 28, high: 55, pick: "low" },
  { part: "viola", low: 55, high: 81, pick: "high" },
  { part: "cello", low: 36, high: 64, pick: "low" },
];

function foldName(stave) {
  return `${stave?.name || ""} ${stave?.short || ""}`.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

function isPianoStave(stave) {
  if (!stave || voiceCarrier(stave)) return false;
  if (stave.part === "piano" || stave.instrument === "piano") return true;
  return /right hand|left hand|main droite|main gauche/.test(foldName(stave));
}

/** Partition réduite au piano, sans voix déjà écrites. */
export function isPianoReduction(score) {
  const staves = score?.staves || [];
  return staves.length > 0 && staves.every(isPianoStave);
}

function sounding(score, stave) {
  return (score.measures || []).some((measure) => (
    (measure.events?.[stave.id] || []).some((event) => !event.rest && event.pitches?.length)
  ));
}

function sourceStaves(score) {
  const piano = (score.staves || []).filter(isPianoStave);
  if (piano.length) return piano;
  return (score.staves || []).filter((stave) => !voiceCarrier(stave));
}

function onsets(score, staves) {
  const key = score.keySignature || "C";
  return (score.measures || []).map((measure) => {
    const groups = new Map();
    for (const stave of staves) {
      let start = 0;
      for (const event of measure.events?.[stave.id] || []) {
        let units = 0;
        try {
          units = eventUnits(event);
        } catch {
          units = 96;
        }
        if (!event.rest && event.pitches?.length) {
          const list = groups.get(start) || [];
          for (const pitch of event.pitches) {
            list.push({
              pitch,
              midi: midiOf(pitch, key),
              event,
              units,
              used: false,
            });
          }
          groups.set(start, list);
        }
        start += units;
      }
    }
    return [...groups.entries()].sort((a, b) => a[0] - b[0]);
  });
}

function takePitch(items, low, high, pick) {
  const pool = items.filter((item) => !item.used && item.midi >= low && item.midi <= high);
  if (!pool.length) return null;
  pool.sort((a, b) => a.midi - b.midi);
  const chosen = pick === "low" ? pool[0] : pool[pool.length - 1];
  chosen.used = true;
  return chosen;
}

function restEvents(units) {
  const events = [];
  let left = Math.round(units);
  while (left >= 3) {
    const fit = RESTS.find(([size]) => size <= left);
    events.push(makeEvent({ rest: true, pitches: [], duration: fit[1], dots: fit[2] }));
    left -= fit[0];
  }
  return events;
}

function labelPiano(stave, clef, rank) {
  stave.name = "Piano";
  stave.short = "Pno";
  stave.clef = clef;
  stave.part = "piano";
  stave.instrument = "piano";
  stave.group = "accompaniment";
  stave.rank = rank;
}

function noteFrom(chosen, capacity, start) {
  return {
    units: Math.min(chosen.units, capacity - start),
    event: makeEvent({
      rest: false,
      pitches: [{ ...chosen.pitch }],
      duration: chosen.event.duration,
      dots: chosen.event.dots || 0,
      tie: Boolean(chosen.event.tie),
      lyric: chosen.lyric ? (chosen.event.lyric || "") : "",
      dynamic: chosen.event.dynamic || null,
    }),
  };
}

/** Écrit une ligne par portée encore vide, sans donner deux fois la même note du même accord. */
function raisePiano(score) {
  const pianos = score.staves.filter(isPianoStave);
  const treble = pianos.find((stave) => stave.clef !== "bass") || pianos[0];
  const bass = pianos.find((stave) => stave !== treble);
  if (treble) treble.rank = 110;
  if (bass) bass.rank = 111;
}

function fillLines(score, lines, { solo = false } = {}) {
  raisePiano(score);
  const targets = [];
  for (const line of lines) {
    if (!score.staves.some((stave) => stave.part === line.part)) addPart(score, line.part);
    const stave = score.staves.find((stave) => stave.part === line.part);
    if (!stave || sounding(score, stave)) continue;
    targets.push({ line, stave });
  }
  let soloStave = null;
  if (solo) {
    if (!score.staves.some((stave) => stave.part === "solo")) addPart(score, "solo");
    const found = score.staves.find((stave) => stave.part === "solo");
    if (found && !sounding(score, found)) soloStave = found;
  }
  if (!targets.length && !soloStave) return [];
  const texture = onsets(score, sourceStaves(score));
  const capacity = measureUnits(score.timeSignature || "4/4");
  const ids = targets.map(({ stave }) => stave.id);
  if (soloStave) ids.push(soloStave.id);
  score.measures.forEach((measure, index) => {
    const columns = new Map(ids.map((id) => [id, []]));
    const cursors = Object.fromEntries(ids.map((id) => [id, 0]));
    for (const [start, items] of texture[index] || []) {
      if (start >= capacity) continue;
      const chosen = new Map();
      for (const { line, stave } of targets) {
        const pick = takePitch(items, line.low, line.high, line.pick);
        if (pick) chosen.set(stave.id, { ...pick, lyric: Boolean(line.lyric) });
      }
      const soprano = targets.find(({ line }) => line.part === "soprano");
      const melody = soprano ? chosen.get(soprano.stave.id) : null;
      if (soloStave && melody) chosen.set(soloStave.id, { ...melody, lyric: true });
      for (const [id, pick] of chosen) {
        if (start < cursors[id]) continue;
        const list = columns.get(id);
        if (start > cursors[id]) list.push(...restEvents(start - cursors[id]));
        const noted = noteFrom(pick, capacity, start);
        list.push(noted.event);
        cursors[id] = start + noted.units;
      }
    }
    for (const id of ids) {
      if (cursors[id] < capacity) columns.get(id).push(...restEvents(capacity - cursors[id]));
      measure.events[id] = columns.get(id);
    }
  });
  return targets.map(({ stave }) => stave.name).concat(soloStave ? [soloStave.name] : []);
}

/** Le piano garde deux portées et toutes ses notes. Chaque autre instrument reçoit sa portée. */
export function assignInstrumentStaves(score) {
  if (!score?.staves?.length) return { piano: 0, names: [] };
  const pianos = score.staves.filter(isPianoStave);
  if (pianos.length === 1) {
    const lower = {
      id: uid("s"),
      name: "Piano",
      short: "Pno",
      clef: "bass",
      instrument: "piano",
      part: "piano",
      group: "accompaniment",
      rank: 111,
    };
    score.staves.push(lower);
    const key = score.keySignature || "C";
    for (const measure of score.measures) {
      const source = measure.events[pianos[0].id] || [];
      const high = [];
      const low = [];
      for (const event of source) {
        const rest = () => makeEvent({ rest: true, pitches: [], duration: event.duration, dots: event.dots || 0 });
        if (event.rest || !event.pitches?.length) {
          high.push(event);
          low.push(rest());
          continue;
        }
        const ups = event.pitches.filter((pitch) => midiOf(pitch, key) >= 60);
        const downs = event.pitches.filter((pitch) => midiOf(pitch, key) < 60);
        if (ups.length) {
          event.pitches = ups.map((pitch) => ({ ...pitch }));
          high.push(event);
        } else high.push(rest());
        low.push(downs.length
          ? makeEvent({
            rest: false,
            pitches: downs.map((pitch) => ({ ...pitch })),
            duration: event.duration,
            dots: event.dots || 0,
            lyric: event.lyric,
            dynamic: event.dynamic,
          })
          : rest());
      }
      measure.events[pianos[0].id] = high;
      measure.events[lower.id] = low;
    }
    pianos.push(lower);
  }
  const treble = pianos.find((stave) => stave.clef !== "bass") || pianos[0];
  const bass = pianos.find((stave) => stave !== treble && stave.clef === "bass") || pianos.find((stave) => stave !== treble);
  if (treble) labelPiano(treble, treble.clef === "bass" ? "treble" : treble.clef, 110);
  if (bass) labelPiano(bass, "bass", 111);
  const written = pianos.length ? fillLines(score, INSTRUMENT_LINES) : [];
  const names = [];
  const seen = new Set();
  for (const stave of score.staves) {
    if (voiceCarrier(stave)) continue;
    const name = stave.part === "piano" ? "Piano" : (stave.name || "Instrument");
    if (seen.has(name)) continue;
    seen.add(name);
    names.push(name);
  }
  return { piano: treble && bass ? 2 : pianos.length, names, written };
}

/** Soliste, soprano, alto, ténor et basse, chacun avec les notes de sa tessiture. */
export function assignVoiceStaves(score) {
  if (!score?.staves?.length || !sourceStaves(score).length) return [];
  return fillLines(score, VOICE_LINES, { solo: true });
}

/** Une clé par instrument. Les deux portées du piano partagent la même. */
export function instrumentKey(stave = {}) {
  const name = String(stave.name || stave.short || "Instrument").trim() || "Instrument";
  return `${stave.part || ""}:${name}`;
}

/** Volume propre à l'instrument, de 0 à 1. Absent, il reste au niveau plein. */
export function instrumentGain(score, stave = {}) {
  const value = Number(score?.instrumentMix?.[instrumentKey(stave)]);
  if (!Number.isFinite(value)) return 1;
  return Math.min(1, Math.max(0, value));
}

/** Instruments d'une partition. Un piano à deux portées reste un seul instrument. Les voix n'y entrent pas. */
export function instrumentGroups(score) {
  const groups = [];
  for (const stave of score?.staves || []) {
    if (voiceCarrier(stave)) continue;
    const name = String(stave.name || stave.short || "Instrument").trim() || "Instrument";
    const key = instrumentKey(stave);
    let group = groups.find((item) => item.key === key);
    if (!group) {
      group = { key, name, ids: [] };
      groups.push(group);
    }
    group.ids.push(stave.id);
  }
  return groups;
}

/** Voix écrites sur la partition, dans l'ordre du chœur. */
export function voiceIds(score) {
  const found = new Set();
  for (const stave of score?.staves || []) {
    for (const voice of [1, 2]) {
      const id = singerIdFor(stave, voice);
      if (SINGERS[id]) found.add(id);
    }
  }
  return SINGER_ORDER.filter((id) => found.has(id));
}

function audible(track) {
  const channel = track?.channels?.[0];
  if (!channel?.length) return false;
  let energy = 0;
  let count = 0;
  const step = Math.max(1, Math.floor(channel.length / 4000));
  for (let index = 0; index < channel.length; index += step) {
    const sample = channel[index] || 0;
    energy += sample * sample;
    count += 1;
  }
  return Math.sqrt(energy / Math.max(1, count)) > 0.01;
}

function kept(pairs) {
  return pairs
    .filter(([, track]) => track && audible(track))
    .map(([name, track]) => ({ ...track, name }));
}

/** Pistes d'un audio : accompagnement, grave, médium et aigu. */
export function instrumentTracks(audio) {
  return kept([
    ["Accompagnement", separate(audio, "instrumental")[0]],
    ["Grave", separate(audio, "bass")[0]],
    ["Médium", separate(audio, "piano")[0]],
    ["Aigu", separate(audio, "drumkit").find((track) => track.name === "Aigu")],
  ]);
}

/** Pistes d'un audio : la voix du centre, puis l'aigu et le grave du chœur. */
export function voiceTracks(audio) {
  const choir = separate(audio, "choir");
  return kept([
    ["Voix", separate(audio, "isolate")[0]],
    ["Voix aiguë", choir.find((track) => track.name === "Aigu")],
    ["Voix grave", choir.find((track) => track.name === "Grave")],
  ]);
}
