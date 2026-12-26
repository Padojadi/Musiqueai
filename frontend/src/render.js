import {
  Accidental,
  Annotation,
  Articulation,
  Barline,
  Beam,
  Curve,
  Dot,
  Formatter,
  ModifierPosition,
  Ornament,
  Renderer,
  Stave,
  StaveConnector,
  StaveHairpin,
  StaveModifierPosition,
  StaveNote,
  StaveTie,
  Tuplet,
  Voice,
  Volta,
  Flow,
} from "vexflow";
import { cartoucheOf, completeTupletGroups, creditStyleOf, scoreLines, staveOnMeasure } from "./score.js";
import { eventUnits, vexKey } from "./theory.js";
import { voiceCarrier } from "./voice.js";

export const LYRIC_FONTS = [
  { id: "Literata", label: "Literata", family: '"Literata", Georgia, serif' },
  { id: "Georgia", label: "Georgia", family: "Georgia, serif" },
  { id: "Garamond", label: "Garamond", family: '"EB Garamond", Palatino, serif' },
  { id: "Palatino", label: "Palatino", family: '"Palatino Linotype", Palatino, serif' },
  { id: "Outfit", label: "Outfit", family: '"Outfit", "Segoe UI", sans-serif' },
  { id: "Caveat", label: "Manuscrite", family: '"Caveat", cursive' },
  { id: "Courier", label: "Machine", family: '"Courier New", Courier, monospace' },
];

export const LYRIC_HIGHLIGHTS = [
  { id: "", label: "Aucun", ink: "#221c16" },
  { id: "#ffe08a", label: "Jaune", ink: "#221c16" },
  { id: "#b6e3c2", label: "Vert", ink: "#221c16" },
  { id: "#f6c1cf", label: "Rose", ink: "#221c16" },
  { id: "#c9ddff", label: "Bleu", ink: "#221c16" },
];

export const LYRIC_COLORS = [
  { id: "#221c16", label: "Encre" },
  { id: "#8c2f2a", label: "Rouge" },
  { id: "#1f6b4a", label: "Vert" },
  { id: "#1d4e89", label: "Bleu" },
  { id: "#c47b12", label: "Or" },
];

export function cartoucheLook(score) {
  const item = cartoucheOf(score);
  const font = LYRIC_FONTS.find((entry) => entry.id === item.font) || LYRIC_FONTS[0];
  return { ...item, family: font.family };
}

export function creditLook(score, kind) {
  const item = creditStyleOf(score, kind);
  const font = LYRIC_FONTS.find((entry) => entry.id === item.font) || LYRIC_FONTS[1];
  return { ...item, family: font.family };
}

function cartoucheFamily(fontId) {
  const font = LYRIC_FONTS.find((entry) => entry.id === fontId) || LYRIC_FONTS[0];
  return font.family;
}

function cartoucheCharWidth(char, style) {
  const wide = style.bold ? 0.58 : 0.52;
  const factor = style.font === "Caveat" ? 0.46 : style.font === "Courier" ? 0.62 : wide;
  return Math.max(4, (char === " " ? 0.34 : factor) * style.size);
}

export function lyricLook(score) {
  const style = score?.lyricStyle || {};
  const font = LYRIC_FONTS.find((item) => item.id === style.font) || LYRIC_FONTS[0];
  const size = Math.max(16, Math.min(40, Math.round(Number(style.size) || 22)));
  const highlight = LYRIC_HIGHLIGHTS.some((item) => item.id === style.highlight) ? style.highlight : "";
  const color = LYRIC_COLORS.some((item) => item.id === style.color) ? style.color : LYRIC_COLORS[0].id;
  return {
    font: font.id,
    family: font.family,
    size,
    bold: Boolean(style.bold),
    italic: Boolean(style.italic),
    underline: Boolean(style.underline),
    highlight,
    color,
  };
}

function voltaType(measures, index) {
  const value = measures[index].volta;
  const previous = measures[index - 1]?.volta;
  const next = measures[index + 1]?.volta;
  if (previous !== value && next !== value) return Volta.type.BEGIN_END;
  if (previous !== value) return Volta.type.BEGIN;
  if (next !== value) return Volta.type.END;
  return Volta.type.MID;
}

const PDF_NOTE_SCALE = 66;
const PDF_REST_SCALE = 34;

function buildNote(event, clef, selectedIds, pitchFocus, compact = false, glyphScale = PDF_NOTE_SCALE) {
  const note = new StaveNote({
    keys: event.rest ? ["r/4"] : event.pitches.map(vexKey),
    duration: event.rest ? `${event.duration}r` : event.duration,
    clef,
    auto_stem: !event.rest,
    ...(event.rest ? { glyph_font_scale: compact ? PDF_REST_SCALE : 64 } : compact ? { glyph_font_scale: glyphScale } : {}),
  });
  if (!event.rest) {
    event.pitches.forEach((pitch, index) => {
      if (pitch.accidental) note.addModifier(new Accidental(pitch.accidental), index);
    });
  }
  for (let dot = 0; dot < (event.dots || 0); dot += 1) {
    Dot.buildAndAttach([note], { all: true });
  }
  for (const code of event.articulations || []) {
    note.addModifier(new Articulation(code), 0);
  }
  if (event.ornament) note.addModifier(new Ornament(event.ornament), 0);
  if (event.chord) {
    note.addModifier(
      new Annotation(event.chord)
        .setVerticalJustification(Annotation.VerticalJustify.TOP)
        .setFont("Georgia", compact ? 16 : 13, "bold"),
      0,
    );
  }
  if (event.dynamic) {
    note.addModifier(
      new Annotation(event.dynamic)
        .setVerticalJustification(Annotation.VerticalJustify.BOTTOM)
        .setFont("Georgia", compact ? 18 : 15, "italic"),
      0,
    );
  }
  const focus = pitchFocus && pitchFocus.id === event.id && event.pitches.length > 1
    ? pitchFocus.index
    : null;
  if (Number.isInteger(focus)) {
    try {
      note.setKeyStyle(focus, { fillStyle: "#8c2f2a", strokeStyle: "#8c2f2a" });
    } catch {
      /* la tête n'est pas encore prête */
    }
  } else if (selectedIds.has(event.id)) {
    note.setStyle({ fillStyle: "#8c2f2a", strokeStyle: "#8c2f2a" });
  } else if (event.correction) {
    note.setStyle({ fillStyle: "#2458a6", strokeStyle: "#2458a6" });
  }
  note.setAttribute("id", event.id);
  return note;
}

const STEM_UP = 1;
const STEM_DOWN = -1;

function layersOf(events) {
  const lower = events.filter((event) => event.voice === 2);
  if (!lower.length) return [{ events, stem: null }];
  const upper = events.filter((event) => event.voice !== 2);
  const layers = [];
  if (upper.length) layers.push({ events: upper, stem: STEM_UP });
  layers.push({ events: lower, stem: STEM_DOWN });
  return layers;
}

function createBeams(tickables, events, stem) {
  let group = [];
  const beams = [];
  const flush = () => {
    if (group.length > 1) {
      try {
        if (stem) {
          for (const note of group) note.setStemDirection(stem);
        }
        beams.push(new Beam(group, !stem));
      } catch {
        /* certaines combinaisons ne se barrent pas */
      }
    }
    group = [];
  };
  tickables.forEach((note, index) => {
    const event = events[index];
    if (event && !event.rest && !event.neume && ["8", "16", "32", "64", "128"].includes(event.duration)) group.push(note);
    else flush();
  });
  flush();
  return beams;
}

function drawTuplets(context, tickables, events) {
  const complete = completeTupletGroups(events);
  const groups = new Map();
  events.forEach((event, index) => {
    if (!event.tupletGroup || !complete.has(event.tupletGroup)) return;
    const notes = groups.get(event.tupletGroup) || [];
    notes.push(tickables[index]);
    groups.set(event.tupletGroup, notes);
  });
  for (const notes of groups.values()) {
    if (notes.length !== 3) continue;
    try {
      new Tuplet(notes, { num_notes: 3, notes_occupied: 2 }).setContext(context).draw();
    } catch {
      /* triolet incomplet pour le graveur */
    }
  }
}

const HIDDEN_STAFF = [
  { visible: false },
  { visible: false },
  { visible: false },
  { visible: false },
  { visible: false },
];

const SYSTEM_GAP = 12;
const BASS_LYRIC_GAP = 44;
/** Écart entre deux portées d'instruments, pour que les notes aiguës et graves ne se touchent pas. */
const INSTRUMENT_STAVE_GAP = 160;

function beginBarType(measure, systemStart) {
  if (measure.startRepeat) return Barline.type.REPEAT_BEGIN;
  if (systemStart) return Barline.type.SINGLE;
  return Barline.type.NONE;
}

function endBarType(measure, nextOnSystem) {
  if (measure.endRepeat) return Barline.type.REPEAT_END;
  if (measure.endBar === "double") return Barline.type.DOUBLE;
  if (measure.endBar === "final") return Barline.type.END;
  if (nextOnSystem?.startRepeat) return Barline.type.NONE;
  return Barline.type.SINGLE;
}

function drawContinuousStaff(context, staves) {
  if (!staves.length) return;
  const first = staves[0];
  const last = staves[staves.length - 1];
  const x1 = first.getX();
  const x2 = last.getX() + last.getWidth();
  const svg = context.svg;
  for (let line = 0; line < first.getNumLines(); line += 1) {
    const y = first.getYForLine(line);
    const mark = document.createElementNS("http://www.w3.org/2000/svg", "line");
    mark.setAttribute("data-staff-line", "1");
    mark.setAttribute("x1", String(x1));
    mark.setAttribute("x2", String(x2));
    mark.setAttribute("y1", String(y));
    mark.setAttribute("y2", String(y));
    mark.setAttribute("stroke", "#221c16");
    mark.setAttribute("stroke-width", "1");
    svg.appendChild(mark);
  }
}

function sequence(score, staveId) {
  const events = [];
  for (const measure of score.measures) events.push(...(measure.events[staveId] || []));
  return events;
}

function drawCurves(context, score, notes) {
  for (const stave of score.staves) {
    const events = sequence(score, stave.id);
    for (let index = 0; index < events.length - 1; index += 1) {
      const event = events[index];
      const next = events[index + 1];
      const first = notes.get(event.id);
      const second = notes.get(next.id);
      if (!first || !second || next.rest) continue;
      if (event.tie && !event.rest) {
        try {
          new StaveTie({
            first_note: first,
            last_note: second,
            first_indices: event.pitches.map((_, pitch) => pitch),
            last_indices: event.pitches.map((_, pitch) => pitch),
          }).setContext(context).draw();
        } catch {
          /* liaison impossible entre ces deux notes */
        }
      }
      if (event.slur && !event.rest && !next.rest) {
        try {
          new Curve(first, second, { invert: true, cps: [{ x: 0, y: 16 }, { x: 0, y: 16 }] })
            .setContext(context)
            .draw();
        } catch {
          /* coulure impossible */
        }
      }
      if ((event.hairpin === "cresc" || event.hairpin === "dim") && !event.rest) {
        try {
          new StaveHairpin(
            { first_note: first, last_note: second },
            event.hairpin === "dim" ? StaveHairpin.type.DECRESC : StaveHairpin.type.CRESC,
          ).setPosition(ModifierPosition.BELOW).setContext(context).draw();
        } catch {
          /* soufflet impossible */
        }
      }
    }
  }
}

export function renderScore(container, score, options = {}) {
  const previousStem = Flow.STEM_HEIGHT;
  Flow.STEM_HEIGHT = previousStem * 0.85;
  try {
    if (!options.compact) return paintScore(container, score, options);
    let hits = [];
    for (const glyphScale of [66, 56, 48, 40, 34]) {
      hits = paintScore(container, score, { ...options, glyphScale });
      if (!container.querySelector("[data-overflow]")) return hits;
    }
    return hits;
  } finally {
    Flow.STEM_HEIGHT = previousStem;
  }
}

function paintScore(container, score, options = {}) {
  const selectedIds = options.selectedIds instanceof Set
    ? options.selectedIds
    : new Set(options.selectedId ? [options.selectedId] : []);
  const width = Math.max(320, Math.floor(options.width || container.clientWidth || 960));
  container.replaceChildren();
  const host = document.createElement("div");
  host.className = "sheet";
  container.appendChild(host);

  const perLine = width < 560 ? 1 : width < 900 ? 2 : 4;
  const lineSpans = scoreLines(score, perLine);
  const lines = lineSpans.length;
  const look = lyricLook(score);
  if (options.compact) look.size = Math.max(12, Math.round(look.size * 1.05));
  const depth = lyricDepthOf(score);
  const extraLines = Math.max(0, depth - 1);
  const sung = depth > 0;
  const voiceGap = (sung ? 140 : 82) + extraLines * (look.size + 14) * 2;
  const instrumentGap = Math.max(INSTRUMENT_STAVE_GAP, voiceGap);
  const linePad = (sung ? 32 : 18) + extraLines * (look.size + 14);
  const longestLabel = score.staves.reduce((max, stave) => Math.max(max, (stave.short || stave.name || "").length), 0);
  const labelPad = longestLabel ? 28 + longestLabel * 12 : 0;
  const titleLook = creditLook(score, "title");
  const composerLook = creditLook(score, "composer");
  const arrangerLook = creditLook(score, "arranger");
  const titleSize = options.compact ? Math.max(titleLook.size, Math.round(titleLook.size * 25 / 22)) : titleLook.size;
  const composerDraw = options.compact ? Math.max(composerLook.size, Math.round(composerLook.size * 18 / 13)) : composerLook.size;
  const arrangerDraw = options.compact ? Math.max(arrangerLook.size, Math.round(arrangerLook.size * 18 / 13)) : arrangerLook.size;
  const heading = Math.max(
    72,
    titleSize + 16,
    28 + composerDraw + arrangerDraw + 16 + 2 * (6 + composerDraw) + 2 * (6 + arrangerDraw),
  );
  const layouts = [];
  let lineTop = heading;
  for (let line = 0; line < lines; line += 1) {
    const from = lineSpans[line].from;
    const count = lineSpans[line].count;
    const visible = score.staves.filter((stave) => {
      for (let offset = 0; offset < count; offset += 1) {
        if (staveOnMeasure(stave, from + offset)) return true;
      }
      return false;
    });
    const staves = visible.length ? visible : score.staves;
    const layout = staveLayout(staves, voiceGap, instrumentGap);
    layouts.push({ from, count, staves, ...layout, top: lineTop });
    lineTop += layout.systemHeight + SYSTEM_GAP;
  }
  const footer = cartoucheBlock(score, width, options);
  const height = heading + 12 + layouts.reduce((sum, layout) => sum + layout.systemHeight + linePad, 0) + footer.height;
  const renderer = new Renderer(host, Renderer.Backends.SVG);
  renderer.resize(width, height);
  const context = renderer.getContext();
  const hits = [];
  const frames = [];
  const notes = new Map();

  for (let line = 0; line < lines; line += 1) {
    const layout = layouts[line];
    const { from, count, staves: lineStaves, offsets, tail, systemHeight, top: lineTop } = layout;
    const left = 8 + labelPad;
    const right = Math.max(left + 48, width - 8);
    const widths = lineMeasureWidths(score, from, count, lineStaves.map((stave) => stave.id), right - left);
    const system = Array.from({ length: lineStaves.length }, () => []);
    let x = left;
    for (let offset = 0; offset < count; offset += 1) {
      const measureIndex = from + offset;
      const measure = score.measures[measureIndex];
      const nextOnSystem = offset + 1 < count ? score.measures[measureIndex + 1] : null;
      const staveWidth = offset === count - 1 ? right - x : widths[offset];
      const passage = options.passage;
      const inPassage = passage && measureIndex >= passage.from && measureIndex <= passage.to;
      const columns = [];
      for (let staveIndex = 0; staveIndex < lineStaves.length; staveIndex += 1) {
        const model = lineStaves[staveIndex];
        const y = lineTop + offsets[staveIndex];
        if (inPassage) {
          const wash = document.createElementNS("http://www.w3.org/2000/svg", "rect");
          wash.setAttribute("data-passage", "1");
          wash.setAttribute("x", String(x));
          wash.setAttribute("y", String(y + 28));
          wash.setAttribute("width", String(Math.max(8, staveWidth)));
          wash.setAttribute("height", "64");
          wash.setAttribute("fill", "rgba(140, 47, 42, 0.16)");
          context.svg.insertBefore(wash, context.svg.firstChild);
        }
        const stave = new Stave(x, y, staveWidth);
        stave.setConfigForLines(HIDDEN_STAFF.map((line) => ({ ...line })));
        if (offset === 0) {
          const label = model.short || model.name;
          if (label) stave.setText(label, StaveModifierPosition.LEFT, { shift_x: 12, shift_y: 0 });
          stave.addClef(model.clef);
          if (!["C", "Am"].includes(score.keySignature)) stave.addKeySignature(score.keySignature);
        }
        if (measureIndex === 0) stave.addTimeSignature(score.timeSignature);
        if (measureIndex === 0 && staveIndex === 0) {
          stave.setTempo({ duration: "q", bpm: score.tempo }, -10);
        }
        stave.setBegBarType(beginBarType(measure, offset === 0));
        stave.setEndBarType(endBarType(measure, nextOnSystem));
        if (staveIndex === 0 && measure.volta) {
          stave.setVoltaType(voltaType(score.measures, measureIndex), String(measure.volta), -4);
        }
        stave.setContext(context).draw();
        columns.push({ stave, model });
        system[staveIndex].push(stave);
      }
      const top = lineTop;
      const frameX = offset === 0 ? 8 : x;
      frames.push({
        measureIndex,
        x: frameX,
        w: Math.max(8, x + staveWidth - frameX),
        y: top - 48,
        h: systemHeight + 72,
        originY: top,
      });
      if (offset === 0) connectSystem(context, columns);

      const voices = [];
      const groups = [];
      for (const column of columns) {
        const events = measure.events[column.model.id] || [];
        const layers = layersOf(events);
        for (const layer of layers) {
          const tickables = layer.events.length
            ? layer.events.map((event) => buildNote(event, column.model.clef, selectedIds, options.pitchFocus, options.compact, options.glyphScale || PDF_NOTE_SCALE))
            : [new StaveNote({ keys: ["r/4"], duration: "wr", clef: column.model.clef, glyph_font_scale: options.compact ? PDF_REST_SCALE : 64 })];
          layer.events.forEach((event, index) => {
            notes.set(event.id, tickables[index]);
          });
          if (layer.stem) {
            tickables.forEach((note, index) => {
              if (!layer.events[index]?.rest) note.setStemDirection(layer.stem);
            });
          }
          const voice = new Voice("4/4");
          voice.setMode(Voice.Mode.SOFT);
          voice.addTickables(tickables);
          voices.push(voice);
          groups.push({ events: layer.events, tickables, column, stem: layer.stem, beams: [] });
        }
      }
      for (const group of groups) group.beams = createBeams(group.tickables, group.events, group.stem);
      const noteWidth = Math.max(48, columns[0].stave.getNoteEndX() - columns[0].stave.getNoteStartX() - 6);
      if (options.compact) {
        const byStaff = new Map();
        groups.forEach((group, index) => {
          const id = group.column.model.id;
          if (!byStaff.has(id)) byStaff.set(id, []);
          byStaff.get(id).push(voices[index]);
        });
        for (const staffVoices of byStaff.values()) {
          new Formatter().joinVoices(staffVoices).format(staffVoices, noteWidth);
        }
      } else {
        new Formatter().joinVoices(voices).format(voices, noteWidth);
      }
      spreadVoicesEvenly(groups, noteWidth);
      const widthMark = document.createElementNS("http://www.w3.org/2000/svg", "rect");
      widthMark.setAttribute("data-measure-width", String(measureIndex));
      widthMark.setAttribute("data-width", String(Math.round(staveWidth * 10) / 10));
      widthMark.setAttribute("data-figures", String(measureFigures(measure, lineStaves.map((stave) => stave.id))));
      widthMark.setAttribute("width", "0");
      widthMark.setAttribute("height", "0");
      widthMark.setAttribute("fill", "none");
      context.svg.appendChild(widthMark);
      const drawnBefore = context.svg.querySelectorAll(".vf-stavenote").length;
      voices.forEach((voice, index) => voice.draw(context, groups[index].column.stave));
      const drawnNotes = [...context.svg.querySelectorAll(".vf-stavenote")].slice(drawnBefore);
      const drawnById = new Map();
      groups.flatMap((group) => group.tickables.map((tickable, index) => ({
        tickable,
        event: group.events[index] || null,
      }))).forEach((item, index) => {
        const el = drawnNotes[index];
        if (!el) return;
        if (typeof item.tickable.getStemDirection === "function") {
          el.setAttribute("data-stem", String(item.tickable.getStemDirection()));
        }
        if (!item.event || item.event.rest) {
          el.setAttribute("data-rest", "1");
          if (item.event?.hidden) {
            el.setAttribute("data-hidden-rest", "1");
            el.setAttribute("opacity", "0");
            el.style.pointerEvents = "none";
          }
          if (item.event?.voice === 2) {
            const head = el.querySelector(".vf-notehead");
            if (head) head.setAttribute("transform", "translate(0 12)");
          }
        }
        el.setAttribute("data-measure", String(measureIndex));
        if (item.event) {
          el.setAttribute("data-note-id", item.event.id);
          if (item.event.correction) el.setAttribute("data-correction", "1");
          if (item.event.neume) {
            el.querySelectorAll(".vf-notehead, .vf-stem, .vf-flag").forEach((part) => {
              part.setAttribute("opacity", "0");
            });
          }
          drawnById.set(item.event.id, el);
          markPitchHeads(el, item.event, options.pitchFocus);
        }
      });

      for (const group of groups) {
        group.events.forEach((event, index) => {
          if (!event.neume || event.rest) return;
          drawNeume(context, group.tickables[index], event, selectedIds.has(event.id));
        });
        for (const beam of group.beams) beam.setContext(context).draw();
        drawTuplets(context, group.tickables, group.events);
        group.events.forEach((event, index) => {
          const box = group.tickables[index].getBoundingBox();
          const el = drawnById.get(event.id);
          const visual = svgBox(el);
          const stem = svgBox(el?.querySelector(".vf-stem"));
          let x = box.x - 8;
          let y = box.y - 6;
          let right = x + Math.max(box.w, 12) + 16;
          let bottom = y + Math.max(box.h, 12) + 12;
          if (visual) {
            x = Math.min(x, visual.x - 4);
            y = Math.min(y, visual.y - 4);
            right = Math.max(right, visual.x + visual.width + 4);
            bottom = Math.max(bottom, visual.y + visual.height + 4);
          }
          if (stem) {
            x = Math.min(x, stem.x - 8);
            y = Math.min(y, stem.y - 4);
            right = Math.max(right, stem.x + Math.max(stem.width, 1) + 8);
            bottom = Math.max(bottom, stem.y + stem.height + 4);
          }
          if (event.hidden && event.rest) return;
          hits.push({
            kind: "note",
            id: event.id,
            staveId: group.column.model.id,
            measureIndex,
            clef: group.column.model.clef,
            x,
            y,
            w: Math.max(12, right - x),
            h: Math.max(12, bottom - y),
            lineForY: (pointerY) => group.column.stave.getLineForY(pointerY),
          });
        });
      }
      const seen = new Set();
      for (const group of groups) {
        if (seen.has(group.column)) continue;
        seen.add(group.column);
        const stave = group.column.stave;
        const staveEvents = measure.events[group.column.model.id] || [];
        const staveNotes = staveEvents.map((event) => notes.get(event.id)).filter(Boolean);
        const slots = groups
          .filter((item) => item.column === group.column)
          .flatMap((item) => item.events.map((event, index) => ({
            id: event.id,
            x: item.tickables[index].getAbsoluteX(),
          })))
          .sort((a, b) => a.x - b.x);
        const cursor = options.cursor;
        if (cursor && cursor.staveId === group.column.model.id && cursor.measureIndex === measureIndex) {
          const staveIndex = lineStaves.findIndex((item) => item.id === group.column.model.id);
          const lyricY = score.showLyrics
            ? lyricLineY(system, staveIndex, tail, group.column.model.clef) + ((Number(score.lyricLine) || 1) - 1) * (look.size + 10)
            : null;
          drawCaret(context, stave, staveEvents, staveNotes, cursor.eventIndex, lyricY, look.size);
        }
        hits.push({
          kind: "stave",
          staveId: group.column.model.id,
          measureIndex,
          clef: group.column.model.clef,
          x: stave.getNoteStartX(),
          y: stave.getYForLine(-2),
          w: Math.max(8, stave.getNoteEndX() - stave.getNoteStartX()),
          h: stave.getYForLine(8) - stave.getYForLine(-2),
          lineForY: (pointerY) => stave.getLineForY(pointerY),
          slots,
        });
      }
      x += staveWidth;
    }
    const slice = score.measures.slice(from, from + count);
    for (let staveIndex = 0; staveIndex < system.length; staveIndex += 1) {
      drawContinuousStaff(context, system[staveIndex]);
    }
    for (const rest of context.svg.querySelectorAll("[data-rest]")) context.svg.appendChild(rest);
    for (let staveIndex = 0; staveIndex < system.length; staveIndex += 1) {
      const model = lineStaves[staveIndex];
      const events = slice.flatMap((item) => item.events[model.id] || []);
      const lines = Math.max(
        score.showLyrics || events.some(hasLyricText) ? 1 : 0,
        lyricLinesOf(events),
        score.showLyrics ? Number(score.lyricLine) || 1 : 0,
      );
      for (let lyricLine = 1; lyricLine <= lines; lyricLine += 1) {
        const y = lyricLineY(system, staveIndex, tail, model.clef) + (lyricLine - 1) * (look.size + 10);
        for (const item of slice) drawLyricTexts(context, item.events[model.id] || [], notes, y, look, lyricLine);
      }
    }
    const systemTop = line === 0 ? 0 : lineTop;
    const systemBottom = line + 1 < lines ? layouts[line + 1].top : height;
    const marker = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    marker.setAttribute("data-system", String(line));
    marker.setAttribute("data-from", String(from));
    marker.setAttribute("data-count", String(count));
    marker.setAttribute("data-top", String(systemTop));
    marker.setAttribute("data-height", String(Math.max(1, systemBottom - systemTop)));
    marker.setAttribute("x", "0");
    marker.setAttribute("y", "0");
    marker.setAttribute("width", "0");
    marker.setAttribute("height", "0");
    marker.setAttribute("fill", "none");
    marker.setAttribute("stroke", "none");
    context.svg.appendChild(marker);
  }

  drawCurves(context, score, notes);
  drawHeading(context, score, width, options.compact);
  if (options.compact) {
    containInMeasures(context.svg);
    markMeasureOverflow(context.svg);
  }
  const svg = host.querySelector("svg");
  if (svg) {
    // Safari ignore une hauteur « auto » et n'affiche plus le chant. La taille en pixels reste visible partout.
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.setAttribute("preserveAspectRatio", "xMinYMin meet");
    svg.setAttribute("width", String(width));
    svg.setAttribute("height", String(height));
    svg.style.width = `${width}px`;
    svg.style.height = `${height}px`;
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", score.title || "Partition");
  }
  drawWritings(context, score, frames, hits, options.writingId);
  drawCartouche(context, score, width, height, options, hits);
  return hits;
}

function cartoucheChars(look, placeholder) {
  if (placeholder) {
    const style = {
      font: look.font,
      size: look.size,
      bold: look.bold,
      italic: true,
      underline: false,
      color: "#6d6458",
      highlight: "",
    };
    return [..."Écrire ici"].map((char) => ({ char, style }));
  }
  const chars = [];
  for (const run of look.runs || []) {
    for (const char of run.text) chars.push({ char, style: run });
  }
  return chars;
}

function wrapCartoucheChars(chars, maxWidth) {
  const lines = [];
  let line = [];
  let width = 0;
  const pushLine = () => {
    lines.push(line);
    line = [];
    width = 0;
  };
  for (const item of chars) {
    if (item.char === "\n") {
      pushLine();
      continue;
    }
    const charW = cartoucheCharWidth(item.char, item.style);
    if (line.length && width + charW > maxWidth && item.char !== " ") {
      while (line.length && line[line.length - 1].char === " ") line.pop();
      pushLine();
    }
    if (!line.length && item.char === " ") continue;
    line.push(item);
    width += charW;
  }
  if (line.length || !lines.length) lines.push(line);
  return lines.slice(0, 16);
}

function cartoucheStyleKey(style) {
  return [style.font, style.size, style.bold, style.italic, style.underline, style.color, style.highlight].join("|");
}

function cartoucheLineWidth(line) {
  return line.reduce((sum, item) => sum + cartoucheCharWidth(item.char, item.style), 0);
}

function cartoucheLineSize(line, fallback) {
  return line.reduce((max, item) => Math.max(max, item.style.size), fallback);
}

function cartoucheBlock(score, width, options = {}) {
  const look = cartoucheLook(score);
  const ovalW = Math.min(Math.max(260, width - 48), Math.max(320, width * 0.78));
  const innerW = ovalW * 0.7;
  const raw = look.text.trim();
  const placeholder = !raw && !options.compact;
  const lines = wrapCartoucheChars(cartoucheChars(look, placeholder), innerW);
  const lineHeights = lines.map((line) => cartoucheLineSize(line, look.size) + 6);
  const textH = Math.max(look.size + 6, lineHeights.reduce((sum, value) => sum + value, 0));
  const ovalH = Math.max(78, textH + 42);
  return { look, lines, lineHeights, ovalW, ovalH, innerW, height: ovalH + 28, placeholder };
}

function drawCartouche(context, score, width, height, options, hits) {
  const block = cartoucheBlock(score, width, options);
  const cx = width / 2;
  const top = height - block.height + 10;
  const cy = top + block.ovalH / 2;
  const group = document.createElementNS("http://www.w3.org/2000/svg", "g");
  group.setAttribute("data-cartouche", "1");
  const oval = document.createElementNS("http://www.w3.org/2000/svg", "ellipse");
  oval.setAttribute("cx", String(cx));
  oval.setAttribute("cy", String(cy));
  oval.setAttribute("rx", String(block.ovalW / 2));
  oval.setAttribute("ry", String(block.ovalH / 2));
  oval.setAttribute("fill", block.look.background);
  oval.setAttribute("stroke", block.look.border);
  oval.setAttribute("stroke-width", "2.4");
  group.appendChild(oval);
  const blockH = block.lineHeights.reduce((sum, value) => sum + value, 0);
  let y = cy - blockH / 2;
  block.lines.forEach((line, lineIndex) => {
      const size = cartoucheLineSize(line, block.look.size);
      const lineW = cartoucheLineWidth(line);
      let x = block.look.align === "left"
        ? cx - block.innerW / 2
        : block.look.align === "right"
          ? cx + block.innerW / 2 - lineW
          : cx - lineW / 2;
      const baseline = y + size * 0.78;
      let index = 0;
      while (index < line.length) {
        const style = line[index].style;
        const styleKey = cartoucheStyleKey(style);
        let piece = "";
        let pieceW = 0;
        while (index < line.length && cartoucheStyleKey(line[index].style) === styleKey) {
          piece += line[index].char;
          pieceW += cartoucheCharWidth(line[index].char, style);
          index += 1;
        }
        if (style.highlight) {
          const mark = document.createElementNS("http://www.w3.org/2000/svg", "rect");
          mark.setAttribute("x", String(x));
          mark.setAttribute("y", String(baseline - style.size * 0.78));
          mark.setAttribute("width", String(Math.max(2, pieceW)));
          mark.setAttribute("height", String(style.size + 4));
          mark.setAttribute("rx", "3");
          mark.setAttribute("fill", style.highlight);
          mark.setAttribute("data-cartouche-highlight", "1");
          group.appendChild(mark);
        }
        const text = svgText(piece, x, baseline, "start", String(style.size));
        text.setAttribute("data-cartouche-text", "1");
        text.setAttribute("font-family", cartoucheFamily(style.font));
        text.setAttribute("font-weight", style.bold ? "700" : "400");
        text.setAttribute("font-style", style.italic || block.placeholder ? "italic" : "normal");
        text.setAttribute("text-decoration", style.underline && !block.placeholder ? "underline" : "none");
        text.setAttribute("fill", style.color);
        group.appendChild(text);
        x += pieceW;
      }
      y += block.lineHeights[lineIndex];
    });
  context.svg.appendChild(group);
  hits.push({
    kind: "cartouche",
    x: cx - block.ovalW / 2,
    y: top,
    w: block.ovalW,
    h: block.ovalH,
  });
}

function drawWritings(context, score, frames, hits, writingId) {
  for (const writing of score.writings || []) {
    const frame = frames.find((item) => item.measureIndex === writing.measure) || frames[0];
    if (!frame) continue;
    const nx = Math.max(0, Math.min(1, Number(writing.nx) || 0));
    const ny = Number(writing.ny) || 0;
    const x = frame.x + frame.w * nx;
    const y = frame.originY + ny;
    const text = svgText(writing.text || "Texte", x, y, "start", "18");
    text.setAttribute("data-writing-id", writing.id);
    text.setAttribute("font-style", "italic");
    text.setAttribute("font-family", "\"Literata\", Georgia, serif");
    if (writing.id === writingId) text.setAttribute("fill", "#8c2f2a");
    context.svg.appendChild(text);
    const box = svgBox(text);
    const width = box?.width || Math.max(28, String(writing.text || "Texte").length * 9);
    const height = box?.height || 22;
    const left = box?.x ?? x;
    const top = box?.y ?? (y - 16);
    hits.push({
      kind: "writing",
      id: writing.id,
      measureIndex: frame.measureIndex,
      x: left - 4,
      y: top - 2,
      w: width + 8,
      h: height + 6,
    });
  }
  for (const frame of frames) {
    hits.push({
      kind: "frame",
      measureIndex: frame.measureIndex,
      x: frame.x,
      y: frame.y,
      w: frame.w,
      h: frame.h,
      originY: frame.originY,
    });
  }
}

function measureSystems(svg) {
  const bars = [...svg.querySelectorAll(".vf-stavebarline")].map((el) => {
    try {
      const box = el.getBBox();
      return { x: box.x + box.width / 2, y: box.y, bottom: box.y + box.height };
    } catch {
      return null;
    }
  }).filter((bar) => bar && bar.x > 8);
  const systems = [];
  for (const bar of bars.sort((a, b) => a.y - b.y || a.x - b.x)) {
    const system = systems.find((item) => Math.abs(item.y - bar.y) < 28);
    if (system) system.xs.push(bar.x);
    else systems.push({ y: bar.y, bottom: bar.bottom, xs: [bar.x] });
  }
  return systems.map((system) => ({
    y: system.y,
    bottom: system.bottom,
    xs: [...new Set(system.xs.map((x) => Math.round(x * 10) / 10))].sort((a, b) => a - b),
  })).filter((system) => system.xs.length >= 2);
}

function boxOf(el) {
  try {
    const box = el.getBBox();
    if (!box || !Number.isFinite(box.x) || !Number.isFinite(box.width)) return null;
    return { x: box.x, right: box.x + box.width, y: box.y, width: box.width };
  } catch {
    return null;
  }
}

function slotOf(systems, box) {
  const midY = box.y;
  const system = systems.reduce((best, item) => {
    const bestGap = Math.min(Math.abs(midY - best.y), Math.abs(midY - best.bottom));
    const gap = Math.min(Math.abs(midY - item.y), Math.abs(midY - item.bottom));
    return gap < bestGap ? item : best;
  }, systems[0]);
  if (!system) return null;
  const mid = (box.x + box.right) / 2;
  for (let index = 0; index < system.xs.length - 1; index += 1) {
    if (mid >= system.xs[index] - 1 && mid <= system.xs[index + 1] + 1) {
      return { left: system.xs[index], right: system.xs[index + 1] };
    }
  }
  return null;
}

function measureFigures(measure, staveIds) {
  let count = 1;
  for (const id of staveIds) {
    for (const layer of layersOf(measure?.events?.[id] || [])) {
      count = Math.max(count, layer.events.length || 1);
    }
  }
  return count;
}

function lineMeasureWidths(score, from, count, staveIds, span) {
  const weights = [];
  for (let offset = 0; offset < count; offset += 1) {
    const measureIndex = from + offset;
    const figures = measureFigures(score.measures[measureIndex], staveIds);
    const lead = offset === 0 ? (measureIndex === 0 ? 2.2 : 1.4) : 0;
    weights.push(figures + lead);
  }
  const total = weights.reduce((sum, weight) => sum + weight, 0) || 1;
  const minWidth = Math.min(96, span / Math.max(1, count));
  const widths = weights.map((weight) => Math.max(minWidth, (span * weight) / total));
  const used = widths.reduce((sum, width) => sum + width, 0);
  if (used > span && used > 0) {
    const scale = span / used;
    for (let index = 0; index < widths.length; index += 1) widths[index] *= scale;
  } else if (used < span) {
    const extra = span - used;
    const flexible = widths.reduce((sum, width, index) => sum + (width > minWidth + 0.01 ? weights[index] : 0), 0) || total;
    for (let index = 0; index < widths.length; index += 1) {
      if (widths[index] > minWidth + 0.01) widths[index] += extra * (weights[index] / flexible);
    }
  }
  const rounded = widths.map((width) => Math.round(width * 10) / 10);
  const drift = span - rounded.reduce((sum, width) => sum + width, 0);
  if (rounded.length) rounded[rounded.length - 1] = Math.round((rounded[rounded.length - 1] + drift) * 10) / 10;
  return rounded;
}

function spreadVoicesEvenly(groups, noteWidth) {
  const byOnset = new Map();
  for (const group of groups) {
    const complete = completeTupletGroups(group.events);
    let onset = 0;
    group.tickables.forEach((tickable, index) => {
      const context = tickable.getTickContext();
      if (context) {
        const key = onset.toFixed(3);
        if (!byOnset.has(key)) byOnset.set(key, []);
        const slot = byOnset.get(key);
        if (!slot.includes(context)) slot.push(context);
      }
      const event = group.events[index];
      if (event) onset += eventUnits(event, complete.has(event.tupletGroup));
      else {
        const ticks = tickable.getTicks?.();
        onset += ticks && typeof ticks.value === "function" ? ticks.value() : 0;
      }
    });
  }
  const onsets = [...byOnset.keys()].map(Number).sort((left, right) => left - right);
  if (!onsets.length) return;
  const inset = 10;
  const head = 22;
  const first = inset;
  const last = Math.max(first, noteWidth - inset - head);
  const step = onsets.length === 1 ? 0 : (last - first) / (onsets.length - 1);
  onsets.forEach((onset, index) => {
    const contexts = byOnset.get(onset.toFixed(3));
    let x = first + step * index;
    if (onsets.length === 1) {
      let glyph = 12;
      for (const context of contexts) {
        for (const tickable of context.getTickables()) {
          const width = typeof tickable.getGlyphWidth === "function" ? tickable.getGlyphWidth() : 0;
          if (width > glyph) glyph = width;
        }
      }
      x = Math.max(inset, (noteWidth - glyph) / 2);
    }
    for (const context of contexts) context.setX(x);
  });
}

function markMeasureOverflow(svg) {
  const systems = [...svg.querySelectorAll("[data-system]")].map((marker) => {
    const top = Number(marker.getAttribute("data-top")) || 0;
    const height = Number(marker.getAttribute("data-height")) || 0;
    const from = Number(marker.getAttribute("data-from")) || 0;
    const bars = [...svg.querySelectorAll(".vf-stavebarline")].map((el) => boxOf(el)).filter((box) => box && box.y >= top - 8 && box.y <= top + height);
    const xs = [...new Set(bars.map((box) => Math.round((box.x + box.right) * 5) / 10))].filter((x) => x > 8).sort((a, b) => a - b);
    return { from, xs };
  });
  let overflow = false;
  for (const note of svg.querySelectorAll("[data-measure]")) {
    const measure = Number(note.getAttribute("data-measure"));
    const head = note.querySelector(".vf-notehead") || note;
    const box = boxOf(head);
    if (!box) continue;
    const system = systems.find((item) => measure >= item.from && measure < item.from + item.xs.length - 1);
    if (!system || system.xs.length < 2) continue;
    const slot = measure - system.from;
    const left = system.xs[slot];
    const right = system.xs[slot + 1];
    if (box.x < left - 1 || box.right > right + 1) overflow = true;
  }
  if (overflow) svg.setAttribute("data-overflow", "1");
  else svg.removeAttribute("data-overflow");
}

function containInMeasures(svg) {
  const systems = measureSystems(svg);
  if (!systems.length) return;
  for (const text of svg.querySelectorAll("[data-lyric]")) {
    const noteId = String(text.getAttribute("data-note-id") || "").replace(/"/g, "");
    const note = svg.querySelector(`[data-note-id="${noteId}"] .vf-notehead`)
      || svg.querySelector(`[data-note-id="${noteId}"]`);
    const anchor = note ? boxOf(note) : boxOf(text);
    const slot = anchor ? slotOf(systems, anchor) : null;
    if (!slot) continue;
    const inset = 3;
    for (let step = 0; step < 8; step += 1) {
      const box = boxOf(text);
      if (!box) break;
      if (box.x >= slot.left + inset && box.right <= slot.right - inset) break;
      const width = box.width;
      let x = Number(text.getAttribute("x")) || (box.x + box.right) / 2;
      if (box.x < slot.left + inset) x += slot.left + inset - box.x;
      if (box.right > slot.right - inset) x -= box.right - (slot.right - inset);
      const half = width / 2;
      x = Math.max(slot.left + inset + half, Math.min(slot.right - inset - half, x));
      text.setAttribute("x", String(x));
      break;
    }
  }
  const lyrics = [...svg.querySelectorAll("[data-lyric]")];
  for (let step = 0; step < 4; step += 1) {
    let moved = false;
    for (let index = 0; index < lyrics.length - 1; index += 1) {
      const left = lyrics[index];
      const right = lyrics[index + 1];
      const box = boxOf(left);
      const next = boxOf(right);
      if (!box || !next) continue;
      if (Math.abs(box.y - next.y) > 8) continue;
      const gap = next.x - box.right;
      if (gap >= 2) continue;
      const push = (2 - gap) / 2;
      shiftLyric(left, -push, systems);
      shiftLyric(right, push, systems);
      moved = true;
    }
    if (!moved) break;
  }
}

function shiftLyric(text, delta, systems) {
  const noteId = String(text.getAttribute("data-note-id") || "").replace(/"/g, "");
  const root = text.ownerSVGElement || text.parentNode;
  const note = root.querySelector(`[data-note-id="${noteId}"] .vf-notehead`)
    || root.querySelector(`[data-note-id="${noteId}"]`);
  const anchor = note ? boxOf(note) : boxOf(text);
  const slot = anchor ? slotOf(systems, anchor) : null;
  const box = boxOf(text);
  if (!box) return;
  let x = (Number(text.getAttribute("x")) || (box.x + box.right) / 2) + delta;
  if (slot) {
    const inset = 3;
    const half = box.width / 2;
    x = Math.max(slot.left + inset + half, Math.min(slot.right - inset - half, x));
  }
  text.setAttribute("x", String(x));
}

function drawHeading(context, score, width, compact = false) {
  const svg = context.svg;
  const titleLook = creditLook(score, "title");
  const titleSize = compact ? Math.max(titleLook.size, Math.round(titleLook.size * 25 / 22)) : titleLook.size;
  const titleY = Math.max(30, titleSize + 8);
  const titleValue = score.title || "Sans titre";
  const title = svgText(titleValue, width / 2, titleY, "middle", String(titleSize));
  title.setAttribute("data-heading", "title");
  title.setAttribute("font-family", titleLook.family);
  title.setAttribute("font-weight", titleLook.bold ? "700" : "400");
  title.setAttribute("font-style", titleLook.italic ? "italic" : "normal");
  title.setAttribute("text-decoration", titleLook.underline ? "underline" : "none");
  title.setAttribute("fill", titleLook.color);
  if (titleLook.background) {
    const mark = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    const titleW = Math.max(24, titleValue.length * titleSize * 0.52);
    mark.setAttribute("x", String(width / 2 - titleW / 2 - 8));
    mark.setAttribute("y", String(titleY - titleSize));
    mark.setAttribute("width", String(titleW + 16));
    mark.setAttribute("height", String(titleSize + 10));
    mark.setAttribute("rx", "8");
    mark.setAttribute("fill", titleLook.background);
    mark.setAttribute("data-heading-background", "title");
    svg.appendChild(mark);
  }
  svg.appendChild(title);
  const composer = creditLook(score, "composer");
  const arranger = creditLook(score, "arranger");
  const composerSize = compact ? Math.max(composer.size, Math.round(composer.size * 18 / 13)) : composer.size;
  const arrangerSize = compact ? Math.max(arranger.size, Math.round(arranger.size * 18 / 13)) : arranger.size;
  const credits = [
    ["composer", score.composer, 8 + composerSize + 1.5 + 2 * (6 + composerSize), composer, composerSize],
    ["arranger", score.arranger, 14 + composerSize + arrangerSize + 1.5 + 2 * (6 + arrangerSize), arranger, arrangerSize],
  ];
  for (const [kind, value, y, look, size] of credits) {
    const text = svgText(value || "", width - 16, y, "end", String(size));
    text.setAttribute("data-heading", kind);
    text.setAttribute("font-family", look.family);
    text.setAttribute("font-weight", look.bold ? "700" : "400");
    text.setAttribute("font-style", look.italic ? "italic" : "normal");
    text.setAttribute("text-decoration", look.underline ? "underline" : "none");
    text.setAttribute("fill", look.color);
    if (look.background && value) {
      const mark = document.createElementNS("http://www.w3.org/2000/svg", "rect");
      const creditW = Math.max(16, String(value).length * size * 0.52);
      mark.setAttribute("x", String(width - 16 - creditW - 6));
      mark.setAttribute("y", String(y - size));
      mark.setAttribute("width", String(creditW + 12));
      mark.setAttribute("height", String(size + 8));
      mark.setAttribute("rx", "6");
      mark.setAttribute("fill", look.background);
      mark.setAttribute("data-heading-background", kind);
      svg.appendChild(mark);
    }
    svg.appendChild(text);
  }
}

function svgText(value, x, y, anchor, size) {
  const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
  text.setAttribute("x", String(x));
  text.setAttribute("y", String(y));
  text.setAttribute("text-anchor", anchor);
  text.setAttribute("font-family", "Georgia, serif");
  text.setAttribute("font-size", size);
  text.setAttribute("fill", "#221c16");
  text.textContent = value;
  return text;
}

function staveLayout(staves, voiceGap, instrumentGap) {
  const offsets = [];
  let cursor = 0;
  staves.forEach((stave, index) => {
    if (index > 0) {
      const voices = voiceCarrier(staves[index - 1]) && voiceCarrier(stave);
      cursor += voices ? voiceGap : instrumentGap;
    }
    offsets.push(cursor);
  });
  const last = staves[staves.length - 1];
  const tail = !last ? 0 : voiceCarrier(last) ? voiceGap : instrumentGap;
  return { offsets, tail, systemHeight: 48 + cursor + tail };
}

function drawNeume(context, tickable, event, selected) {
  let ys = [];
  try {
    ys = tickable.getYs();
  } catch {
    return;
  }
  if (!ys.length) return;
  const x = tickable.getAbsoluteX() + 6;
  const ink = selected ? "#8c2f2a" : "#221c16";
  const svg = context.svg;
  const host = document.createElementNS("http://www.w3.org/2000/svg", "g");
  host.setAttribute("data-neume", event.neume);
  host.setAttribute("data-note-id", event.id);
  if (event.free || event.neume === "psalm") host.setAttribute("data-free", "1");
  const square = (y, hollow) => {
    const mark = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    mark.setAttribute("x", String(x - 5));
    mark.setAttribute("y", String(y - 5));
    mark.setAttribute("width", "10");
    mark.setAttribute("height", "10");
    mark.setAttribute("fill", hollow ? "none" : ink);
    mark.setAttribute("stroke", ink);
    mark.setAttribute("stroke-width", hollow ? "1.6" : "0");
    host.append(mark);
  };
  const diamond = (y) => {
    const mark = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
    mark.setAttribute("points", `${x},${y - 6} ${x + 5},${y} ${x},${y + 6} ${x - 5},${y}`);
    mark.setAttribute("fill", ink);
    host.append(mark);
  };
  const line = (x1, y1, x2, y2, width = 1.4) => {
    const mark = document.createElementNS("http://www.w3.org/2000/svg", "line");
    mark.setAttribute("x1", String(x1));
    mark.setAttribute("y1", String(y1));
    mark.setAttribute("x2", String(x2));
    mark.setAttribute("y2", String(y2));
    mark.setAttribute("stroke", ink);
    mark.setAttribute("stroke-width", String(width));
    mark.setAttribute("stroke-linecap", "square");
    host.append(mark);
  };
  if (event.neume === "quilisma") {
    const y = ys[0];
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", `M ${x - 6} ${y + 3} l 4 -7 l 4 7 l 4 -7`);
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", ink);
    path.setAttribute("stroke-width", "1.8");
    host.append(path);
  } else if (event.neume === "porrectus" && ys.length >= 2) {
    line(x - 4, ys[0], x + 6, ys[1], 5);
    if (ys[2] != null) square(ys[2], false);
  } else {
    ys.forEach((y, index) => {
      if (event.neume === "climacus" && index > 0) diamond(y);
      else square(y, event.neume === "psalm");
    });
    if (["podatus", "clivis", "torculus", "scandicus", "climacus"].includes(event.neume)) {
      for (let index = 1; index < ys.length; index += 1) line(x + 4, ys[index - 1], x + 4, ys[index]);
    }
  }
  if (event.neume === "virga") line(x + 5, ys[0] - 4, x + 5, ys[0] - 24, 1.5);
  if (event.neume === "psalm") line(x + 6, ys[0] - 7, x + 28, ys[0] - 7, 1.6);
  svg.append(host);
}

function lyricLineY(system, staveIndex, tailGap, clef) {
  const stave = system[staveIndex][0];
  const bottom = stave.getYForLine(stave.getNumLines() - 1);
  const nextTop = staveIndex + 1 < system.length
    ? system[staveIndex + 1][0].getYForLine(0)
    : stave.getYForLine(0) + 48 + SYSTEM_GAP + tailGap;
  const midway = (bottom + nextTop) / 2;
  if (clef === "bass") return Math.min(midway, bottom + BASS_LYRIC_GAP);
  return midway;
}

function hasLyricText(event) {
  return Boolean(event.lyric) || (event.verses || []).some(Boolean);
}

function lyricLinesOf(events) {
  let count = 0;
  for (const event of events) {
    if (event.lyric) count = Math.max(count, 1);
    (event.verses || []).forEach((text, index) => {
      if (text) count = Math.max(count, index + 2);
    });
  }
  return count;
}

function lyricDepthOf(score) {
  let depth = Math.max(score.showLyrics ? 1 : 0, Number(score.lyricLine) || 0);
  for (const stave of score.staves) {
    for (const measure of score.measures) {
      depth = Math.max(depth, lyricLinesOf(measure.events[stave.id] || []));
    }
  }
  return depth;
}

function drawLyricTexts(context, events, notes, y, look, lyricLine = 1) {
  const svg = context.svg;
  for (const event of events) {
    const value = lyricLine === 1 ? event.lyric : event.verses?.[lyricLine - 2];
    if (!value) continue;
    const note = notes.get(event.id);
    if (!note) continue;
    const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
    text.setAttribute("data-lyric", String(lyricLine));
    text.setAttribute("data-lyric-row", String(lyricLine));
    text.setAttribute("data-note-id", event.id);
    text.setAttribute("x", String(note.getAbsoluteX()));
    text.setAttribute("y", String(y - Math.max(6, look.size * 0.28)));
    text.setAttribute("text-anchor", "middle");
    text.setAttribute("font-family", look.family);
    text.setAttribute("font-size", String(look.size));
    text.setAttribute("font-weight", look.bold ? "700" : "400");
    text.setAttribute("font-style", look.italic ? "italic" : "normal");
    text.setAttribute("fill", look.color);
    if (look.underline) text.setAttribute("text-decoration", "underline");
    text.textContent = value;
    svg.appendChild(text);
    if (!look.highlight) continue;
    let box = null;
    try { box = text.getBBox(); } catch { box = null; }
    if (!box || !Number.isFinite(box.width)) continue;
    const mark = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    mark.setAttribute("data-lyric-mark", "1");
    mark.setAttribute("x", String(box.x - 3));
    mark.setAttribute("y", String(box.y - 1));
    mark.setAttribute("width", String(box.width + 6));
    mark.setAttribute("height", String(box.height + 2));
    mark.setAttribute("rx", "4");
    mark.setAttribute("fill", look.highlight);
    svg.insertBefore(mark, text);
  }
}

function drawCaret(context, stave, events, tickables, eventIndex, lyricY = null, lyricSize = 22) {
  const left = stave.getNoteStartX() + 8;
  const right = Math.max(left, stave.getNoteEndX() - 8);
  let x = left;
  if (events.length) {
    if (eventIndex <= 0) x = tickables[0].getAbsoluteX() - 12;
    else if (eventIndex >= events.length) {
      const last = tickables[events.length - 1];
      const box = last.getBoundingBox();
      x = last.getAbsoluteX() + (box?.w || 12) + 8;
    } else {
      x = (tickables[eventIndex - 1].getAbsoluteX() + tickables[eventIndex].getAbsoluteX()) / 2;
    }
  }
  x = Math.min(right, Math.max(left, x));
  const onLyrics = Number.isFinite(lyricY);
  const top = onLyrics ? lyricY - lyricSize : stave.getYForLine(0);
  const bottom = onLyrics ? lyricY + 3 : stave.getYForLine(4);
  const svg = context.svg;
  const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
  line.setAttribute("data-caret", "1");
  if (onLyrics) line.setAttribute("data-caret-lyric", "1");
  line.setAttribute("x1", String(x));
  line.setAttribute("x2", String(x));
  line.setAttribute("y1", String(top));
  line.setAttribute("y2", String(bottom));
  line.setAttribute("stroke", "#8c2f2a");
  line.setAttribute("stroke-width", "2");
  svg.appendChild(line);
}

function connectSystem(context, columns) {
  if (columns.length < 2) return;
  const grouped = columns.some((column) => column.model.group);
  if (!grouped) {
    link(context, columns[0].stave, columns[columns.length - 1].stave, StaveConnector.type.BRACE);
    link(context, columns[0].stave, columns[columns.length - 1].stave, StaveConnector.type.SINGLE_LEFT);
    return;
  }
  link(context, columns[0].stave, columns[columns.length - 1].stave, StaveConnector.type.SINGLE_LEFT);
  let start = 0;
  while (start < columns.length) {
    const group = columns[start].model.group;
    let end = start;
    while (end + 1 < columns.length && columns[end + 1].model.group === group) end += 1;
    if (group && end > start) link(context, columns[start].stave, columns[end].stave, StaveConnector.type.BRACKET);
    let partStart = start;
    while (partStart <= end) {
      const part = columns[partStart].model.part;
      let partEnd = partStart;
      while (partEnd + 1 <= end && columns[partEnd + 1].model.part === part) partEnd += 1;
      if (part && partEnd > partStart && columns[partStart].model.group === "accompaniment") {
        link(context, columns[partStart].stave, columns[partEnd].stave, StaveConnector.type.BRACE);
      }
      partStart = partEnd + 1;
    }
    start = end + 1;
  }
}

function markPitchHeads(element, event, pitchFocus) {
  const heads = [...element.querySelectorAll(".vf-notehead")].map((head, order) => ({
    head,
    order,
    y: svgBox(head)?.y ?? 0,
  }));
  heads.sort((a, b) => b.y - a.y || a.order - b.order);
  const focus = pitchFocus && pitchFocus.id === event.id ? pitchFocus.index : null;
  heads.forEach((item, pitchIndex) => {
    item.head.setAttribute("data-pitch-index", String(pitchIndex));
    if (focus !== pitchIndex) return;
    item.head.setAttribute("data-pitch-selected", "1");
    item.head.setAttribute("fill", "#8c2f2a");
    item.head.setAttribute("stroke", "#8c2f2a");
  });
}

function svgBox(element) {
  if (!element || typeof element.getBBox !== "function") return null;
  try {
    const box = element.getBBox();
    if (!box || !Number.isFinite(box.width) || !Number.isFinite(box.height)) return null;
    if (box.width === 0 && box.height === 0) return null;
    return box;
  } catch {
    return null;
  }
}

function link(context, first, last, type) {
  new StaveConnector(first, last).setType(type).setContext(context).draw();
}

export function frameAt(hits, x, y) {
  const frames = hits.filter((hit) => hit.kind === "frame" && x >= hit.x && x <= hit.x + hit.w && y >= hit.y && y <= hit.y + hit.h);
  return frames.sort((a, b) => a.w - b.w)[0] || null;
}

export function hitAt(hits, x, y) {
  const note = hits.find((hit) => (
    hit.kind === "note"
    && x >= hit.x && x <= hit.x + hit.w
    && y >= hit.y && y <= hit.y + hit.h
  ));
  if (note) return note;
  return hits.find((hit) => (
    hit.kind === "stave"
    && x >= hit.x && x <= hit.x + hit.w
    && y >= hit.y && y <= hit.y + hit.h
  )) || null;
}
