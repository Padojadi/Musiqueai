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
  Flow,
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
} from "vexflow";
import { completeTupletGroups } from "./score.js";
import { vexKey } from "./theory.js";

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

export const NOTE_SHAPES = [
  { id: "n", label: "Classique" },
  { id: "d", label: "Losange" },
  { id: "x", label: "Croix" },
  { id: "tu", label: "Triangle" },
  { id: "sq", label: "Carré" },
  { id: "ci", label: "Cercle" },
];

export const NOTE_FONTS = [
  { id: "Bravura", label: "Bravura" },
  { id: "Gonville", label: "Gonville" },
  { id: "Petaluma", label: "Petaluma" },
  { id: "Leland", label: "Leland" },
];

export function noteLook(score) {
  const style = score?.noteStyle || {};
  const shape = NOTE_SHAPES.some((item) => item.id === style.shape) ? style.shape : "n";
  const font = NOTE_FONTS.some((item) => item.id === style.font) ? style.font : "Bravura";
  const size = Math.max(16, Math.min(32, Math.round(Number(style.size) || 22)));
  return { shape, font, size };
}

function applyEngraving(look) {
  const unit = look.size / 39;
  Flow.setMusicFont(look.font, "Bravura");
  Flow.NOTATION_FONT_SCALE = look.size;
  Flow.STAVE_LINE_DISTANCE = 10 * unit;
  Flow.STEM_HEIGHT = 35 * unit;
  Flow.STEM_WIDTH = Math.max(1, 1.5 * unit);
  Flow.STAVE_LINE_THICKNESS = Math.max(0.6, unit);
}

function restoreEngraving() {
  Flow.setMusicFont("Bravura", "Gonville", "Custom");
  Flow.NOTATION_FONT_SCALE = 39;
  Flow.STAVE_LINE_DISTANCE = 10;
  Flow.STEM_HEIGHT = 35;
  Flow.STEM_WIDTH = 1.5;
  Flow.STAVE_LINE_THICKNESS = 1;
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

function buildNote(event, clef, selectedIds, pitchFocus, look) {
  const note = new StaveNote({
    keys: event.rest ? ["r/4"] : event.pitches.map(vexKey),
    duration: event.rest ? `${event.duration}r` : event.duration,
    ...(event.rest || look.shape === "n" ? {} : { type: look.shape }),
    clef,
    auto_stem: !event.rest,
    glyph_font_scale: look.size,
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
        .setFont("Georgia", 13, "bold"),
      0,
    );
  }
  if (event.dynamic) {
    note.addModifier(
      new Annotation(event.dynamic)
        .setVerticalJustification(Annotation.VerticalJustify.BOTTOM)
        .setFont("Georgia", 15, "italic"),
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
    if (event && !event.rest && ["8", "16", "32", "64", "128"].includes(event.duration)) group.push(note);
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

/** Colonne d'une page portrait : 6, 7 ou 8 mesures selon la largeur, sans bandeau. */
export function sheetWidth(available) {
  const width = Math.max(320, Math.floor(Number(available) || 780));
  return Math.min(width, 1280);
}

export function measuresPerLine(width) {
  if (width < 1040) return 6;
  if (width < 1280) return 7;
  return 8;
}

export function renderScore(container, score, options = {}) {
  const selectedIds = options.selectedIds instanceof Set
    ? options.selectedIds
    : new Set(options.selectedId ? [options.selectedId] : []);
  const width = Math.max(320, Math.floor(options.width || container.clientWidth || 780));
  container.replaceChildren();
  const host = document.createElement("div");
  host.className = "sheet";
  container.appendChild(host);

  const perLine = measuresPerLine(width);
  const lines = Math.max(1, Math.ceil(score.measures.length / perLine));
  const look = lyricLook(score);
  const notesLook = noteLook(score);
  const depth = lyricDepthOf(score);
  const extraLines = Math.max(0, depth - 1);
  const sung = depth > 0;
  const unit = notesLook.size / 39;
  const staveGap = Math.round(112 * unit) + (sung ? 96 + extraLines * (look.size + 14) : 0);
  const longestLabel = score.staves.reduce((max, stave) => Math.max(max, (stave.short || stave.name || "").length), 0);
  const labelPad = longestLabel ? 28 + longestLabel * 12 : 0;
  const systemHeight = Math.round(70 * unit) + score.staves.length * staveGap;
  const heading = 72;
  const height = heading + 12 + lines * (systemHeight + (sung ? 48 : 28) + extraLines * (look.size + 14));
  applyEngraving(notesLook);
  let hits;
  try {
  const renderer = new Renderer(host, Renderer.Backends.SVG);
  renderer.resize(width, height);
  const context = renderer.getContext();
  hits = [];
  const notes = new Map();

  for (let line = 0; line < lines; line += 1) {
    const from = line * perLine;
    const count = Math.min(perLine, score.measures.length - from);
    const left = 8 + labelPad;
    const right = Math.max(left + 48, width - 8);
    const opening = openingWidth(score, from === 0, unit);
    const slot = Math.max(36, (right - left - opening) / count);
    const system = Array.from({ length: score.staves.length }, () => []);
    for (let offset = 0; offset < count; offset += 1) {
      const measureIndex = from + offset;
      const measure = score.measures[measureIndex];
      const nextOnSystem = offset + 1 < count ? score.measures[measureIndex + 1] : null;
      const x = left + (offset === 0 ? 0 : opening + offset * slot);
      const staveWidth = offset === count - 1 ? right - x : (offset === 0 ? opening + slot : slot);
      const passage = options.passage;
      const inPassage = passage && measureIndex >= passage.from && measureIndex <= passage.to;
      const columns = [];
      for (let staveIndex = 0; staveIndex < score.staves.length; staveIndex += 1) {
        const model = score.staves[staveIndex];
        const y = heading + line * (systemHeight + 28) + staveIndex * staveGap;
        if (inPassage) {
          const wash = document.createElementNS("http://www.w3.org/2000/svg", "rect");
          wash.setAttribute("data-passage", "1");
          wash.setAttribute("x", String(x));
          wash.setAttribute("y", String(y + 28));
          wash.setAttribute("width", String(Math.max(8, staveWidth)));
          wash.setAttribute("height", String(Math.max(28, Math.round(64 * unit))));
          wash.setAttribute("fill", "rgba(140, 47, 42, 0.16)");
          context.svg.insertBefore(wash, context.svg.firstChild);
        }
        const stave = new Stave(x, y, staveWidth, { spacing_between_lines_px: 10 * unit });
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
      if (offset === 0) connectSystem(context, columns);

      const voices = [];
      const groups = [];
      for (const column of columns) {
        const events = measure.events[column.model.id] || [];
        const layers = layersOf(events);
        for (const layer of layers) {
          const tickables = layer.events.length
            ? layer.events.map((event) => buildNote(event, column.model.clef, selectedIds, options.pitchFocus, notesLook))
            : [new StaveNote({ keys: ["r/4"], duration: "wr", clef: column.model.clef, glyph_font_scale: notesLook.size })];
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
      new Formatter().joinVoices(voices).format(voices, noteWidth);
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
          if (item.event?.voice === 2) {
            const head = el.querySelector(".vf-notehead");
            if (head) head.setAttribute("transform", "translate(0 12)");
          }
        }
        if (item.event) {
          el.setAttribute("data-note-id", item.event.id);
          if (item.event.correction) el.setAttribute("data-correction", "1");
          drawnById.set(item.event.id, el);
          markPitchHeads(el, item.event, options.pitchFocus);
        }
      });

      for (const group of groups) {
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
          const staveIndex = score.staves.findIndex((item) => item.id === group.column.model.id);
          const lyricY = score.showLyrics
            ? lyricLineY(system, staveIndex, systemHeight, staveGap) + ((Number(score.lyricLine) || 1) - 1) * (look.size + 10)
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
    }
    const slice = score.measures.slice(from, from + count);
    for (let staveIndex = 0; staveIndex < system.length; staveIndex += 1) {
      drawContinuousStaff(context, system[staveIndex]);
    }
    for (const rest of context.svg.querySelectorAll("[data-rest]")) context.svg.appendChild(rest);
    for (let staveIndex = 0; staveIndex < system.length; staveIndex += 1) {
      const model = score.staves[staveIndex];
      const events = slice.flatMap((item) => item.events[model.id] || []);
      const lines = Math.max(
        score.showLyrics || events.some(hasLyricText) ? 1 : 0,
        lyricLinesOf(events),
        score.showLyrics ? Number(score.lyricLine) || 1 : 0,
      );
      for (let lyricLine = 1; lyricLine <= lines; lyricLine += 1) {
        const y = lyricLineY(system, staveIndex, systemHeight, staveGap) + (lyricLine - 1) * (look.size + 10);
        drawLyricBaseline(context, system[staveIndex], y, lyricLine, lyricLine === (score.lyricLine || 1));
        drawLyricTexts(context, slice.map((item) => item.events[model.id] || []), notes, y, look, lyricLine);
      }
    }
    const systemTop = line === 0 ? 0 : heading + line * (systemHeight + 28);
    const systemBottom = line + 1 < lines ? heading + (line + 1) * (systemHeight + 28) : height;
    const marker = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    marker.setAttribute("data-system", String(line));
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
  drawHeading(context, score, width);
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
  return hits;
  } finally {
    restoreEngraving();
  }
}

function drawHeading(context, score, width) {
  const svg = context.svg;
  const title = svgText(score.title || "Sans titre", width / 2, 30, "middle", "22");
  title.setAttribute("data-heading", "title");
  svg.appendChild(title);
  const credits = [
    ["composer", score.composer, 20],
    ["arranger", score.arranger, 40],
  ];
  for (const [kind, value, y] of credits) {
    const text = svgText(value || "", width - 16, y, "end", "13");
    text.setAttribute("data-heading", kind);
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

function lyricLineY(system, staveIndex, systemHeight, staveGap) {
  const stave = system[staveIndex][0];
  const bottom = stave.getYForLine(stave.getNumLines() - 1);
  const nextTop = staveIndex + 1 < system.length
    ? system[staveIndex + 1][0].getYForLine(0)
    : stave.getY() + (systemHeight + 28 - staveIndex * staveGap) + (stave.getYForLine(0) - stave.getY());
  return (bottom + nextTop) / 2;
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

function drawLyricBaseline(context, staves, y, lyricLine = 1, active = false) {
  if (!staves.length) return;
  const first = staves[0];
  const last = staves[staves.length - 1];
  const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
  line.setAttribute("data-lyric-line", String(lyricLine));
  line.setAttribute("x1", String(first.getX()));
  line.setAttribute("x2", String(last.getX() + last.getWidth()));
  line.setAttribute("y1", String(y));
  line.setAttribute("y2", String(y));
  line.setAttribute("stroke", active ? "#8c2f2a" : "#c4b6a4");
  line.setAttribute("stroke-width", "1");
  context.svg.appendChild(line);
}

function openingWidth(score, firstMeasure, unit) {
  let accidentals = 0;
  if (!["C", "Am"].includes(score.keySignature)) {
    try {
      accidentals = Flow.keySignature(score.keySignature)?.length || 0;
    } catch {
      accidentals = 0;
    }
  }
  return (44 + (firstMeasure ? 26 : 0) + accidentals * 12) * unit;
}

function lyricAdvance(text, bold) {
  const factor = bold ? 0.56 : 0.5;
  return Math.max(0.65, String(text).length * factor);
}

/** Taille unique d'une ligne : la police choisie, réduite pour que chaque syllabe tienne entre ses voisines. */
export function lyricSizeFor(syllables, preferred, bold = false) {
  const wanted = Math.max(12, Math.min(40, Math.round(Number(preferred) || 22)));
  const placed = syllables
    .filter((item) => item && item.text && Number.isFinite(item.x))
    .map((item) => ({ text: String(item.text), x: item.x }))
    .sort((a, b) => a.x - b.x);
  if (placed.length < 2) return wanted;
  let size = wanted;
  for (let index = 0; index < placed.length - 1; index += 1) {
    const gap = placed[index + 1].x - placed[index].x;
    const share = (lyricAdvance(placed[index].text, bold) + lyricAdvance(placed[index + 1].text, bold)) / 2;
    const room = Math.max(0, gap - 4);
    size = Math.min(size, room / share);
  }
  return Math.max(12, Math.min(wanted, Math.floor(size)));
}

function measuredLyricWidth(node) {
  if (typeof node.getComputedTextLength === "function") {
    try {
      const length = node.getComputedTextLength();
      if (Number.isFinite(length) && length > 1) return length;
    } catch {
      /* jsdom n'expose pas la largeur réelle */
    }
  }
  return 0;
}

function tightenLyricLine(nodes, size, baseline, bounds = []) {
  const placed = [...nodes, ...bounds]
    .map((node) => ({ node, x: Number(node.getAttribute("x")), width: measuredLyricWidth(node) }))
    .filter((item) => item.width > 0)
    .sort((a, b) => a.x - b.x);
  if (placed.length < 2) return { size, measured: false };
  let scale = 1;
  for (let index = 0; index < placed.length - 1; index += 1) {
    const gap = placed[index + 1].x - placed[index].x;
    const need = (placed[index].width + placed[index + 1].width) / 2 + 3;
    if (need > gap && need > 0) scale = Math.min(scale, Math.max(0, gap - 3) / need);
  }
  if (scale > 0.98) return { size, measured: true };
  const fitted = Math.max(13, Math.min(size, Math.floor(size * scale)));
  if (fitted !== size) applyLyricSize(nodes, fitted, baseline);
  return { size: fitted, measured: true };
}

function applyLyricSize(nodes, size, baseline) {
  for (const node of nodes) {
    node.setAttribute("font-size", String(size));
    node.setAttribute("y", String(baseline - Math.max(6, size * 0.28)));
  }
}

function lyricValue(event, lyricLine) {
  const value = lyricLine === 1 ? event.lyric : event.verses?.[lyricLine - 2];
  return value ? String(value) : "";
}

function drawLyricTexts(context, groups, notes, y, look, lyricLine = 1) {
  const svg = context.svg;
  const rows = groups.map((events) => {
    const syllables = [];
    const drawn = [];
    for (const event of events) {
      const value = lyricValue(event, lyricLine);
      if (!value) continue;
      const note = notes.get(event.id);
      if (!note) continue;
      const x = note.getAbsoluteX();
      syllables.push({ text: value, x });
      const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
      text.setAttribute("data-lyric", String(lyricLine));
      text.setAttribute("data-lyric-row", String(lyricLine));
      text.setAttribute("data-note-id", event.id);
      text.setAttribute("x", String(x));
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
      drawn.push(text);
    }
    return { syllables, drawn };
  });
  rows.forEach((row, index) => {
    const bounds = [rows[index - 1]?.drawn.at(-1), rows[index + 1]?.drawn[0]].filter(Boolean);
    const tightened = tightenLyricLine(row.drawn, look.size, y, bounds);
    if (!tightened.measured) {
      const neighbors = [rows[index - 1]?.syllables.at(-1), ...row.syllables, rows[index + 1]?.syllables[0]];
      const estimate = lyricSizeFor(neighbors.filter(Boolean), look.size, look.bold);
      if (estimate !== look.size) applyLyricSize(row.drawn, estimate, y);
    }
    if (!look.highlight) return;
    for (const text of row.drawn) {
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
  });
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
