import { signatureMap } from "./theory.js";

const SHARP_NAMES = ["c", "c#", "d", "d#", "e", "f", "f#", "g", "g#", "a", "a#", "b"];
const FLAT_NAMES = ["c", "db", "d", "eb", "e", "f", "gb", "g", "ab", "a", "bb", "b"];
const SPELL = [
  ["w", 0, 384],
  ["h", 1, 288],
  ["h", 0, 192],
  ["q", 1, 144],
  ["q", 0, 96],
  ["8", 1, 72],
  ["8", 0, 48],
  ["16", 0, 24],
];

export function pitchFromMidi(midi, keySignature = "C") {
  const pc = ((midi % 12) + 12) % 12;
  const flats = Object.values(signatureMap(keySignature)).includes("b");
  const name = (flats ? FLAT_NAMES : SHARP_NAMES)[pc];
  const step = name[0];
  const mark = name.slice(1);
  const signed = signatureMap(keySignature)[step] || null;
  let accidental = null;
  if (mark === "#" && signed !== "#") accidental = "#";
  else if (mark === "b" && signed !== "b") accidental = "b";
  else if (!mark && signed) accidental = "n";
  const octave = Math.min(7, Math.max(1, Math.floor(midi / 12) - 1));
  return { step, octave, accidental };
}

function downsample(samples, sampleRate, rate) {
  if (sampleRate === rate) return samples;
  const length = Math.floor(samples.length * rate / sampleRate);
  const out = new Float32Array(length);
  for (let i = 0; i < length; i += 1) {
    const at = i * sampleRate / rate;
    const left = Math.floor(at);
    const right = Math.min(samples.length - 1, left + 1);
    const mix = at - left;
    out[i] = samples[left] * (1 - mix) + samples[right] * mix;
  }
  return out;
}

function yinMidi(buffer, sampleRate) {
  let energy = 0;
  for (let i = 0; i < buffer.length; i += 1) energy += buffer[i] * buffer[i];
  if (Math.sqrt(energy / buffer.length) < 0.012) return null;
  const half = Math.floor(buffer.length / 2);
  const diff = new Float32Array(half);
  let running = 0;
  for (let tau = 1; tau < half; tau += 1) {
    let sum = 0;
    for (let i = 0; i < half; i += 1) {
      const delta = buffer[i] - buffer[i + tau];
      sum += delta * delta;
    }
    running += sum;
    diff[tau] = running ? (sum * tau) / running : 1;
  }
  const minTau = Math.max(2, Math.floor(sampleRate / 1000));
  const maxTau = Math.min(half - 2, Math.floor(sampleRate / 70));
  let best = -1;
  for (let tau = minTau; tau <= maxTau; tau += 1) {
    if (diff[tau] < 0.15 && diff[tau] <= diff[tau - 1] && diff[tau] <= diff[tau + 1]) {
      best = tau;
      break;
    }
  }
  if (best < 0) return null;
  const prev = diff[best - 1];
  const next = diff[best + 1];
  const denom = prev - 2 * diff[best] + next;
  const shift = denom ? (prev - next) / (2 * denom) : 0;
  const freq = sampleRate / (best + shift);
  const midi = Math.round(69 + 12 * Math.log2(freq / 440));
  if (midi < 36 || midi > 88) return null;
  return midi;
}

function segments(samples, sampleRate) {
  const rate = 8000;
  const audio = downsample(samples, sampleRate, rate);
  const width = 1024;
  const hop = 256;
  const frames = [];
  for (let start = 0; start + width <= audio.length; start += hop) {
    frames.push({
      t: start / rate,
      midi: yinMidi(audio.subarray(start, start + width), rate),
    });
  }
  const hopSeconds = hop / rate;
  const pieces = [];
  let current = null;
  for (const frame of frames) {
    const midi = frame.midi;
    if (current && current.midi === midi) {
      current.end = frame.t + hopSeconds;
      continue;
    }
    if (current && midi != null && current.midi != null && Math.abs(current.midi - midi) <= 1) {
      current.end = frame.t + hopSeconds;
      current.votes[midi] = (current.votes[midi] || 0) + 1;
      continue;
    }
    if (current) pieces.push(current);
    current = {
      midi,
      start: frame.t,
      end: frame.t + hopSeconds,
      votes: midi == null ? {} : { [midi]: 1 },
    };
  }
  if (current) pieces.push(current);
  return pieces
    .map((piece) => {
      const midi = piece.midi == null
        ? null
        : Number(Object.entries(piece.votes).sort((a, b) => b[1] - a[1])[0][0]);
      return { midi, start: piece.start, end: piece.end };
    })
    .filter((piece) => piece.end - piece.start >= (piece.midi == null ? 0.12 : 0.09));
}

function spell(units) {
  const notes = [];
  let left = Math.max(24, Math.round(units / 24) * 24);
  while (left > 0) {
    const fit = SPELL.find((item) => item[2] <= left) || SPELL[SPELL.length - 1];
    notes.push({ duration: fit[0], dots: fit[1] });
    left -= fit[2];
  }
  return notes;
}

export function transcribe(samples, sampleRate, { tempo = 96, keySignature = "C" } = {}) {
  const heard = segments(samples, sampleRate);
  const grid = (60 / Math.max(36, tempo)) / 4;
  const events = [];
  for (const piece of heard) {
    const start = Math.round(piece.start / grid) * grid;
    let end = Math.round(piece.end / grid) * grid;
    if (end <= start) end = start + grid;
    const units = Math.round(((end - start) / (60 / tempo)) * 96);
    for (const note of spell(units)) {
      events.push(piece.midi == null
        ? { rest: true, duration: note.duration, dots: note.dots }
        : { rest: false, duration: note.duration, dots: note.dots, pitch: pitchFromMidi(piece.midi, keySignature) });
    }
  }
  return events;
}
