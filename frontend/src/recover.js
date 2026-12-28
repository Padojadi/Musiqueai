import { makeEvent } from "./score.js";
import { eventUnits, measureUnits } from "./theory.js";

function grayAt(page, x, y) {
  if (x < 0 || y < 0 || x >= page.width || y >= page.height) return 255;
  return page.gray[y * page.width + x];
}

function rowCoverage(page, y, thr) {
  let dark = 0;
  const row = y * page.width;
  for (let x = 0; x < page.width; x += 1) if (page.gray[row + x] < thr) dark += 1;
  return dark / page.width;
}

function lineCenters(page, thr) {
  const rows = [];
  for (let y = 0; y < page.height; y += 1) {
    if (rowCoverage(page, y, 180) > thr) rows.push(y);
  }
  const groups = [];
  for (const y of rows) {
    if (!groups.length || y - groups[groups.length - 1][groups[groups.length - 1].length - 1] > 3) groups.push([y]);
    else groups[groups.length - 1].push(y);
  }
  return groups.map((group) => Math.round(group.reduce((sum, y) => sum + y, 0) / group.length));
}

function nearestLine(lines, y, tol) {
  let best = null;
  for (const line of lines) {
    if (Math.abs(line - y) > tol) continue;
    if (best == null || Math.abs(line - y) < Math.abs(best - y)) best = line;
  }
  return best;
}

function staffLines(page) {
  const strong = lineCenters(page, 0.55);
  const weak = lineCenters(page, 0.24);
  const gaps = [];
  for (let i = 1; i < strong.length; i += 1) gaps.push(strong[i] - strong[i - 1]);
  const ranked = gaps.filter((gap) => gap >= 12 && gap <= 32).sort((a, b) => a - b);
  const spacing = ranked[Math.floor(ranked.length / 2)] || 16;
  const staves = [];
  const used = new Set();
  for (const y of strong) {
    if (used.has(y)) continue;
    const staff = [y];
    let complete = true;
    for (let step = 1; step < 5; step += 1) {
      const expect = y + step * spacing;
      const hit = nearestLine(strong, expect, 4) ?? nearestLine(weak, expect, 5);
      if (hit == null) {
        complete = false;
        break;
      }
      staff.push(hit);
    }
    if (!complete || new Set(staff).size !== 5) continue;
    staff.forEach((line) => used.add(line));
    staves.push(staff);
  }
  return { spacing, staves };
}

function systemsOf(staves, spacing) {
  const systems = [];
  for (const staff of staves) {
    const current = systems[systems.length - 1];
    if (current && staff[0] - current[current.length - 1][4] < spacing * 12) current.push(staff);
    else systems.push([staff]);
  }
  return systems;
}

function verticalCover(page, staff, x, thr) {
  const top = staff[0];
  const bot = staff[4];
  let dark = 0;
  let total = 0;
  for (let y = top; y <= bot; y += 1) {
    let best = 255;
    for (let dx = -2; dx <= 2; dx += 1) best = Math.min(best, grayAt(page, x + dx, y));
    if (best < thr) dark += 1;
    total += 1;
  }
  return total ? dark / total : 0;
}

function barlines(page, system) {
  const xs = [];
  for (let x = 2; x < page.width - 2; x += 1) {
    if (system.every((staff) => verticalCover(page, staff, x, 175) >= 0.88)) xs.push(x);
  }
  const groups = [];
  for (const x of xs) {
    if (!groups.length || x - groups[groups.length - 1][groups[groups.length - 1].length - 1] > 4) groups.push([x]);
    else groups[groups.length - 1].push(x);
  }
  return groups.map((group) => Math.round(group.reduce((sum, x) => sum + x, 0) / group.length));
}

function measureSpans(bars, spacing) {
  const spans = [];
  for (let i = 0; i < bars.length - 1; i += 1) spans.push({ left: bars[i], right: bars[i + 1] });
  while (spans.length && spans[0].right - spans[0].left < spacing * 12.5) spans.shift();
  return spans;
}

function glyphInk(page, staff, x0, x1) {
  const left = Math.max(0, Math.round(x0));
  const right = Math.min(page.width, Math.round(x1));
  if (right - left < 3) return 0;
  const spacing = staff[1] - staff[0];
  const top = Math.max(0, Math.round(staff[0] - spacing * 2));
  const bot = Math.min(page.height - 1, Math.round(staff[4] + spacing * 2));
  let count = 0;
  for (let y = top; y <= bot; y += 1) {
    const line = staff.find((item) => Math.abs(y - item) <= 1);
    for (let x = left; x < right; x += 1) {
      if (grayAt(page, x, y) >= 150) continue;
      if (line != null) {
        const above = grayAt(page, x, y - 2) < 150 || grayAt(page, x, y - 3) < 150;
        const below = grayAt(page, x, y + 2) < 150 || grayAt(page, x, y + 3) < 150;
        if (!above && !below) continue;
      }
      count += 1;
    }
  }
  return count;
}

function noteArea(span, spacing, systemLeft) {
  const startsAtClef = span.left <= systemLeft + spacing;
  const left = startsAtClef ? span.left + spacing * 9.4 : span.left + spacing * 0.35;
  const right = span.right - spacing * 1.6;
  return { left, right: Math.max(left + 4, right) };
}

function lineOnlyInk(page, staff, x, y) {
  if (!staff.some((line) => Math.abs(y - line) <= 1)) return false;
  const above = grayAt(page, x, y - 2) < 150 || grayAt(page, x, y - 3) < 150;
  const below = grayAt(page, x, y + 2) < 150 || grayAt(page, x, y + 3) < 150;
  return !above && !below;
}

function glyphBox(page, staff, left, from, to, top, bot) {
  let ink = 0;
  let y0 = bot;
  let y1 = top;
  for (let index = from; index <= to; index += 1) {
    const x = left + index;
    for (let y = top; y <= bot; y += 1) {
      if (grayAt(page, x, y) >= 150 || lineOnlyInk(page, staff, x, y)) continue;
      ink += 1;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  return { ink, y0, y1 };
}

function restDot(page, staff, x1, y0, y1) {
  const spacing = staff[1] - staff[0];
  const mid = (y0 + y1) / 2;
  const left = Math.round(x1 + 1);
  const right = Math.min(page.width - 1, Math.round(x1 + spacing * 0.9));
  const top = Math.max(0, Math.round(mid - spacing * 0.5));
  const bot = Math.min(page.height - 1, Math.round(mid + spacing * 0.5));
  let ink = 0;
  let minX = right;
  let maxX = left;
  let minY = bot;
  let maxY = top;
  for (let y = top; y <= bot; y += 1) {
    for (let x = left; x <= right; x += 1) {
      if (grayAt(page, x, y) >= 150 || lineOnlyInk(page, staff, x, y)) continue;
      ink += 1;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (ink < 3 || maxX < minX) return false;
  return maxX - minX + 1 <= spacing * 0.45 && maxY - minY + 1 <= spacing * 0.45;
}

function blockDuration(staff, y0, y1) {
  const spacing = staff[1] - staff[0];
  const hang = y0 <= staff[1] + spacing * 0.3 && y1 <= staff[2] + spacing * 0.15;
  const sit = y1 >= staff[2] - spacing * 0.3 && y0 >= staff[1] - spacing * 0.15;
  if (hang && !sit) return "w";
  if (sit && !hang) return "h";
  const mid = ((y0 + y1) / 2 - staff[0]) / spacing;
  return mid < 1.55 ? "w" : "h";
}

function printedRests(page, staff, area) {
  const spacing = staff[1] - staff[0];
  const top = Math.max(0, Math.round(staff[0] - spacing * 1.6));
  const bot = Math.min(page.height - 1, Math.round(staff[4] + spacing * 1.8));
  const left = Math.max(0, Math.round(area.left));
  const right = Math.min(page.width - 1, Math.round(area.right));
  if (right - left < 4) return [];
  const columns = [];
  for (let x = left; x <= right; x += 1) {
    let ink = 0;
    for (let y = top; y <= bot; y += 1) {
      if (grayAt(page, x, y) < 150 && !lineOnlyInk(page, staff, x, y)) ink += 1;
    }
    columns.push(ink);
  }
  const groups = [];
  let start = null;
  columns.forEach((ink, index) => {
    if (ink >= 2) {
      if (start == null) start = index;
    } else if (start != null) {
      groups.push([start, index - 1]);
      start = null;
    }
  });
  if (start != null) groups.push([start, columns.length - 1]);
  const merged = [];
  for (const group of groups) {
    const previous = merged[merged.length - 1];
    if (previous && group[0] - previous[1] <= 2) previous[1] = group[1];
    else merged.push(group);
  }
  const found = [];
  for (const [from, to] of merged) {
    const box = glyphBox(page, staff, left, from, to, top, bot);
    if (box.ink < 10 || box.y1 < box.y0) continue;
    let width = to - from + 1;
    let height = box.y1 - box.y0 + 1;
    let fill = box.ink / (width * height);
    const mid = ((box.y0 + box.y1) / 2 - staff[0]) / spacing;
    if (width <= spacing * 0.45 && height <= spacing * 0.45) continue;
    let bodyTo = to;
    let dots = 0;
    const block = height <= spacing * 0.7 && width >= spacing * 0.6 && fill >= 0.55 && mid >= 0.7 && mid <= 2.2;
    if (block && width > spacing * 1.15) {
      const cut = Math.max(from + Math.round(spacing * 0.55), to - Math.round(spacing * 0.4));
      const tail = glyphBox(page, staff, left, cut, to, top, bot);
      if (tail.ink >= 3 && tail.y1 - tail.y0 + 1 <= spacing * 0.45) {
        bodyTo = cut - 1;
        dots = 1;
        const body = glyphBox(page, staff, left, from, bodyTo, top, bot);
        box.ink = body.ink;
        box.y0 = body.y0;
        box.y1 = body.y1;
        width = bodyTo - from + 1;
        height = box.y1 - box.y0 + 1;
        fill = box.ink / Math.max(1, width * height);
      }
    }
    const eighth = height >= spacing * 1.15 && height <= spacing * 1.9 && width >= spacing * 0.45 && width <= spacing * 1.25 && fill < 0.7;
    const quarter = height >= spacing * 2 && height <= spacing * 3.1 && width >= spacing * 0.5 && width <= spacing * 1.4 && fill < 0.65;
    const solid = height <= spacing * 0.7 && width >= spacing * 0.6 && fill >= 0.55 && mid >= 0.7 && mid <= 2.2;
    if (!solid && !eighth && !quarter) continue;
    const duration = solid ? blockDuration(staff, box.y0, box.y1) : quarter ? "q" : "8";
    const x1 = left + bodyTo;
    if (!dots && restDot(page, staff, x1, box.y0, box.y1)) dots = 1;
    found.push({ duration, dots, x: left + (from + bodyTo) / 2 });
  }
  return found;
}

function printedRestCount(page, staff, area) {
  return printedRests(page, staff, area).length;
}

export function debugPrintedRests(page, staff, area) {
  return printedRests(page, staff, area);
}

function capacityOf(score) {
  try {
    return measureUnits(score.timeSignature);
  } catch {
    return 384;
  }
}

function hiddenPad(units) {
  const grid = [[384, "w", 0], [288, "h", 1], [192, "h", 0], [144, "q", 1], [96, "q", 0], [72, "8", 1], [48, "8", 0], [24, "16", 0]];
  const rests = [];
  let left = Math.round(units);
  while (left >= 24) {
    const row = grid.find((item) => item[0] <= left);
    if (!row) break;
    rests.push(makeEvent({ rest: true, pitches: [], duration: row[1], dots: row[2], hidden: true }));
    left -= row[0];
  }
  return rests;
}

function reconcilePrintedRests(score, layout) {
  const capacity = capacityOf(score);
  layout.measures.forEach((place, measureIndex) => {
    const measure = score.measures[measureIndex];
    if (!measure) return;
    score.staves.forEach((stave, staffIndex) => {
      const staff = place.system[staffIndex];
      if (!staff) return;
      const events = measure.events[stave.id] || [];
      if (!events.length) return;
      const area = noteArea(place.span, layout.spacing, place.systemLeft);
      const glyphs = printedRests(place.page, staff, area);
      if (!glyphs.length) return;
      if (!events.every((event) => event.rest)) return;
      const used = glyphs.reduce((sum, glyph) => sum + eventUnits(glyph, false), 0);
      const next = glyphs.map((glyph) => makeEvent({
        rest: true,
        pitches: [],
        duration: glyph.duration,
        dots: glyph.dots,
      }));
      if (used + 2 < capacity) next.push(...hiddenPad(capacity - used));
      measure.events[stave.id] = next;
    });
  });
}

function onsetXs(events, area) {
  const onsets = [];
  let clock = 0;
  for (const event of events) {
    onsets.push(clock);
    clock += eventUnits(event, false);
  }
  if (events.length === 1) return [(area.left + area.right) / 2];
  const total = Math.max(clock, 1);
  return onsets.map((onset) => area.left + ((area.right - area.left) * onset) / total);
}

function hideUnprintedRests(score, layout) {
  const spacing = layout.spacing;
  const minInk = Math.max(8, Math.round(spacing * spacing * 0.04));
  const radius = Math.max(8, Math.round(spacing * 1.5));
  let hidden = 0;
  layout.measures.forEach((place, measureIndex) => {
    const measure = score.measures[measureIndex];
    if (!measure) return;
    score.staves.forEach((stave, staffIndex) => {
      const staff = place.system[staffIndex];
      if (!staff) return;
      const events = measure.events[stave.id] || [];
      if (!events.some((event) => event.rest)) return;
      const area = noteArea(place.span, spacing, place.systemLeft);
      const body = glyphInk(place.page, staff, area.left, area.right);
      const xs = onsetXs(events, area);
      const sourceRests = events.filter((event) => event.rest && !event.hidden);
      const printed = printedRestCount(place.page, staff, area);
      if (sourceRests.length && printed === sourceRests.length) {
        events.forEach((event) => {
          if (event.rest && event.hidden) hidden += 1;
        });
        return;
      }
      events.forEach((event, index) => {
        if (!event.rest) return;
        if (event.hidden) {
          if (events.length === 1 && body >= minInk) event.hidden = false;
          else hidden += 1;
          return;
        }
        const x = xs[index];
        const local = Number.isFinite(x) && glyphInk(place.page, staff, x - radius, x + radius) >= minInk;
        const printed = body >= minInk && (events.length === 1 || local);
        if (printed) return;
        event.hidden = true;
        hidden += 1;
      });
    });
  });
  return hidden;
}

const PITCH_STEPS = { c: 0, d: 1, e: 2, f: 3, g: 4, a: 5, b: 6 };

function pitchY(staff, clef, pitch) {
  const spacing = staff[1] - staff[0] || 16;
  const bottom = clef === "bass" ? 18 : clef === "alto" ? 24 : clef === "tenor" ? 22 : 30;
  const step = (pitch.octave || 4) * 7 + (PITCH_STEPS[pitch.step] ?? 0);
  return Math.round(staff[4] - (step - bottom) * (spacing / 2));
}

function noteInk(page, x, y) {
  if (grayAt(page, x, y) >= 155) return false;
  if (grayAt(page, x, y - 3) >= 160 && grayAt(page, x, y + 3) >= 160 && grayAt(page, x, y - 4) >= 160 && grayAt(page, x, y + 4) >= 160) return false;
  return true;
}

function headsAt(page, y, area, spacing) {
  const runs = [];
  let start = null;
  for (let x = area.left; x <= area.right; x += 1) {
    const dark = noteInk(page, x, y) || noteInk(page, x, y - 2) || noteInk(page, x, y + 2);
    if (dark) {
      if (start == null) start = x;
    } else if (start != null) {
      runs.push([start, x - 1]);
      start = null;
    }
  }
  if (start != null) runs.push([start, area.right]);
  return runs
    .filter(([from, to]) => {
      const width = to - from + 1;
      if (width < spacing * 0.45 || width > spacing * 1.4) return false;
      const x = Math.round((from + to) / 2);
      let noteWide = false;
      for (const row of [y - 2, y - 1, y + 1, y + 2]) {
        if (grayAt(page, x, row) >= 155) continue;
        let left = x;
        let right = x;
        while (grayAt(page, left - 1, row) < 155) left -= 1;
        while (grayAt(page, right + 1, row) < 155) right += 1;
        const span = right - left + 1;
        if (span >= spacing * 0.5 && span <= spacing * 1.6) noteWide = true;
      }
      return noteWide;
    })
    .map(([from, to]) => Math.round((from + to) / 2));
}

function noteheadTall(page, x, y, spacing) {
  let top = y;
  let bot = y;
  while (top > y - spacing && grayAt(page, x, top - 1) < 160) top -= 1;
  while (bot < y + spacing && grayAt(page, x, bot + 1) < 160) bot += 1;
  const height = bot - top + 1;
  return height >= spacing * 0.38 && height <= spacing * 1.25;
}

function staffHeads(page, staff, area, spacing) {
  const found = [];
  const top = Math.round(staff[0] - spacing * 2.4);
  const bot = Math.round(staff[4] + spacing * 2.4);
  for (let y = top; y <= bot; y += Math.max(2, Math.round(spacing / 2))) {
    for (const x of headsAt(page, y, area, spacing)) {
      if (noteheadTall(page, x, y, spacing)) found.push(x);
    }
  }
  found.sort((a, b) => a - b);
  const clustered = [];
  for (const x of found) {
    const previous = clustered[clustered.length - 1];
    if (previous != null && x - previous <= spacing * 0.45) clustered[clustered.length - 1] = Math.round((previous + x) / 2);
    else clustered.push(x);
  }
  return clustered;
}

function onStaffLine(staff, y) {
  return staff.some((line) => Math.abs(y - line) <= 1);
}

function curveTie(page, staff, xA, xB, yNote, spacing) {
  const left = Math.round(Math.min(xA, xB) + spacing * 0.7);
  const right = Math.round(Math.max(xA, xB) - spacing * 0.7);
  if (right - left < 8 || Math.abs(xB - xA) > spacing * 18) return false;
  const near = Math.max(5, Math.round(spacing * 0.55));
  const far = Math.round(spacing * 1.8);
  for (const dir of [-1, 1]) {
    const ys = [];
    let hits = 0;
    let thick = 0;
    for (let x = left; x <= right; x += 1) {
      let found = null;
      for (let dist = near; dist <= far; dist += 1) {
        const y = Math.round(yNote + dir * dist);
        if (onStaffLine(staff, y) || grayAt(page, x, y) >= 165) continue;
        let run = 0;
        for (let k = -2; k <= 2; k += 1) if (grayAt(page, x, y + k) < 165) run += 1;
        if (run <= 4) {
          found = y;
          thick += run;
          break;
        }
      }
      ys.push(found);
      if (found != null) hits += 1;
    }
    const cols = right - left + 1;
    if (hits / cols < 0.62 || hits < 6) continue;
    if (thick / hits > 4.2) continue;
    const known = ys.filter((y) => y != null);
    const edge = Math.max(2, Math.floor(known.length * 0.2));
    const endY = (known.slice(0, edge).reduce((sum, y) => sum + y, 0) + known.slice(-edge).reduce((sum, y) => sum + y, 0)) / (edge * 2);
    const mid = known.slice(Math.floor(known.length * 0.35), Math.ceil(known.length * 0.65));
    const midY = mid.reduce((sum, y) => sum + y, 0) / mid.length;
    const bend = dir < 0 ? endY - midY : midY - endY;
    if (bend >= 2.4) return true;
  }
  return false;
}

function headFor(heads, notes, event, spacing) {
  const index = notes.indexOf(event);
  if (index < 0) return null;
  if (heads.length === notes.length) return heads[index];
  return null;
}

function sharedPitch(left, right) {
  for (const pitch of left.pitches || []) {
    if ((right.pitches || []).some((other) => other.step === pitch.step && other.octave === pitch.octave)) return pitch;
  }
  return null;
}

function restoreTies(score, layout) {
  score.staves.forEach((stave, staffIndex) => {
    const sequence = [];
    score.measures.forEach((measure, measureIndex) => {
      const place = layout.measures[measureIndex];
      if (!place) return;
      for (const event of measure.events[stave.id] || []) {
        if (event.voice === 2 || event.hidden) continue;
        sequence.push({ event, measureIndex, place, staff: place.system[staffIndex] });
      }
    });
    for (let index = 0; index < sequence.length - 1; index += 1) {
      const left = sequence[index];
      const right = sequence[index + 1];
      if (!left.event || !right.event || left.event.rest || right.event.rest || left.event.tie) continue;
      const pitch = sharedPitch(left.event, right.event);
      if (!pitch || !left.staff || !right.staff) continue;
      if (left.place.page !== right.place.page || Math.abs(left.staff[0] - right.staff[0]) > 4) continue;
      const spacing = left.staff[1] - left.staff[0] || layout.spacing;
      const y = pitchY(left.staff, stave.clef, pitch);
      const areaOf = (place) => {
        const area = noteArea(place.span, spacing, place.systemLeft);
        return { left: Math.round(area.left), right: Math.round(area.right) };
      };
      const leftArea = areaOf(left.place);
      const rightArea = areaOf(right.place);
      const area = left.measureIndex === right.measureIndex
        ? leftArea
        : { left: Math.min(leftArea.left, rightArea.left), right: Math.max(leftArea.right, rightArea.right) };
      const notes = [];
      for (let measureIndex = left.measureIndex; measureIndex <= right.measureIndex; measureIndex += 1) {
        for (const event of score.measures[measureIndex].events[stave.id] || []) {
          if (event.rest || event.hidden || event.voice === 2) continue;
          if ((event.pitches || []).some((item) => item.step === pitch.step && item.octave === pitch.octave)) notes.push(event);
        }
      }
      const heads = headsAt(left.place.page, y, area, spacing);
      let xA = headFor(heads, notes, left.event, spacing);
      let xB = headFor(heads, notes, right.event, spacing);
      if ((xA == null || xB == null) && left.measureIndex === right.measureIndex) {
        const sounding = (score.measures[left.measureIndex].events[stave.id] || [])
          .filter((event) => !event.rest && !event.hidden && event.voice !== 2);
        const staffXs = staffHeads(left.place.page, left.staff, area, spacing);
        const leftIndex = sounding.indexOf(left.event);
        const rightIndex = sounding.indexOf(right.event);
        if (staffXs.length === sounding.length && leftIndex >= 0 && rightIndex === leftIndex + 1) {
          xA = staffXs[leftIndex];
          xB = staffXs[rightIndex];
        }
      }
      if (xA == null || xB == null || xB <= xA) continue;
      const between = staffHeads(left.place.page, left.staff, area, spacing)
        .filter((x) => x > xA + spacing * 0.45 && x < xB - spacing * 0.45);
      if (between.length) continue;
      if (curveTie(left.place.page, left.staff, xA, xB, y, spacing)) left.event.tie = true;
    }
  });
}

function restoreRepeats(score, layout) {
  const first = layout.measures[0];
  if (!first || score.measures[0].startRepeat) return;
  const spacing = layout.spacing;
  const staff = first.system[0];
  if (!staff) return;
  const x0 = Math.round(first.span.left - spacing * 3.2);
  const x1 = Math.round(first.span.left - spacing * 0.4);
  let dots = 0;
  for (let x = x0; x <= x1; x += 1) {
    for (let y = staff[1]; y <= staff[3]; y += 1) {
      if (grayAt(first.page, x, y) < 80) dots += 1;
    }
  }
  if (dots > spacing * 1.2) score.measures[0].startRepeat = true;
}

export function layoutPrintedScore(pages, staffCount) {
  const measures = [];
  let spacing = 16;
  for (const page of pages) {
    const found = staffLines(page);
    spacing = found.spacing || spacing;
    const systems = systemsOf(found.staves, found.spacing);
    for (const system of systems) {
      if (system.length !== staffCount) continue;
      const bars = barlines(page, system);
      const spans = measureSpans(bars, found.spacing);
      for (const span of spans) {
        measures.push({ page, system, span, systemLeft: bars[0] || span.left });
      }
    }
  }
  return { spacing, measures };
}

const CHOIR_PARTS = new Set(["soprano", "alto", "tenor", "bass-voice"]);

function unitsOf(event) {
  return eventUnits(event, Boolean(event.tupletGroup));
}

function choirNotes(events) {
  return (events || []).filter((event) => !event.rest && !event.hidden && event.voice !== 2);
}

function choirPattern(events) {
  let clock = 0;
  const parts = [];
  for (const event of events || []) {
    if (event.voice === 2) return null;
    const units = unitsOf(event);
    if (!event.hidden) {
      parts.push(`${event.rest ? "r" : "n"}:${units}:${event.rest ? "" : foldLyric(event.lyric)}`);
    }
    clock += units;
  }
  return parts.join("|");
}

function foldLyric(text) {
  return String(text || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9']/g, "");
}

function lyricWords(notes) {
  return notes.map((note) => foldLyric(note.lyric)).filter(Boolean);
}

function sameWords(notes, words) {
  const found = lyricWords(notes);
  return found.length === words.length && found.every((word, index) => word === words[index]);
}

function matchChoirRhythm(reference, notes, words, capacity) {
  if (!sameWords(notes, words)) return null;
  const sung = reference.filter((event) => !event.rest && !event.hidden);
  let source = notes;
  if (notes.length !== sung.length) {
    const lyricNotes = notes.filter((note) => note.lyric);
    if (lyricNotes.length !== sung.length) return null;
    source = lyricNotes;
  }
  let index = 0;
  let used = 0;
  const rebuilt = [];
  for (const event of reference) {
    used += unitsOf(event);
    if (event.rest || event.hidden) {
      rebuilt.push(makeEvent({
        rest: true,
        duration: event.duration,
        dots: event.dots || 0,
        hidden: Boolean(event.hidden),
        tupletGroup: event.tupletGroup || null,
      }));
      continue;
    }
    const note = source[index];
    index += 1;
    if (!note) return null;
    rebuilt.push(makeEvent({
      pitches: note.pitches,
      duration: event.duration,
      dots: event.dots || 0,
      tupletGroup: event.tupletGroup || null,
      tie: Boolean(note.tie),
      slur: Boolean(note.slur),
      lyric: note.lyric || "",
      verses: note.verses,
      articulations: note.articulations,
      ornament: note.ornament,
      dynamic: note.dynamic,
      chord: note.chord || "",
    }));
  }
  if (index !== source.length || used !== capacity) return null;
  return rebuilt;
}

/** Quand trois voix de chœur chantent le même rythme et les mêmes syllabes, la quatrième les rejoint. */
export function alignChoirSyllables(score) {
  const staves = (score?.staves || []).filter((stave) => CHOIR_PARTS.has(stave.part));
  if (staves.length < 3 || !score?.measures?.length) return score;
  let capacity = 384;
  try {
    capacity = measureUnits(score.timeSignature);
  } catch {
    capacity = 384;
  }
  for (const measure of score.measures) {
    const voices = [];
    for (const stave of staves) {
      const events = measure.events?.[stave.id] || [];
      const key = choirPattern(events);
      const notes = choirNotes(events);
      if (!key || !notes.length) continue;
      voices.push({ stave, events, key, notes });
    }
    if (voices.length < 3) continue;
    const groups = new Map();
    for (const voice of voices) {
      const list = groups.get(voice.key) || [];
      list.push(voice);
      groups.set(voice.key, list);
    }
    let majority = null;
    for (const list of groups.values()) {
      if (!majority || list.length > majority.length) majority = list;
    }
    if (!majority || majority.length < 3) continue;
    const words = lyricWords(majority[0].notes);
    if (!words.length) continue;
    for (const voice of voices) {
      if (voice.key === majority[0].key) continue;
      const rebuilt = matchChoirRhythm(majority[0].events, voice.notes, words, capacity);
      if (rebuilt) measure.events[voice.stave.id] = rebuilt;
    }
  }
  return score;
}

export function recoverPrintedScore(score, pages) {
  if (!score?.staves?.length || !pages?.length) return score;
  const layout = layoutPrintedScore(pages, score.staves.length);
  if (layout.measures.length !== score.measures.length) return score;
  hideUnprintedRests(score, layout);
  reconcilePrintedRests(score, layout);
  restoreTies(score, layout);
  restoreRepeats(score, layout);
  return score;
}

export async function decodePdfPages(images) {
  if (typeof createImageBitmap !== "function" || typeof document === "undefined") return [];
  const pages = [];
  for (const image of images || []) {
    const bitmap = await createImageBitmap(new Blob([image.bytes], { type: image.mime || "image/jpeg" }));
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.drawImage(bitmap, 0, 0);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    const gray = new Uint8Array(canvas.width * canvas.height);
    for (let i = 0, p = 0; i < pixels.length; i += 4, p += 1) {
      gray[p] = (pixels[i] * 0.299 + pixels[i + 1] * 0.587 + pixels[i + 2] * 0.114) | 0;
    }
    bitmap.close?.();
    pages.push({ width: canvas.width, height: canvas.height, gray });
  }
  return pages;
}
