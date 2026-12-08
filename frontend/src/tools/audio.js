/** Traitement audio dans le navigateur : fichiers, hauteur, séparation simple. */

import { Mp3Encoder } from "lamejs";
import MPEGMode from "lamejs/src/js/MPEGMode.js";
import Lame from "lamejs/src/js/Lame.js";
import BitStream from "lamejs/src/js/BitStream.js";
import { pronounce } from "../pronounce.js";
import { keyFromChroma } from "./words.js";

globalThis.MPEGMode = MPEGMode;
globalThis.Lame = Lame;
globalThis.BitStream = BitStream;

const FORMANT = {
  a: [800, 1200], e: [400, 2000], i: [280, 2300], o: [460, 800], u: [300, 800],
  eu: [400, 1400], ou: [320, 780], y: [300, 1800],
};

export function encodeWav(channels, sampleRate) {
  const count = channels.length;
  const length = channels[0].length;
  const buffer = new ArrayBuffer(44 + length * count * 2);
  const view = new DataView(buffer);
  writeText(view, 0, "RIFF");
  view.setUint32(4, 36 + length * count * 2, true);
  writeText(view, 8, "WAVE");
  writeText(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, count, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * count * 2, true);
  view.setUint16(32, count * 2, true);
  view.setUint16(34, 16, true);
  writeText(view, 36, "data");
  view.setUint32(40, length * count * 2, true);
  let offset = 44;
  for (let index = 0; index < length; index += 1) {
    for (let channel = 0; channel < count; channel += 1) {
      const sample = Math.max(-1, Math.min(1, channels[channel][index] || 0));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }
  return new Uint8Array(buffer);
}

export function encodeMp3(channels, sampleRate, kbps = 128) {
  const rate = [8000, 11025, 12000, 16000, 22050, 24000, 32000, 44100, 48000].includes(sampleRate) ? sampleRate : 44100;
  const shaped = rate === sampleRate ? channels : channels.map((channel) => resampleChannel(channel, sampleRate, rate));
  const encoder = new Mp3Encoder(Math.min(2, shaped.length), rate, kbps);
  const block = 1152;
  const left = int16(shaped[0]);
  const right = int16(shaped[1] || shaped[0]);
  const parts = [];
  for (let index = 0; index < left.length; index += block) {
    const chunk = encoder.encodeBuffer(left.subarray(index, index + block), right.subarray(index, index + block));
    if (chunk.length) parts.push(chunk);
  }
  const end = encoder.flush();
  if (end.length) parts.push(end);
  const size = parts.reduce((sum, part) => sum + part.length, 0);
  const file = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    file.set(part, offset);
    offset += part.length;
  }
  return file;
}

export function pitchShift(channel, semitones) {
  const ratio = 2 ** (semitones / 12);
  return grains(channel, ratio, 1);
}

export function timeStretch(channel, speed) {
  return grains(channel, 1, speed);
}

export function resampleChannel(channel, fromRate, toRate) {
  const length = Math.max(1, Math.round(channel.length * toRate / fromRate));
  const out = new Float32Array(length);
  const ratio = fromRate / toRate;
  for (let index = 0; index < length; index += 1) {
    const source = index * ratio;
    const left = Math.floor(source);
    const frac = source - left;
    const a = channel[left] || 0;
    const b = channel[Math.min(channel.length - 1, left + 1)] || 0;
    out[index] = a + (b - a) * frac;
  }
  return out;
}

function grains(channel, pitchRatio, speed) {
  const grain = 2048;
  const hopOut = 512;
  const hopIn = Math.max(1, Math.round(hopOut * speed));
  const length = Math.max(1, Math.floor(channel.length / speed));
  const out = new Float32Array(length);
  const window = new Float32Array(grain);
  for (let index = 0; index < grain; index += 1) window[index] = 0.5 - 0.5 * Math.cos((2 * Math.PI * index) / grain);
  let read = 0;
  for (let write = 0; write + grain < out.length && read < channel.length; write += hopOut) {
    for (let index = 0; index < grain; index += 1) {
      const source = Math.floor(read + index * pitchRatio);
      if (source >= 0 && source < channel.length && write + index < out.length) out[write + index] += channel[source] * window[index];
    }
    read += hopIn;
  }
  return out;
}

export function lowpass(channel, sampleRate, freq) {
  return biquad(channel, sampleRate, freq, "low");
}

export function highpass(channel, sampleRate, freq) {
  return biquad(channel, sampleRate, freq, "high");
}

function biquad(channel, sampleRate, freq, kind) {
  const w = 2 * Math.PI * Math.min(freq, sampleRate * 0.45) / sampleRate;
  const cos = Math.cos(w);
  const alpha = Math.sin(w) / (2 * 0.707);
  const b0 = kind === "low" ? (1 - cos) / 2 : (1 + cos) / 2;
  const b1 = kind === "low" ? 1 - cos : -(1 + cos);
  const b2 = b0;
  const a0 = 1 + alpha;
  const a1 = -2 * cos;
  const a2 = 1 - alpha;
  const out = new Float32Array(channel.length);
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let index = 0; index < channel.length; index += 1) {
    const x = channel[index];
    const y = (b0 / a0) * x + (b1 / a0) * x1 + (b2 / a0) * x2 - (a1 / a0) * y1 - (a2 / a0) * y2;
    out[index] = y;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
  }
  return out;
}

export function mix(tracks, gains = []) {
  const length = Math.max(...tracks.map((track) => track.channels[0].length));
  const out = [new Float32Array(length), new Float32Array(length)];
  tracks.forEach((track, trackIndex) => {
    const gain = gains[trackIndex] ?? 1;
    const left = track.channels[0];
    const right = track.channels[1] || track.channels[0];
    for (let index = 0; index < left.length; index += 1) {
      out[0][index] += left[index] * gain;
      out[1][index] += (right[index] || 0) * gain;
    }
  });
  return limit({ sampleRate: tracks[0].sampleRate, channels: out });
}

export function separate(audio, mode) {
  const left = audio.channels[0];
  const right = audio.channels[1] || audio.channels[0];
  const mid = left.map((sample, index) => (sample + (right[index] || 0)) / 2);
  const side = left.map((sample, index) => (sample - (right[index] || 0)) / 2);
  const rate = audio.sampleRate;
  const pack = (first, second = first) => limit({ sampleRate: rate, channels: [first, second] });
  if (mode === "karaoke" || mode === "instrumental" || mode === "lead" || mode === "vocal") return [named("Sans voix centrale", pack(side, side.map((sample) => -sample)))];
  if (mode === "isolate") return [named("Centre", pack(mid))];
  if (mode === "splitvox") return [named("Centre", pack(mid)), named("Côtés", pack(side))];
  if (mode === "bass") return [named("Grave", pack(lowpass(mid, rate, 180)))];
  if (mode === "piano" || mode === "guitar") {
    const band = highpass(lowpass(mid, rate, 1800), rate, 180);
    return [named(mode === "guitar" ? "Médium" : "Médium", pack(band))];
  }
  if (mode === "nodrums") return [named("Attaques adoucies", pack(soften(left), soften(right)))];
  if (mode === "noinst") return [named("Médium baissé", pack(fadeBand(left, rate), fadeBand(right, rate)))];
  if (mode === "dereverb" || mode === "denoise" || mode === "crowd") return [named("Fond réduit", pack(gate(left, rate), gate(right, rate)))];
  if (mode === "enhance") return [named("Présence", pack(enhance(left, rate), enhance(right, rate)))];
  if (mode === "drumkit") {
    return [
      named("Grave", pack(lowpass(mid, rate, 140))),
      named("Médium", pack(highpass(lowpass(mid, rate, 2500), rate, 180))),
      named("Aigu", pack(highpass(mid, rate, 5000))),
    ];
  }
  if (mode === "choir") {
    return [named("Aigu", pack(highpass(mid, rate, 700))), named("Grave", pack(lowpass(mid, rate, 500)))];
  }
  return [
    named("Centre", pack(mid)),
    named("Côtés", pack(side)),
    named("Grave", pack(lowpass(mid, rate, 180))),
    named("Attaques", pack(transients(left), transients(right))),
  ];
}

function named(name, audio) {
  return { name, ...audio };
}

function soften(channel) {
  const out = new Float32Array(channel.length);
  for (let index = 1; index < channel.length; index += 1) {
    const jump = channel[index] - channel[index - 1];
    out[index] = channel[index] - jump * 0.65;
  }
  return out;
}

function fadeBand(channel, sampleRate) {
  const band = highpass(lowpass(channel, sampleRate, 2500), sampleRate, 250);
  const out = new Float32Array(channel.length);
  for (let index = 0; index < channel.length; index += 1) out[index] = channel[index] - band[index] * 0.85;
  return out;
}

function gate(channel, sampleRate) {
  const window = Math.max(1, Math.floor(sampleRate * 0.02));
  let noise = 0;
  const probe = Math.min(channel.length, sampleRate);
  for (let index = 0; index < probe; index += 1) noise += channel[index] * channel[index];
  const floor = Math.sqrt(noise / probe) * 1.8 || 0.01;
  const out = new Float32Array(channel.length);
  for (let index = 0; index < channel.length; index += window) {
    let energy = 0;
    const end = Math.min(channel.length, index + window);
    for (let sample = index; sample < end; sample += 1) energy += channel[sample] * channel[sample];
    const gain = Math.sqrt(energy / (end - index)) < floor ? 0.15 : 1;
    for (let sample = index; sample < end; sample += 1) out[sample] = channel[sample] * gain;
  }
  return out;
}

function enhance(channel, sampleRate) {
  const air = highpass(channel, sampleRate, 4000);
  const out = new Float32Array(channel.length);
  for (let index = 0; index < channel.length; index += 1) {
    const sample = channel[index] + air[index] * 0.18;
    out[index] = Math.max(-0.98, Math.min(0.98, sample));
  }
  return out;
}

function transients(channel) {
  const out = new Float32Array(channel.length);
  for (let index = 1; index < channel.length; index += 1) {
    const jump = channel[index] - channel[index - 1];
    out[index] = Math.abs(jump) > 0.08 ? jump : 0;
  }
  return out;
}

export function limit(audio) {
  let peak = 0;
  for (const channel of audio.channels) {
    for (const sample of channel) peak = Math.max(peak, Math.abs(sample));
  }
  if (peak <= 0.98) return audio;
  const gain = 0.98 / peak;
  return { sampleRate: audio.sampleRate, channels: audio.channels.map((channel) => channel.map((sample) => sample * gain)) };
}

export function loopAudio(audio, start, end) {
  const from = Math.max(0, Math.floor(start * audio.sampleRate));
  const to = Math.min(audio.channels[0].length, Math.floor(end * audio.sampleRate));
  const length = Math.max(1, to - from);
  const fade = Math.min(Math.floor(audio.sampleRate * 0.02), Math.floor(length / 4));
  const channels = audio.channels.map((channel) => {
    const out = channel.slice(from, to);
    for (let index = 0; index < fade; index += 1) {
      const gain = index / fade;
      out[index] = out[index] * gain + out[length - fade + index] * (1 - gain);
    }
    return out;
  });
  return { sampleRate: audio.sampleRate, channels };
}

export function matchLoudness(track, reference) {
  const target = rms(reference.channels[0]);
  const current = rms(track.channels[0]) || 0.0001;
  const gain = Math.max(0.2, Math.min(4, target / current));
  const bright = centroid(reference.channels[0]) - centroid(track.channels[0]);
  const channels = track.channels.map((channel) => {
    const colored = bright > 0 ? enhance(channel, track.sampleRate) : lowpass(channel, track.sampleRate, 8000);
    return colored.map((sample) => sample * gain);
  });
  return limit({ sampleRate: track.sampleRate, channels });
}

export function autotune(audio, key = "C") {
  const channel = audio.channels[0];
  const hop = Math.floor(audio.sampleRate * 0.04);
  const out = new Float32Array(channel.length);
  const scale = scaleOf(key);
  for (let index = 0; index < channel.length; index += hop) {
    const frame = channel.subarray(index, Math.min(channel.length, index + hop * 2));
    const freq = pitchOf(frame, audio.sampleRate);
    let shift = 0;
    if (freq > 70) {
      const midi = 69 + 12 * Math.log2(freq / 440);
      const nearest = nearestScale(midi, scale);
      shift = Math.max(-2, Math.min(2, nearest - midi));
    }
    const shifted = Math.abs(shift) < 0.08 ? frame : pitchShift(frame, shift);
    for (let sample = 0; sample < Math.min(hop, shifted.length, out.length - index); sample += 1) out[index + sample] = shifted[sample];
  }
  return limit({ sampleRate: audio.sampleRate, channels: [out, audio.channels[1] ? out : out] });
}

export function pitchOf(frame, sampleRate) {
  if (frame.length < 256) return 0;
  const min = Math.floor(sampleRate / 900);
  const max = Math.min(frame.length - 2, Math.floor(sampleRate / 70));
  let bestLag = -1;
  let best = Infinity;
  for (let lag = min; lag <= max; lag += 1) {
    let sum = 0;
    const last = frame.length - lag;
    for (let index = 0; index < last; index += 2) {
      const delta = frame[index] - frame[index + lag];
      sum += delta * delta;
    }
    const score = sum / last;
    if (score < best) {
      best = score;
      bestLag = lag;
    }
  }
  let energy = 0;
  for (const sample of frame) energy += sample * sample;
  if (bestLag < 0 || best > energy / frame.length * 0.2) return 0;
  return sampleRate / bestLag;
}

export function melodyMidi(audio, step = 0.25) {
  const channel = audio.channels[0];
  const hop = Math.max(1, Math.floor(audio.sampleRate * step));
  const notes = [];
  let previous = 0;
  for (let index = 0; index + hop < channel.length; index += hop) {
    const freq = pitchOf(channel.subarray(index, index + hop * 2), audio.sampleRate);
    if (freq < 70) {
      notes.push(null);
      continue;
    }
    let midi = Math.round(69 + 12 * Math.log2(freq / 440));
    if (previous && Math.abs(midi - previous) === 1 && step < 0.2) midi = previous + Math.sign(midi - previous);
    previous = midi;
    notes.push(midi);
  }
  return notes;
}

export function detectTempo(audio) {
  const channel = audio.channels[0];
  const hop = Math.floor(audio.sampleRate / 100);
  const envelope = [];
  let previous = 0;
  for (let index = 0; index + hop < Math.min(channel.length, audio.sampleRate * 30); index += hop) {
    let energy = 0;
    for (let sample = index; sample < index + hop; sample += 1) energy += channel[sample] * channel[sample];
    const value = Math.sqrt(energy / hop);
    envelope.push(Math.max(0, value - previous));
    previous = value;
  }
  let bestLag = 50;
  let best = 0;
  for (let lag = 28; lag <= 110; lag += 1) {
    let sum = 0;
    for (let index = 0; index + lag < envelope.length; index += 1) sum += envelope[index] * envelope[index + lag];
    if (sum > best) {
      best = sum;
      bestLag = lag;
    }
  }
  return Math.round(6000 / bestLag);
}

export function detectKey(audio) {
  const channel = audio.channels[0];
  const chroma = new Float64Array(12);
  const size = 4096;
  const last = Math.min(channel.length, audio.sampleRate * 20);
  for (let index = 0; index + size < last; index += size) {
    const frame = channel.subarray(index, index + size);
    for (let midi = 36; midi <= 84; midi += 1) {
      const freq = 440 * 2 ** ((midi - 69) / 12);
      chroma[midi % 12] += goertzel(frame, audio.sampleRate, freq);
    }
  }
  return keyFromChroma(chroma);
}

function goertzel(frame, sampleRate, freq) {
  const omega = (2 * Math.PI * freq) / sampleRate;
  const coeff = 2 * Math.cos(omega);
  let s0 = 0;
  let s1 = 0;
  let s2 = 0;
  for (let index = 0; index < frame.length; index += 1) {
    s0 = frame[index] + coeff * s1 - s2;
    s2 = s1;
    s1 = s0;
  }
  return s1 * s1 + s2 * s2 - coeff * s1 * s2;
}

function scaleOf(key) {
  const minor = String(key).endsWith("m");
  const root = { C: 0, "C#": 1, Db: 1, D: 2, Eb: 3, E: 4, F: 5, "F#": 6, Gb: 6, G: 7, Ab: 8, A: 9, Bb: 10, B: 11 }[String(key).replace(/m$/, "")] ?? 0;
  const steps = minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11];
  return steps.map((step) => (root + step) % 12);
}

function nearestScale(midi, scale) {
  let best = midi;
  let distance = 99;
  for (let candidate = midi - 2; candidate <= midi + 2; candidate += 1) {
    if (!scale.includes(((candidate % 12) + 12) % 12)) continue;
    const gap = Math.abs(candidate - midi);
    if (gap < distance) {
      distance = gap;
      best = candidate;
    }
  }
  return best;
}

function rms(channel) {
  let sum = 0;
  for (const sample of channel) sum += sample * sample;
  return Math.sqrt(sum / Math.max(1, channel.length));
}

function centroid(channel) {
  let weight = 0;
  let mass = 0;
  const step = Math.max(1, Math.floor(channel.length / 2000));
  for (let index = 1; index < channel.length; index += step) {
    const diff = Math.abs(channel[index] - channel[index - 1]);
    weight += diff * index;
    mass += diff;
  }
  return mass ? weight / mass : 0;
}

export function synthMidi(events, sampleRate, seconds) {
  const length = Math.floor(sampleRate * seconds);
  const out = new Float32Array(length);
  for (const note of events) {
    const start = Math.floor(note.start * sampleRate);
    const end = Math.min(length, Math.floor((note.start + note.duration) * sampleRate));
    for (let index = start; index < end; index += 1) {
      const env = Math.min(1, (index - start) / 200, (end - index) / 400);
      const tone = Math.sin(2 * Math.PI * note.freq * (index / sampleRate));
      out[index] += tone * env * (note.gain || 0.2);
    }
  }
  return limit({ sampleRate, channels: [out, out] });
}

export function oneShot(kind, midi = 36, sampleRate = 44100) {
  const seconds = kind === "loop" ? 1 : 0.6;
  const length = Math.floor(sampleRate * seconds);
  const out = new Float32Array(length);
  const freq = 440 * 2 ** ((midi - 69) / 12);
  for (let index = 0; index < length; index += 1) {
    const time = index / sampleRate;
    if (kind === "hat") out[index] = (Math.random() * 2 - 1) * Math.exp(-time * 40);
    else if (kind === "snare") out[index] = ((Math.random() * 2 - 1) * 0.6 + Math.sin(2 * Math.PI * 180 * time)) * Math.exp(-time * 18);
    else if (kind === "chop") out[index] = Math.sin(2 * Math.PI * 640 * time) * Math.exp(-time * 8) * (Math.sin(2 * Math.PI * 30 * time) > 0 ? 1 : 0.4);
    else if (kind === "fx") out[index] = Math.sin(2 * Math.PI * (400 + time * 2000) * time) * Math.exp(-time * 3);
    else out[index] = Math.sin(2 * Math.PI * freq * Math.exp(-time * (kind === "loop" ? 0.4 : 6)) * time) * Math.exp(-time * (kind === "loop" ? 1.2 : 4));
  }
  return { sampleRate, channels: [out, out] };
}

export function speakRobot(text, effect = "ring", sampleRate = 22050) {
  const phones = pronounce(text || "bonjour");
  const chunks = [];
  for (const phone of phones) {
    const length = Math.floor(sampleRate * (phone.kind === "vowel" ? 0.14 : 0.05));
    const frame = new Float32Array(length);
    const formants = FORMANT[phone.vowel] || [500, 1500];
    for (let index = 0; index < length; index += 1) {
      const time = index / sampleRate;
      const env = Math.sin(Math.PI * index / length);
      const buzz = phone.kind === "vowel" || phone.kind === "nasal" ? Math.sign(Math.sin(2 * Math.PI * 110 * time)) : 0;
      const noise = phone.kind === "vowel" ? 0 : Math.random() * 2 - 1;
      const tone = buzz * 0.35 + noise * (phone.kind === "fricative" || effect === "whisper" ? 0.5 : 0.15);
      frame[index] = (Math.sin(2 * Math.PI * formants[0] * time) * 0.5 + Math.sin(2 * Math.PI * formants[1] * time) * 0.3 + tone) * env;
    }
    chunks.push(frame);
  }
  const total = chunks.reduce((sum, frame) => sum + frame.length, 0);
  const channel = new Float32Array(total);
  let offset = 0;
  for (const frame of chunks) {
    channel.set(frame, offset);
    offset += frame.length;
  }
  for (let index = 0; index < channel.length; index += 1) {
    const time = index / sampleRate;
    if (effect === "ring") channel[index] *= Math.sin(2 * Math.PI * 30 * time);
    else if (effect === "bitcrush") channel[index] = Math.round(channel[index] * 8) / 8;
    else if (effect === "vibrato") channel[index] *= 0.8 + 0.2 * Math.sin(2 * Math.PI * 6 * time);
  }
  return limit({ sampleRate, channels: [channel, channel] });
}

export function readId3(bytes) {
  const tags = { title: "", artist: "", album: "", lyrics: "" };
  if (latin1(bytes.subarray(0, 3)) !== "ID3") return tags;
  let offset = 10;
  const size = syncsafe(bytes, 6);
  const end = Math.min(bytes.length, 10 + size);
  while (offset + 10 < end) {
    const id = latin1(bytes.subarray(offset, offset + 4));
    const length = (bytes[offset + 4] << 24) | (bytes[offset + 5] << 16) | (bytes[offset + 6] << 8) | bytes[offset + 7];
    if (!length || offset + 10 + length > end) break;
    const frame = bytes.subarray(offset + 10, offset + 10 + length);
    const text = decodeFrame(frame);
    if (id === "TIT2") tags.title = text;
    if (id === "TPE1") tags.artist = text;
    if (id === "TALB") tags.album = text;
    if (id === "USLT" || id === "SYLT") tags.lyrics = text;
    offset += 10 + length;
  }
  return tags;
}

export function writeId3(bytes, tags) {
  const audio = stripId3(bytes);
  const frames = [
    textFrame("TIT2", tags.title),
    textFrame("TPE1", tags.artist),
    textFrame("TALB", tags.album),
    tags.lyrics ? textFrame("USLT", tags.lyrics) : new Uint8Array(),
  ].filter((frame) => frame.length);
  const body = concat(frames);
  const header = new Uint8Array(10);
  header.set([0x49, 0x44, 0x33, 3, 0, 0], 0);
  const size = body.length;
  header[6] = (size >> 21) & 0x7f;
  header[7] = (size >> 14) & 0x7f;
  header[8] = (size >> 7) & 0x7f;
  header[9] = size & 0x7f;
  return concat([header, body, audio]);
}

function stripId3(bytes) {
  if (latin1(bytes.subarray(0, 3)) !== "ID3") return bytes;
  const size = syncsafe(bytes, 6);
  return bytes.subarray(Math.min(bytes.length, 10 + size));
}

function textFrame(id, value) {
  const text = new TextEncoder().encode(String(value || ""));
  if (!text.length) return new Uint8Array();
  const frame = new Uint8Array(11 + text.length);
  frame.set([id.charCodeAt(0), id.charCodeAt(1), id.charCodeAt(2), id.charCodeAt(3)], 0);
  const length = text.length + 1;
  frame[4] = (length >> 24) & 0xff;
  frame[5] = (length >> 16) & 0xff;
  frame[6] = (length >> 8) & 0xff;
  frame[7] = length & 0xff;
  frame[10] = 3;
  frame.set(text, 11);
  return frame;
}

function decodeFrame(frame) {
  if (!frame.length) return "";
  const encoding = frame[0];
  const data = frame.subarray(1);
  try {
    return new TextDecoder(encoding === 1 || encoding === 2 ? "utf-16" : "utf-8").decode(data).replace(/\0/g, "").trim();
  } catch {
    return "";
  }
}

function syncsafe(bytes, offset) {
  return ((bytes[offset] & 0x7f) << 21) | ((bytes[offset + 1] & 0x7f) << 14) | ((bytes[offset + 2] & 0x7f) << 7) | (bytes[offset + 3] & 0x7f);
}

function concat(parts) {
  const size = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function int16(channel) {
  const out = new Int16Array(channel.length);
  for (let index = 0; index < channel.length; index += 1) {
    const sample = Math.max(-1, Math.min(1, channel[index] || 0));
    out[index] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
  }
  return out;
}

function writeText(view, offset, text) {
  for (let index = 0; index < text.length; index += 1) view.setUint8(offset + index, text.charCodeAt(index));
}

function latin1(bytes) {
  return String.fromCharCode(...bytes);
}

export function radioNotes(station, seconds = 16) {
  const notes = [];
  if (station === "nature") {
    return notes;
  }
  const scale = station === "sleep" ? [48, 51, 55, 58, 60] : [60, 64, 67, 72, 76];
  const step = station === "sleep" ? 1.5 : 0.5;
  for (let time = 0; time < seconds; time += step) {
    notes.push({
      start: time,
      duration: step * 0.95,
      freq: 440 * 2 ** ((scale[Math.floor(time / step) % scale.length] - 69) / 12),
      gain: station === "sleep" ? 0.08 : 0.12,
    });
  }
  return notes;
}

export function coverCanvas(title, width = 800) {
  const canvas = typeof OffscreenCanvas === "function"
    ? new OffscreenCanvas(width, width)
    : null;
  return canvas;
}

export function coverPixels(title, size = 64) {
  let seed = 2166136261;
  const raw = String(title || "Lutrin");
  for (let index = 0; index < raw.length; index += 1) seed = Math.imul(seed ^ raw.charCodeAt(index), 16777619);
  const pixels = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const band = Math.floor((y / size) * 3);
      const ink = (seed >>> (band + 8)) & 255;
      const offset = (y * size + x) * 4;
      pixels[offset] = 140 + (ink % 80);
      pixels[offset + 1] = 40 + band * 30;
      pixels[offset + 2] = 36 + (ink % 40);
      pixels[offset + 3] = 255;
    }
  }
  return pixels;
}
