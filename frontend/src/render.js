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
  StaveNote,
  StaveTie,
  Tuplet,
  Voice,
  Volta,
} from "vexflow";
import { completeTupletGroups } from "./score.js";
import { vexKey } from "./theory.js";

function voltaType(measures, index) {
  const value = measures[index].volta;
  const previous = measures[index - 1]?.volta;
  const next = measures[index + 1]?.volta;
  if (previous !== value && next !== value) return Volta.type.BEGIN_END;
  if (previous !== value) return Volta.type.BEGIN;
  if (next !== value) return Volta.type.END;
  return Volta.type.MID;
}

function buildNote(event, clef, selectedId) {
  const note = new StaveNote({
    keys: event.rest ? ["b/4"] : event.pitches.map(vexKey),
    duration: event.rest ? `${event.duration}r` : event.duration,
    clef,
    auto_stem: !event.rest,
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
  if (event.lyric) {
    note.addModifier(
      new Annotation(event.lyric)
        .setVerticalJustification(Annotation.VerticalJustify.BOTTOM)
        .setFont("Georgia", 12, "normal"),
      0,
    );
  }
  if (event.id === selectedId) {
    note.setStyle({ fillStyle: "#8c2f2a", strokeStyle: "#8c2f2a" });
  }
  note.setAttribute("id", event.id);
  return note;
}

function drawBeams(context, tickables, events) {
  let group = [];
  const beams = [];
  const flush = () => {
    if (group.length > 1) {
      try {
        beams.push(new Beam(group));
      } catch {
        /* certaines combinaisons ne se barrent pas */
      }
    }
    group = [];
  };
  tickables.forEach((note, index) => {
    const event = events[index];
    if (event && !event.rest && ["8", "16", "32"].includes(event.duration)) group.push(note);
    else flush();
  });
  flush();
  for (const beam of beams) beam.setContext(context).draw();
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
  const selectedId = options.selectedId || null;
  const width = Math.max(320, Math.floor(options.width || container.clientWidth || 960));
  container.replaceChildren();
  const host = document.createElement("div");
  host.className = "sheet";
  container.appendChild(host);

  const perLine = width < 560 ? 1 : width < 900 ? 2 : 4;
  const lines = Math.max(1, Math.ceil(score.measures.length / perLine));
  const staveGap = 108;
  const systemHeight = 70 + score.staves.length * staveGap;
  const height = 36 + lines * (systemHeight + 28);
  const renderer = new Renderer(host, Renderer.Backends.SVG);
  renderer.resize(width, height);
  const context = renderer.getContext();
  const hits = [];
  const notes = new Map();

  for (let line = 0; line < lines; line += 1) {
    const from = line * perLine;
    const count = Math.min(perLine, score.measures.length - from);
    const slot = (width - 20) / perLine;
    for (let offset = 0; offset < count; offset += 1) {
      const measureIndex = from + offset;
      const measure = score.measures[measureIndex];
      const x = 10 + offset * slot;
      const columns = [];
      for (let staveIndex = 0; staveIndex < score.staves.length; staveIndex += 1) {
        const model = score.staves[staveIndex];
        const y = 24 + line * (systemHeight + 28) + staveIndex * staveGap;
        const stave = new Stave(x, y, slot - 12);
        if (offset === 0) {
          stave.addClef(model.clef);
          if (!["C", "Am"].includes(score.keySignature)) stave.addKeySignature(score.keySignature);
        }
        if (measureIndex === 0) stave.addTimeSignature(score.timeSignature);
        if (measureIndex === 0 && staveIndex === 0) {
          stave.setTempo({ duration: "q", bpm: score.tempo }, -10);
        }
        stave.setBegBarType(measure.startRepeat ? Barline.type.REPEAT_BEGIN : Barline.type.SINGLE);
        let end = Barline.type.SINGLE;
        if (measure.endBar === "double") end = Barline.type.DOUBLE;
        if (measure.endBar === "final") end = Barline.type.END;
        if (measure.endRepeat) end = Barline.type.REPEAT_END;
        stave.setEndBarType(end);
        if (staveIndex === 0 && measure.volta) {
          stave.setVoltaType(voltaType(score.measures, measureIndex), String(measure.volta), -4);
        }
        stave.setContext(context).draw();
        columns.push({ stave, model });
      }
      if (columns.length > 1) {
        new StaveConnector(columns[0].stave, columns[columns.length - 1].stave)
          .setType(StaveConnector.type.BRACE)
          .setContext(context)
          .draw();
        new StaveConnector(columns[0].stave, columns[columns.length - 1].stave)
          .setType(StaveConnector.type.SINGLE_LEFT)
          .setContext(context)
          .draw();
      }

      const voices = [];
      const groups = [];
      for (const column of columns) {
        const events = measure.events[column.model.id] || [];
        const tickables = events.length
          ? events.map((event) => buildNote(event, column.model.clef, selectedId))
          : [new StaveNote({ keys: ["b/4"], duration: "wr", clef: column.model.clef })];
        events.forEach((event, index) => {
          notes.set(event.id, tickables[index]);
        });
        const voice = new Voice("4/4");
        voice.setMode(Voice.Mode.SOFT);
        voice.addTickables(tickables);
        voices.push(voice);
        groups.push({ events, tickables, column });
      }
      const noteWidth = Math.max(48, columns[0].stave.getNoteEndX() - columns[0].stave.getNoteStartX() - 6);
      new Formatter().joinVoices(voices).format(voices, noteWidth);
      voices.forEach((voice, index) => voice.draw(context, columns[index].stave));

      for (const group of groups) {
        drawBeams(context, group.tickables, group.events);
        drawTuplets(context, group.tickables, group.events);
        const slots = [];
        group.events.forEach((event, index) => {
          const box = group.tickables[index].getBoundingBox();
          const hit = {
            kind: "note",
            id: event.id,
            staveId: group.column.model.id,
            measureIndex,
            x: box.x - 4,
            y: box.y - 4,
            w: Math.max(box.w, 12) + 8,
            h: Math.max(box.h, 12) + 8,
          };
          hits.push(hit);
          slots.push({ id: event.id, x: group.tickables[index].getAbsoluteX() });
        });
        const stave = group.column.stave;
        hits.push({
          kind: "stave",
          staveId: group.column.model.id,
          measureIndex,
          clef: group.column.model.clef,
          x: stave.getNoteStartX(),
          y: stave.getYForLine(-2),
          w: Math.max(8, stave.getNoteEndX() - stave.getNoteStartX()),
          h: stave.getYForLine(6) - stave.getYForLine(-2),
          lineForY: (pointerY) => stave.getLineForY(pointerY),
          slots,
        });
      }
    }
  }

  drawCurves(context, score, notes);
  const svg = host.querySelector("svg");
  if (svg) {
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", score.title || "Partition");
  }
  return hits;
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
