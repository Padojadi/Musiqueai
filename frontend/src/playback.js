import { encodeMp3 } from "./tools/audio.js";
import { buildTimeline, lyricAt } from "./score.js";
import { DYNAMIC_VELOCITY, chantMoments, frequencyOf, midiOf } from "./theory.js";
import { instrumentGain } from "./isolate.js";
import { SINGERS, activeSingers, formantsOf, placePitch, playedInstrument, pronounce, singerGain, voiceProfile, vowelOf } from "./voice.js";
import { fetchNeuralClip, fitVoice, loadNeuralVoices, neuralVoiceFor } from "./neural.js";

function articulationGate(event) {
  const marks = event.articulations || [];
  if (marks.includes("av")) return { gate: 0.22, gain: 1 };
  if (marks.includes("a.")) return { gate: 0.4, gain: 1 };
  if (marks.includes("a^")) return { gate: 0.55, gain: 1.28 };
  if (marks.includes("a>")) return { gate: 1, gain: 1.22 };
  return { gate: 1, gain: 1 };
}

function soundPlan(score, timeline) {
  const byStave = new Map();
  for (const item of timeline.items) {
    const list = byStave.get(item.staveId) || [];
    list.push({
      ...item,
      skip: false,
      soundEnd: item.start + item.duration,
    });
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
  return [...byStave.values()].flat();
}

const scheduledAt = new WeakMap();
const scheduledValue = new WeakMap();

function setAt(param, value, time) {
  const numeric = Number.isFinite(value) ? value : 0.0001;
  const safe = Math.abs(numeric) < 0.0001 ? Math.sign(numeric || 1) * 0.0001 : numeric;
  const previous = scheduledAt.get(param);
  const at = previous === undefined || time > previous ? time : previous + 0.02;
  scheduledAt.set(param, at);
  scheduledValue.set(param, safe);
  try {
    if (previous === undefined) param.setValueAtTime(safe, at);
    else param.linearRampToValueAtTime(safe, at);
  } catch {
    try {
      param.setValueAtTime(safe, at);
    } catch {
      param.value = safe;
    }
  }
}

function env(gain, when, peak, attack, hold, release) {
  const param = gain.gain;
  const crest = Number.isFinite(peak) ? Math.min(0.85, Math.max(0, Math.abs(peak))) : 0.2;
  if (!(crest > 0.0008)) return;
  const sustain = Number.isFinite(hold) ? Math.min(1, Math.max(0.35, hold)) : 0.7;
  const body = crest * sustain;
  if (!Number.isFinite(when)) {
    param.value = crest;
    return;
  }
  const start = Math.max(0, when);
  const span = Math.max(0.08, Number.isFinite(release) ? release : 0.2);
  const attackEnd = start + Math.max(0.012, Math.min(0.045, Number(attack) || 0.02));
  const releaseAt = Math.max(attackEnd + 0.04, start + span * 0.86);
  const end = releaseAt + Math.max(0.05, Math.min(0.16, span * 0.2));
  try {
    param.cancelScheduledValues(start);
    param.setValueAtTime(Math.min(crest, Math.max(0.008, crest * 0.45)), start);
    param.linearRampToValueAtTime(crest, attackEnd);
    param.linearRampToValueAtTime(body, releaseAt);
    param.linearRampToValueAtTime(0.001, end);
    scheduledAt.set(param, end);
  } catch {
    param.value = crest;
  }
}

function audibleFrequency(ctx, freq) {
  if (!Number.isFinite(freq) || freq <= 0) return null;
  const nyquist = (ctx.sampleRate || 44100) / 2;
  return Math.min(Math.max(40, freq), Math.max(80, nyquist - 200));
}

const TIMBRES = {
  piano: { partials: [[1, 1], [2, 0.35], [3, 0.16], [4, 0.08], [6, 0.04]], attack: 0.012, hold: 0.25, type: "sine", filter: 4200 },
  "piano-bright": { partials: [[1, 0.8], [2, 0.5], [3, 0.28], [4, 0.16], [6, 0.08]], attack: 0.008, hold: 0.22, type: "sine", filter: 6400 },
  "piano-electric": { partials: [[1, 1], [2, 0.2], [3, 0.45], [5, 0.12]], attack: 0.02, hold: 0.45, type: "sine", filter: 2400 },
  harpsichord: { partials: [[1, 0.7], [2, 0.45], [3, 0.3], [4, 0.18], [5, 0.1]], attack: 0.004, hold: 0.16, type: "square", filter: 2800 },
  clavinet: { partials: [[1, 0.6], [2, 0.4], [3, 0.25]], attack: 0.004, hold: 0.18, type: "square", filter: 1600 },
  organ: { partials: [[1, 0.55], [2, 0.35], [3, 0.22], [4, 0.12]], attack: 0.03, hold: 0.92, type: "sine", filter: 3200 },
  "organ-soft": { partials: [[1, 1], [2, 0.18], [3, 0.06]], attack: 0.04, hold: 0.92, type: "sine", filter: 1400 },
  "organ-flute": { partials: [[1, 0.9], [2, 0.08], [3, 0.03]], attack: 0.05, hold: 0.9, type: "sine", filter: 1800 },
  "organ-string": { partials: [[1, 0.7], [2, 0.4], [3, 0.16]], attack: 0.08, hold: 0.9, type: "sawtooth", filter: 1800, vibrato: 5.2 },
  "organ-bright": { partials: [[1, 0.45], [2, 0.4], [3, 0.32], [4, 0.22], [5, 0.12], [6, 0.08]], attack: 0.02, hold: 0.92, type: "sine", filter: 5200 },
  "organ-reed": { partials: [[1, 0.5], [2, 0.15], [3, 0.35], [5, 0.16]], attack: 0.03, hold: 0.9, type: "sawtooth", filter: 2200 },
  "organ-celeste": { partials: [[1, 0.7], [2, 0.3], [3, 0.12]], attack: 0.06, hold: 0.9, type: "sine", filter: 2600, vibrato: 5.8 },
  "organ-voix": { partials: [[1, 0.75], [2, 0.28], [3, 0.14]], attack: 0.06, hold: 0.88, type: "sine", filter: 1600, vibrato: 4.8 },
  flute: { partials: [[1, 0.85], [2, 0.12], [3, 0.04]], attack: 0.08, hold: 0.7, type: "sine", filter: 3600 },
  reed: { partials: [[1, 0.55], [2, 0.1], [3, 0.32], [5, 0.14]], attack: 0.06, hold: 0.68, type: "sawtooth", filter: 2200 },
  clarinet: { partials: [[1, 0.8], [3, 0.28], [5, 0.12], [7, 0.05]], attack: 0.05, hold: 0.7, type: "square", filter: 2000 },
  sax: { partials: [[1, 0.75], [2, 0.3], [3, 0.16], [4, 0.06]], attack: 0.07, hold: 0.66, type: "sawtooth", filter: 1800, vibrato: 5 },
  brass: { partials: [[1, 0.7], [2, 0.4], [3, 0.22], [4, 0.1]], attack: 0.05, hold: 0.72, type: "sawtooth", filter: 1600 },
  violin: { partials: [[1, 0.7], [2, 0.45], [3, 0.2], [4, 0.08]], attack: 0.08, hold: 0.7, type: "sawtooth", filter: 3600, vibrato: 5.4 },
  cello: { partials: [[1, 0.8], [2, 0.4], [3, 0.16]], attack: 0.09, hold: 0.72, type: "sawtooth", filter: 1600, vibrato: 4.6 },
  pizzicato: { partials: [[1, 0.9], [2, 0.3], [3, 0.1]], attack: 0.004, hold: 0.12, type: "sine", filter: 2800 },
  harp: { partials: [[1, 0.85], [2, 0.22], [3, 0.1], [4, 0.05]], attack: 0.006, hold: 0.28, type: "sine", filter: 4800 },
  guitar: { partials: [[1, 0.9], [2, 0.28], [3, 0.12]], attack: 0.008, hold: 0.25, type: "sine", filter: 3200 },
  voice: { partials: [[1, 0.7], [2, 0.22], [3, 0.12]], attack: 0.06, hold: 0.65, type: "sine", filter: 1400, vibrato: 4.8 },
};

function timbreOf(instrument) {
  return TIMBRES[instrument] || TIMBRES.piano;
}

function breathNoise(ctx) {
  if (ctx.__lutrinNoise) return ctx.__lutrinNoise;
  const noiseLength = Math.max(1, Math.floor((ctx.sampleRate || 44100) * 0.2));
  const noiseBuffer = ctx.createBuffer(1, noiseLength, ctx.sampleRate || 44100);
  const noiseData = noiseBuffer.getChannelData(0);
  for (let index = 0; index < noiseLength; index += 1) noiseData[index] = Math.random() * 2 - 1;
  ctx.__lutrinNoise = noiseBuffer;
  return noiseBuffer;
}

function glottalWave(ctx, tilt = 6, chest = 0) {
  const key = `__lutrinVoice${tilt}:${chest}`;
  if (ctx[key]) return ctx[key];
  const size = 96;
  const real = new Float32Array(size);
  const imag = new Float32Array(size);
  const power = 1 - Math.max(0, Math.min(1, chest)) * 0.72;
  for (let n = 1; n < size; n += 1) imag[n] = Math.exp(-n / tilt) / (n ** power);
  ctx[key] = ctx.createPeriodicWave(real, imag);
  return ctx[key];
}

export function phonePlan(phones, duration) {
  const list = phones.length ? [...phones] : [{ kind: "vowel", vowel: "a" }];
  if (!list.some((item) => item.kind === "vowel")) list.push({ kind: "vowel", vowel: "a" });
  const vowels = list.filter((item) => item.kind === "vowel");
  const consonants = list.length - vowels.length;
  const consTime = Math.min(Math.max(0, duration * 0.48), Math.max(duration - 0.07, 0), consonants * 0.09);
  const each = consonants ? consTime / consonants : 0;
  const vowelTime = Math.max(0.05, duration - consTime);
  const weights = vowels.map((_, index) => (index === vowels.length - 1 ? 2.2 : 1));
  const total = weights.reduce((sum, item) => sum + item, 0);
  const plan = [];
  let at = 0;
  let vowelIndex = 0;
  for (const phone of list) {
    const dur = phone.kind === "vowel" ? vowelTime * weights[vowelIndex] / total : (each || 0.035);
    if (phone.kind === "vowel") vowelIndex += 1;
    const size = Math.max(0.02, dur);
    plan.push({ phone, at, dur: size });
    at += size;
  }
  return plan;
}

function holdLyric(text) {
  return !String(text || "").trim() || /^[-–—_]+$/.test(String(text).trim());
}

function sungSyllable(text) {
  return String(text || "").trim().replace(/[-–—_]+$/g, "").trim();
}

function voicedPhone(phone) {
  if (phone.kind === "vowel" || phone.kind === "nasal" || phone.kind === "liquid" || phone.kind === "glide" || phone.kind === "uvular") return true;
  if (phone.kind === "plosive" && "bdg".includes(phone.id || "")) return true;
  if (phone.kind === "fricative" && "vzj".includes(phone.id || "")) return true;
  return false;
}

export function sing(ctx, dest, freq, when, duration, peak, singerId, lyric, fromFreq, slurred, language = "fr", voices = 0) {
  const singer = { ...(SINGERS[singerId] || SINGERS.melody) };
  if (voices) singer.section = voices;
  const target = audibleFrequency(ctx, placePitch(freq, singerId));
  if (!target || !Number.isFinite(when)) return;
  const master = ctx.createGain();
  master.connect(dest);
  env(master, when, peak * 0.3, 0.04, 0.96, duration);
  const osc = ctx.createOscillator();
  osc.setPeriodicWave(glottalWave(ctx, singer.tilt || 6, singer.chest || 0));
  const near = fromFreq > 50 && Math.abs(Math.log2(fromFreq / target)) < 0.8;
  const glide = slurred && near ? Math.min(0.05, Math.max(0.012, singer.portamento || 0.02)) : 0;
  const from = glide ? (audibleFrequency(ctx, fromFreq) || target) : target;
  const approach = (node) => {
    node.frequency.setValueAtTime(from, when);
    if (glide) node.frequency.exponentialRampToValueAtTime(target, when + glide);
    node.detune.setValueAtTime(singer.spread || 0, when);
  };
  approach(osc);
  const bright = ctx.createOscillator();
  bright.setPeriodicWave(glottalWave(ctx, Math.min(11, (singer.tilt || 6) + 2.2), 0));
  approach(bright);
  let lfo = null;
  let depth = null;
  if ((singer.cents || 0) > 0.4) {
    lfo = ctx.createOscillator();
    depth = ctx.createGain();
    lfo.frequency.value = singer.rate || 5;
    depth.gain.setValueAtTime(0, when);
    depth.gain.linearRampToValueAtTime(singer.cents, when + Math.min(0.7, Math.max(0.28, duration * 0.62)));
    lfo.connect(depth);
    depth.connect(osc.detune);
    depth.connect(bright.detune);
  }
  const fundamental = ctx.createOscillator();
  fundamental.type = "sine";
  approach(fundamental);
  if (depth) depth.connect(fundamental.detune);
  const fundamentalGain = ctx.createGain();
  setAt(fundamentalGain.gain, singer.sine ?? 0.34, when);
  fundamental.connect(fundamentalGain);
  fundamentalGain.connect(master);
  const formants = ctx.createGain();
  const chestPeak = ctx.createBiquadFilter();
  chestPeak.type = "peaking";
  chestPeak.frequency.value = singer.chestHz || 500;
  chestPeak.Q.value = 2.4;
  chestPeak.gain.value = (singer.chest || 0) * 9;
  osc.connect(chestPeak);
  const warmth = ctx.createBiquadFilter();
  warmth.type = "lowpass";
  warmth.frequency.value = singer.warmHz || 900;
  warmth.Q.value = 0.45;
  const warmthGain = ctx.createGain();
  warmthGain.gain.value = singer.body ?? 0.3;
  chestPeak.connect(warmth);
  warmth.connect(warmthGain);
  warmthGain.connect(formants);
  const shine = ctx.createGain();
  shine.gain.value = singer.shine ?? 0.5;
  bright.connect(shine);
  const peaks = [1, 0.72, 0.42, 0.2].map((mix, index) => {
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 700;
    filter.Q.value = 6;
    const gain = ctx.createGain();
    gain.gain.value = mix;
    (index === 0 ? chestPeak : shine).connect(filter);
    filter.connect(gain);
    gain.connect(formants);
    return { filter, gain, mix };
  });
  const presence = ctx.createBiquadFilter();
  presence.type = "peaking";
  presence.frequency.value = 2900;
  presence.Q.value = 0.65;
  presence.gain.value = singer.presence || 0;
  const chest = ctx.createBiquadFilter();
  chest.type = "lowshelf";
  chest.frequency.value = 240;
  chest.gain.value = singer.warmth || 0;
  const air = ctx.createBiquadFilter();
  air.type = "highshelf";
  air.frequency.value = 4800;
  air.gain.value = Math.max(0, (singer.presence || 0) * 0.45);
  const rolloff = ctx.createBiquadFilter();
  rolloff.type = "lowpass";
  rolloff.frequency.value = singer.rolloff || 5000;
  rolloff.Q.value = 0.5;
  formants.connect(presence);
  presence.connect(chest);
  chest.connect(air);
  air.connect(rolloff);
  const throat = ctx.createGain();
  rolloff.connect(throat);
  throat.connect(master);
  const noise = ctx.createBufferSource();
  noise.buffer = breathNoise(ctx);
  noise.loop = true;
  const noiseFilter = ctx.createBiquadFilter();
  noiseFilter.type = "bandpass";
  noiseFilter.Q.value = 0.7;
  const noiseGain = ctx.createGain();
  setAt(noiseGain.gain, 0.035, when);
  noise.connect(noiseFilter);
  noiseFilter.connect(noiseGain);
  noiseGain.connect(master);
  setAt(throat.gain, 0.82, when);
  const shape = (param, value, time) => {
    const numeric = Number.isFinite(value) ? value : 0.0001;
    const safe = Math.abs(numeric) < 0.0001 ? Math.sign(numeric || 1) * 0.0001 : numeric;
    const previousTime = scheduledAt.get(param);
    const previousValue = scheduledValue.get(param);
    const at = Math.max(when, time);
    const startAt = previousTime === undefined || at > previousTime ? at : previousTime + 0.004;
    scheduledAt.set(param, startAt);
    scheduledValue.set(param, safe);
    try {
      if (previousTime === undefined) param.setValueAtTime(safe, startAt);
      else {
        param.setValueAtTime(previousValue ?? safe, startAt);
        param.linearRampToValueAtTime(safe, startAt + 0.012);
      }
    } catch {
      param.value = safe;
    }
  };
  for (const step of phonePlan(pronounce(lyric, language), duration)) {
    const start = when + step.at;
    const phone = step.phone;
    const nasal = phone.kind === "nasal";
    const vowel = phone.vowel || (nasal || phone.kind === "uvular" ? "an" : phone.kind === "liquid" ? "eu" : "a");
    const bands = formantsOf(vowel, singer);
    const voice = voicedPhone(phone);
    const rough = phone.kind === "uvular" || phone.id === "r";
    const plosive = phone.kind === "plosive" || phone.kind === "affricate";
    if (plosive) {
      shape(throat.gain, 0.012, start);
      shape(fundamentalGain.gain, 0.008, start);
      shape(noiseGain.gain, 0.01, start);
    }
    const heard = plosive ? start + Math.min(0.028, step.dur * 0.4) : start;
    shape(throat.gain, voice ? (nasal ? 0.55 : 0.78) : 0.04, heard);
    shape(fundamentalGain.gain, voice ? (singer.sine ?? 0.34) : 0.015, heard);
    peaks.forEach((band, index) => {
      const row = bands[index] || bands[0];
      const hz = nasal && index === 0 ? Math.min(row[0], 320) : row[0];
      shape(band.filter.frequency, Math.max(140, hz), heard);
      shape(band.filter.Q, Math.min(9, Math.max(4.5, row[1] || 6)), heard);
      shape(band.gain.gain, (voice ? band.mix : band.mix * 0.1) * (0.72 + (row[2] || 0.3)), heard);
    });
    const burst = plosive || phone.kind === "fricative";
    const color = rough ? 1400 : phone.id === "s" || phone.id === "f" ? 6800 : phone.id === "sh" || phone.id === "ch" ? 3600 : phone.id === "j" ? 2100 : 4800;
    const noiseLevel = rough ? 0.05 : burst && !voice ? (phone.id === "s" || phone.id === "f" ? 0.38 : 0.3) : voice && burst ? 0.24 : voice ? (singer.breath ?? 0.004) : 0.1;
    shape(noiseFilter.frequency, color, heard);
    shape(noiseGain.gain, noiseLevel, heard);
  }
  const stop = when + duration + 0.12;
  if (lfo) {
    lfo.start(when);
    lfo.stop(stop);
  }
  osc.start(when);
  osc.stop(stop);
  bright.start(when);
  bright.stop(stop);
  fundamental.start(when);
  fundamental.stop(stop);
  noise.start(when);
  noise.stop(stop);
}

function playNeural(ctx, dest, clip, when, peak) {
  const buffer = ctx.createBuffer(1, clip.samples.length, clip.sampleRate);
  buffer.getChannelData(0).set(clip.samples);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const gain = ctx.createGain();
  const level = Math.max(0.0001, peak);
  const fadeIn = Math.min(0.01, Math.max(0.006, buffer.duration * 0.03));
  const fadeOut = Math.min(0.05, Math.max(0.02, buffer.duration * 0.08));
  gain.gain.setValueAtTime(0.0001, when);
  gain.gain.linearRampToValueAtTime(level, when + fadeIn);
  gain.gain.setValueAtTime(level, when + Math.max(fadeIn, buffer.duration - fadeOut));
  gain.gain.linearRampToValueAtTime(0.0001, when + buffer.duration);
  source.connect(gain);
  gain.connect(dest);
  source.start(when);
  source.stop(when + buffer.duration + 0.02);
}

function pauseFrame() {
  return new Promise((resolve) => window.setTimeout(resolve, 0));
}

async function runPool(items, limit, worker) {
  let next = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const item = items[next];
      next += 1;
      await worker(item);
    }
  });
  await Promise.all(runners);
}

let clipDecoder = null;

async function decodeClip(wav) {
  const Context = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!Context) return null;
  // Safari limite le nombre de contextes audio. Un seul décodeur sert toutes les syllabes.
  if (!clipDecoder) clipDecoder = new Context(1, 1, 22050);
  const buffer = await clipDecoder.decodeAudioData(wav.slice(0));
  return { samples: buffer.getChannelData(0).slice(), sampleRate: buffer.sampleRate };
}

function tone(ctx, dest, freq, when, duration, peak, instrument) {
  const root = audibleFrequency(ctx, freq);
  if (!root || !Number.isFinite(when)) return;
  const master = ctx.createGain();
  master.connect(dest);
  const stop = when + duration + 0.25;
  const timbre = timbreOf(instrument);
  for (const [ratio, amount] of timbre.partials) {
    const hz = audibleFrequency(ctx, root * ratio);
    if (!hz) continue;
    const osc = ctx.createOscillator();
    osc.type = timbre.type;
    osc.frequency.value = hz;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = timbre.filter;
    const gain = ctx.createGain();
    env(gain, when, peak * amount * 0.22, timbre.attack, timbre.hold, duration);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    if (timbre.vibrato) {
      const lfo = ctx.createOscillator();
      const depth = ctx.createGain();
      lfo.frequency.value = timbre.vibrato;
      depth.gain.value = instrument === "voice" || timbre === TIMBRES.voice ? 6 : 8;
      lfo.connect(depth);
      depth.connect(osc.detune);
      lfo.start(when);
      lfo.stop(stop);
    }
    osc.start(when);
    osc.stop(stop);
  }
}

function noise(ctx, dest, when, duration, peak, freq) {
  const length = Math.max(1, Math.floor(ctx.sampleRate * Math.min(0.18, duration)));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let index = 0; index < length; index += 1) {
    data[index] = (Math.random() * 2 - 1) * (1 - index / length);
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = freq;
  filter.Q.value = 4;
  const gain = ctx.createGain();
  env(gain, when, peak * 0.5, 0.005, 0.2, Math.min(duration, 0.2));
  source.connect(filter);
  filter.connect(gain);
  gain.connect(dest);
  source.start(when);
  source.stop(when + duration + 0.05);
}

function scheduleOrnament(ctx, dest, item, when, seconds, freq, peak, instrument, score) {
  const ornament = item.event.ornament;
  if (!ornament) {
    tone(ctx, dest, freq, when, seconds, peak, instrument);
    return;
  }
  const step = score.keySignature.includes("b") || ["F", "Bb", "Eb", "Ab", "Db", "Gb", "Cb"].includes(score.keySignature)
    ? 2 ** (1 / 12)
    : 2 ** (2 / 12);
  const upper = freq * step;
  const lower = freq / step;
  if (ornament === "tr") {
    const slice = 0.07;
    let cursor = when;
    let high = false;
    while (cursor < when + seconds) {
      tone(ctx, dest, high ? upper : freq, cursor, slice * 0.9, peak * 0.85, instrument);
      high = !high;
      cursor += slice;
    }
    return;
  }
  if (ornament === "mordent") {
    tone(ctx, dest, freq, when, 0.06, peak, instrument);
    tone(ctx, dest, upper, when + 0.06, 0.06, peak * 0.8, instrument);
    tone(ctx, dest, freq, when + 0.12, Math.max(0.05, seconds - 0.12), peak, instrument);
    return;
  }
  tone(ctx, dest, upper, when, 0.06, peak * 0.75, instrument);
  tone(ctx, dest, freq, when + 0.06, 0.06, peak, instrument);
  tone(ctx, dest, lower, when + 0.12, 0.06, peak * 0.75, instrument);
  tone(ctx, dest, freq, when + 0.18, Math.max(0.05, seconds - 0.18), peak, instrument);
}

// Un chant rendu hors ligne à chaque rafraîchissement figeait Firefox pendant de longues minutes.
// On ne fabrique plus ce fichier tout seul : la lecture part du flux direct.
export const OFFLINE_LIMIT = 15;

export const EXPORT_LIMIT = 720;

export function offlineSeconds(total, full = false) {
  const limit = full ? EXPORT_LIMIT : OFFLINE_LIMIT;
  if (!(total > 0) || !Number.isFinite(total) || total > limit) return 0;
  return Math.min(limit, total + 0.5);
}

function stampOf(score) {
  if (!score) return "";
  let text = [
    score.tempo,
    score.playbackInstrument || "",
    (score.singers || []).join(","),
    score.voicesOnly ? 1 : 0,
    score.soloGender || "f",
    Object.entries(score.singerMix || {}).map(([id, value]) => `${id}:${value}`).join(","),
    Object.entries(score.instrumentMix || {}).map(([id, value]) => `${id}:${value}`).join(","),
    score.keySignature || "",
    score.instrument || "",
    score.metronome ? 1 : 0,
    score.neuralVoices ? 1 : 0,
    score.language || "",
  ].join("|");
  for (const stave of score.staves || []) {
    text += `#${stave.id}:${stave.instrument || ""}:${stave.clef || ""}`;
    for (const measure of score.measures || []) {
      for (const event of measure.events[stave.id] || []) {
        const pitches = (event.pitches || []).map((pitch) => `${pitch.step}${pitch.octave}${pitch.accidental || ""}`).join(".");
        text += `/${event.rest ? "r" : pitches},${event.duration},${event.dots || 0},${event.voice || 1},${event.lyric || ""},${event.neume || ""}`;
      }
    }
  }
  return text;
}

export class Performance {
  constructor() {
    this.context = null;
    this.master = null;
    this.timer = 0;
    this.frame = 0;
    this.state = "stopped";
    this.origin = 0;
    this.pausedAt = 0;
    this.unit = 0.01;
    this.total = 0;
    this.timeline = null;
    this.score = null;
    this.onframe = () => {};
    this.onstop = () => {};
    this.onprogress = () => {};
    this.spoken = new Map();
    this.holder = null;
    this.starting = false;
  }

  level() {
    return Number.isFinite(this.volume) ? Math.min(1, Math.max(0, this.volume)) : 0.9;
  }

  prime() {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) {
      this.blocked = true;
      return;
    }
    if (!this.context || this.context.state === "closed") {
      this.context = new Context({ latencyHint: "playback" });
    }
    const resume = this.context.resume();
    if (resume && typeof resume.catch === "function") resume.catch(() => {});
    this.ensureOutput();
  }

  ensureOutput() {
    if (!this.output) {
      this.output = document.createElement("audio");
      this.output.setAttribute("playsinline", "");
      this.output.autoplay = true;
      this.output.style.cssText = "position:fixed;width:1px;height:1px;opacity:0.02;pointer-events:none";
      document.body.append(this.output);
    }
    return this.output;
  }

  prepare() {
    this.prime();
    if (!this.context) return;
    if (!this.sink || this.sink.context !== this.context) {
      this.sink = this.context.createGain();
      this.sink.gain.value = 1;
      this.direct = false;
    }
    try {
      this.sink.disconnect();
    } catch {
      /* le premier flux n'est pas encore branché */
    }
    this.direct = false;
    const stream = this.context.createMediaStreamDestination();
    this.sink.connect(stream);
    this.liveStream = stream.stream;
    const output = this.ensureOutput();
    output.onended = null;
    output.pause();
    output.srcObject = null;
    output.removeAttribute("src");
    output.srcObject = this.liveStream;
    output.volume = this.level();
    const pending = output.play();
    const direct = () => this.hearDirect();
    if (pending && typeof pending.then === "function") {
      pending.then(() => {
        if (output.paused || output.error) direct();
      }).catch(direct);
    } else if (output.paused) direct();
    this.holdOutput();
  }

  holdOutput() {
    if (!this.context || !this.sink || this.holder) return;
    try {
      const osc = this.context.createOscillator();
      const gain = this.context.createGain();
      gain.gain.value = 0.00001;
      osc.connect(gain);
      gain.connect(this.sink);
      osc.start();
      this.holder = { osc, gain };
    } catch {
      this.holder = null;
    }
    if (this.output?.paused) this.hearDirect();
  }

  releaseOutput() {
    if (!this.holder) return;
    try {
      this.holder.osc.stop();
    } catch {
      /* déjà arrêté */
    }
    try {
      this.holder.gain.disconnect();
    } catch {
      /* déjà retiré */
    }
    this.holder = null;
  }

  async wakeOutput() {
    if (this.context?.state === "suspended") {
      try {
        await this.context.resume();
      } catch {
        this.blocked = true;
      }
    }
    if (!this.output || !this.liveStream) return;
    if (this.output.srcObject !== this.liveStream) this.output.srcObject = this.liveStream;
    if (this.output.paused) {
      try {
        await this.output.play();
      } catch {
        this.hearDirect();
      }
    }
    if (this.output.paused) this.hearDirect();
    if (this.context?.state !== "running" && this.output.paused) this.blocked = true;
  }

  hearDirect() {
    if (this.direct || !this.sink || !this.context) return;
    try {
      this.sink.connect(this.context.destination);
      this.direct = true;
    } catch {
      /* la sortie est déjà branchée */
    }
  }

  warm(score) {
    const stamp = stampOf(score);
    if (!stamp || (this.warmStamp === stamp && this.warmUrl) || this.warmTask === stamp) return;
    let total = 0;
    try {
      const tempo = Math.min(240, Math.max(36, Number(score?.tempo) || 96));
      total = buildTimeline(score).total * ((60 / tempo) / 96);
    } catch {
      this.warmTask = null;
      return;
    }
    if (!offlineSeconds(total)) {
      this.warmTask = null;
      return;
    }
    this.warmTask = stamp;
    this.warmPromise = this.renderToBuffer(score, stamp).then((buffer) => {
      if (this.warmTask !== stamp) return null;
      this.warmTask = null;
      if (!buffer) return null;
      this.keepWarm(stamp, buffer);
      if (typeof this.onready === "function") this.onready();
      return buffer;
    }).catch(() => {
      if (this.warmTask === stamp) this.warmTask = null;
      return null;
    });
  }

  keepWarm(stamp, buffer) {
    if (this.warmStamp === stamp && this.warmUrl) return this.warmUrl;
    const previous = this.warmUrl;
    const url = URL.createObjectURL(new Blob([wavBytes(buffer)], { type: "audio/wav" }));
    this.warmUrl = url;
    this.warmStamp = stamp;
    if (previous && previous !== this.output?.src) URL.revokeObjectURL(previous);
    return url;
  }

  async playUrl(url, score, fromSeconds) {
    this.stop(false);
    this.starting = true;
    this.blocked = false;
    this.muted = false;
    this.score = score;
    this.fromSeconds = fromSeconds;
    const level = this.level();
    if (level <= 0.001) {
      this.muted = true;
      this.starting = false;
      return;
    }
    const output = this.ensureOutput();
    output.onended = null;
    output.pause();
    output.srcObject = null;
    output.src = url;
    output.volume = level;
    output.loop = Boolean(score.loop) && fromSeconds === 0;
    const pending = output.play();
    this.mode = "file";
    this.state = "playing";
    this.starting = false;
    try {
      this.timeline = buildTimeline(score);
    } catch {
      this.timeline = null;
    }
    const tempo = Math.min(240, Math.max(36, Number(score?.tempo) || 96));
    this.unit = (60 / tempo) / 96;
    this.total = (this.timeline?.total || 0) * this.unit;
    this.tick();
    output.onended = () => {
      if (this.mode === "file" && output === this.output && !output.loop) this.stop(true);
    };
    if (fromSeconds > 0) {
      const seek = () => {
        if (this.output === output && this.mode === "file" && Number.isFinite(output.duration)) {
          output.currentTime = Math.min(fromSeconds, Math.max(0, output.duration - 0.05));
        }
      };
      if (output.readyState >= 1) seek();
      else output.addEventListener("loadedmetadata", seek, { once: true });
    }
    if (pending && typeof pending.then === "function") {
      try {
        await pending;
      } catch {
        this.blocked = true;
        this.state = "stopped";
      }
    }
  }

  neuralClip(singer, syllable, freq, duration) {
    if (!this.neural?.size || !syllable || !freq) return null;
    const key = `${neuralVoiceFor(voiceProfile(this.score, singer))}:${syllable}:${Math.round(freq * 10)}:${Math.round(duration * 100)}`;
    return this.neural.get(key) || null;
  }

  async prepareNeural(score) {
    this.neural = new Map();
    if (!score?.neuralVoices || (score.language || "fr") !== "fr") return;
    const hasLyric = (score.measures || []).some((measure) => Object.values(measure.events || {}).some((events) => (events || []).some((event) => String(event?.lyric || "").trim() || (event?.verses || []).some((verse) => String(verse || "").trim()))));
    if (!hasLyric) return;
    const listed = await loadNeuralVoices();
    if (!listed?.available) return;
    this.onprogress("Préparation des voix neuronales…");
    let plan;
    try {
      plan = soundPlan(score, buildTimeline(score));
    } catch {
      return;
    }
    const tempo = Math.min(240, Math.max(36, Number(score.tempo) || 96));
    const unit = (60 / tempo) / 96;
    const lyricOf = (item) => {
      const others = [];
      for (const other of plan) {
        if (other === item || other.start !== item.start || other.event?.rest) continue;
        others.push(other.event);
      }
      return String(lyricAt(score, item.event, others) || "").trim();
    };
    const sungLength = (item) => {
      const seconds = Math.max(0.05, (item.soundEnd - item.start) * unit);
      const gate = articulationGate(item.event);
      const fermata = (item.event.articulations || []).includes("a@a") ? 1.7 : 1;
      const join = gate.gate >= 0.9 ? Math.min(0.12, seconds * 0.2) : 0;
      return seconds * gate.gate * fermata + join;
    };
    const jobs = [];
    const seen = new Set();
    const held = new Map();
    for (const item of plan) {
      if (item.skip || !item?.event || item.event.rest) continue;
      const stave = score.staves.find((entry) => entry.id === item.staveId) || {};
      const raw = lyricOf(item);
      const lyric = /^[-–—_]+$/.test(raw) ? held.get(item.staveId) || "" : sungSyllable(raw);
      if (!lyric) continue;
      held.set(item.staveId, lyric);
      for (const singer of activeSingers(score, stave, item.event)) {
        const voice = neuralVoiceFor(voiceProfile(score, singer));
        const id = `${voice}:${lyric}`;
        if (seen.has(id)) continue;
        seen.add(id);
        jobs.push({ voice, lyric, id });
      }
    }
    const raw = new Map();
    let done = 0;
    await runPool(jobs, 4, async (job) => {
      try {
        const kept = this.spoken.get(job.id);
        if (kept) {
          raw.set(job.id, kept);
          return;
        }
        const wav = await fetchNeuralClip(job.lyric, job.voice);
        if (!wav) return;
        const decoded = await decodeClip(wav);
        if (!decoded) return;
        this.spoken.set(job.id, decoded);
        raw.set(job.id, decoded);
      } catch {
        /* une syllabe absente laisse la voix de synthèse */
      } finally {
        done += 1;
        this.onprogress(`Préparation des voix neuronales… ${done}/${jobs.length}`);
      }
    });
    if (!raw.size) return;
    const continued = new Map();
    for (const item of plan) {
      if (item.skip || !item?.event || item.event.rest) continue;
      const stave = score.staves.find((entry) => entry.id === item.staveId) || {};
      const raw = lyricOf(item);
      const lyric = /^[-–—_]+$/.test(raw) ? continued.get(item.staveId) || "" : sungSyllable(raw);
      if (!lyric) continue;
      continued.set(item.staveId, lyric);
      const seconds = sungLength(item);
      for (const moment of chantMoments(item.event, 0, seconds)) {
        const freq = frequencyOf(midiOf(moment.pitch, score.keySignature));
        if (!freq) continue;
        for (const singer of activeSingers(score, stave, item.event)) {
          const tone = voiceProfile(score, singer);
          const placed = placePitch(freq, tone);
          const voice = neuralVoiceFor(tone);
          const clip = raw.get(`${voice}:${lyric}`);
          if (!clip) continue;
          const key = `${voice}:${lyric}:${Math.round(placed * 10)}:${Math.round(moment.length * 100)}`;
          if (this.neural.has(key)) continue;
          this.neural.set(key, {
            samples: fitVoice(clip.samples, clip.sampleRate, placed, moment.length),
            sampleRate: clip.sampleRate,
          });
          if (this.neural.size % 6 === 0) await pauseFrame();
        }
      }
    }
  }

  async play(score, fromSeconds = 0) {
    const stamp = stampOf(score);
    if (fromSeconds === 0 && this.warmUrl && this.warmStamp === stamp) {
      await this.playUrl(this.warmUrl, score, 0);
      return;
    }
    this.stop(false);
    const generation = this.generation;
    this.starting = true;
    this.blocked = false;
    this.voiced = 0;
    this.score = score;
    this.fromSeconds = fromSeconds;
    this.prepare();
    try {
      await this.prepareNeural(score);
    } catch {
      this.neural = new Map();
    }
    if (this.generation !== generation) {
      this.starting = false;
      return;
    }
    await this.wakeOutput();
    if (this.context?.state === "suspended") this.hearDirect();
    if (this.blocked || !this.context || !this.output) {
      this.starting = false;
      return;
    }
    const tempo = Math.min(240, Math.max(36, Number(score?.tempo) || 96));
    try {
      this.timeline = buildTimeline(score);
    } catch {
      this.timeline = null;
      this.starting = false;
      return;
    }
    this.unit = (60 / tempo) / 96;
    this.total = this.timeline.total * this.unit;
    if (!(this.total > 0) || !Number.isFinite(this.total)) {
      this.starting = false;
      return;
    }
    const level = this.level();
    if (level <= 0.001) {
      this.muted = true;
      this.starting = false;
      return;
    }
    this.muted = false;
    if (this.generation !== generation) {
      this.starting = false;
      return;
    }
    this.master = this.context.createGain();
    this.master.connect(this.sink);
    this.master.gain.value = 1;
    this.origin = this.context.currentTime - fromSeconds;
    this.state = "playing";
    this.mode = "live";
    this.slices = [];
    this.plan = null;
    this.sliceMemory = new Map();
    const audible = (this.timeline.items || []).some((item) => item.event && !item.event.rest && (item.event.pitches || []).length);
    if (!audible) {
      this.stop(false);
      return;
    }
    try {
      this.plan = soundPlan(this.score, this.timeline);
    } catch {
      this.plan = null;
    }
    // Le flux direct ne reçoit plus une note après l'autre : chaque passage est un seul
    // tampon, préparé à l'avance. C'est l'empilement des oscillateurs qui hachait et grinçait.
    this.feed(fromSeconds, generation);
    this.armEnd();
    this.tick();
  }

  async feed(from, generation) {
    const step = 5;
    const tail = 7;
    let cursor = from;
    let audioAt = null;
    while (cursor < this.total - 0.001) {
      if (this.generation !== generation || this.state !== "playing" || !this.context) return;
      if (audioAt != null) {
        const ahead = audioAt - this.context.currentTime;
        if (ahead > 12) {
          const wait = Math.min(500, (ahead - 12) * 1000);
          await new Promise((resolve) => window.setTimeout(resolve, wait));
          continue;
        }
      }
      const buffer = await this.renderSlice(cursor, Math.min(this.total, cursor + step), tail);
      if (this.generation !== generation || this.state !== "playing" || !this.context) return;
      if (buffer) {
        const startAt = audioAt == null
          ? this.context.currentTime + 0.05
          : Math.max(audioAt, this.context.currentTime + 0.02);
        if (audioAt == null) this.origin = startAt - cursor;
        this.playSlice(buffer, startAt);
        this.starting = false;
        audioAt = startAt + Math.min(step, this.total - cursor);
      }
      cursor += step;
    }
    if (this.generation === generation) this.starting = false;
  }

  async renderSlice(from, until, tail) {
    const length = Math.max(0.05, (until - from) + tail);
    const rate = this.context?.sampleRate || 44100;
    let offline;
    try {
      offline = new OfflineAudioContext(2, Math.ceil(length * rate), rate);
    } catch {
      return null;
    }
    const master = offline.createGain();
    master.gain.value = 1;
    master.connect(offline.destination);
    const saved = this.playbackState();
    const memory = this.sliceMemory || new Map();
    this.sliceMemory = memory;
    try {
      Object.assign(this, {
        context: offline,
        master,
        origin: -from,
        voiced: 0,
        phraseMemory: memory,
      });
      this.noteStartOnly = true;
      this.schedule(from, until);
      this.noteStartOnly = false;
      Object.assign(this, saved);
      return await offline.startRendering();
    } catch {
      this.noteStartOnly = false;
      Object.assign(this, saved);
      return null;
    }
  }

  playSlice(buffer, when) {
    if (!this.context || !this.sink || !buffer) return;
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.connect(this.sink);
    source.onended = () => {
      try {
        source.disconnect();
      } catch {
        /* déjà retiré */
      }
    };
    try {
      source.start(when);
    } catch {
      return;
    }
    this.slices = this.slices || [];
    this.slices.push(source);
  }

  playbackState() {
    return {
      context: this.context,
      master: this.master,
      origin: this.origin,
      voiced: this.voiced,
      timeline: this.timeline,
      unit: this.unit,
      total: this.total,
      score: this.score,
      fromSeconds: this.fromSeconds,
      phraseMemory: this.phraseMemory,
    };
  }

  async renderToBuffer(score, token = "", full = false) {
    const tempo = Math.min(240, Math.max(36, Number(score?.tempo) || 96));
    let timeline;
    try {
      timeline = buildTimeline(score);
    } catch {
      return null;
    }
    const unit = (60 / tempo) / 96;
    const total = timeline.total * unit;
    if (!(total > 0) || !Number.isFinite(total)) return null;
    const seconds = offlineSeconds(total, full);
    if (!seconds) return null;
    await this.prepareNeural(score);
    const offline = new OfflineAudioContext(2, Math.ceil(seconds * 44100), 44100);
    const master = offline.createGain();
    master.gain.value = 1;
    master.connect(offline.destination);
    const host = {
      context: offline,
      master,
      origin: 0.03,
      voiced: 0,
      timeline,
      unit,
      total,
      score,
      fromSeconds: 0,
      phraseMemory: new Map(),
    };
    let applied = false;
    const leave = () => {
      if (!applied) return;
      Object.assign(this, host.saved);
      applied = false;
    };
    try {
      const step = 3;
      for (let at = 0; at < seconds; at += step) {
        if (token && this.warmTask !== token) return null;
        host.saved = this.playbackState();
        Object.assign(this, host);
        applied = true;
        this.schedule(at, Math.min(seconds, at + step));
        host.voiced = this.voiced;
        leave();
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    } catch {
      leave();
      return null;
    } finally {
      leave();
    }
    if (token && this.warmTask !== token) return null;
    if (!host.voiced) return null;
    return offline.startRendering();
  }

  async useFile(url, fromSeconds, heard, generation) {
    const output = this.output || this.ensureOutput();
    const stream = this.liveStream;
    output.onended = null;
    output.volume = this.level();
    output.loop = Boolean(this.score?.loop) && fromSeconds === 0;
    try {
      output.pause();
      output.srcObject = null;
      output.src = url;
      await new Promise((resolve, reject) => {
        output.addEventListener("loadedmetadata", () => resolve(), { once: true });
        output.addEventListener("error", () => reject(new Error("audio")), { once: true });
      });
      if (this.generation !== generation || this.state !== "playing" || this.mode === "file") return;
      const startAt = Math.min(Math.max(0, heard), Math.max(0, (output.duration || 0) - 0.05));
      if (startAt > 0) output.currentTime = startAt;
      await output.play();
    } catch {
      try {
        output.removeAttribute("src");
        if (stream) output.srcObject = stream;
        const again = output.play();
        if (again && typeof again.catch === "function") again.catch(() => {});
      } catch {
        /* le flux ouvert par le clic continue */
      }
      this.blocked = Boolean(output.paused);
      return;
    }
    this.output = output;
    this.mode = "file";
    this.fromSeconds = fromSeconds;
    window.clearTimeout(this.timer);
    output.onended = () => {
      if (this.mode === "file" && output === this.output && !output.loop) this.stop(true);
    };
    if (this.master) {
      try {
        this.master.disconnect();
      } catch {
        /* déjà détaché */
      }
      this.master.gain.value = 0;
      this.master = null;
    }
  }

  armEnd() {
    const remaining = Math.max(0, this.total - this.fromSeconds);
    const delay = remaining * 1000 + 900;
    if (Number.isFinite(delay) && delay > 0 && delay < 2147483647) {
      this.timer = window.setTimeout(() => {
        if (this.mode === "file") return;
        if (this.score?.loop) {
          this.play(this.score, 0);
          return;
        }
        this.stop(true);
      }, delay);
    }
  }

  schedule(fromSeconds, untilSeconds = Infinity) {
    const { context } = this;
    let plan = this.plan;
    if (!plan) {
      try {
        plan = soundPlan(this.score, this.timeline);
      } catch {
        plan = this.timeline.items.map((item) => ({ ...item, skip: false, soundEnd: item.start + item.duration }));
      }
    }
    const memory = this.phraseMemory || new Map();
    for (const item of plan) {
      if (item.skip || item.event.rest) continue;
      try {
        const start = item.start * this.unit;
        const end = item.soundEnd * this.unit;
        if (this.noteStartOnly) {
          if (start < fromSeconds || start >= untilSeconds) continue;
        } else if (end < fromSeconds || start >= untilSeconds) continue;
        const when = this.origin + start;
        if (!Number.isFinite(when)) continue;
        const seconds = Math.max(0.05, end - start);
        const gate = articulationGate(item.event);
        const fermata = (item.event.articulations || []).includes("a@a") ? 1.7 : 1;
        const join = gate.gate >= 0.9 ? Math.min(0.12, seconds * 0.2) : 0;
        const velocity = Math.min(1, (DYNAMIC_VELOCITY[item.dynamic] || 0.68) + (item.boost || 0));
        const peak = velocity * gate.gain;
        const length = seconds * gate.gate * fermata + join;
        const stave = this.score.staves.find((entry) => entry.id === item.staveId) || { id: item.staveId, clef: item.clef, instrument: item.instrument };
        const instrument = playedInstrument(this.score, stave);
        const instrumentLevel = instrumentGain(this.score, stave);
        const singers = activeSingers(this.score, stave, item.event);
        const share = peak / Math.sqrt(Math.max(1, singers.length));
        const others = [];
        for (const other of plan) {
          if (other === item || other.start !== item.start || other.event?.rest) continue;
          others.push(other.event);
        }
        const rawLyric = lyricAt(this.score, item.event, others);
        const language = this.score.language || "fr";
        const sung = new Map();
        for (const singer of singers) {
          const lyricKey = `${item.staveId}:${singer}:words`;
          const previous = memory.get(lyricKey);
          const text = holdLyric(rawLyric) ? (previous?.syllable || previous?.vowel || "a") : sungSyllable(rawLyric);
          if (!holdLyric(rawLyric)) memory.set(lyricKey, { vowel: vowelOf(text, language), syllable: text });
          sung.set(singer, text);
        }
        for (const moment of chantMoments(item.event, when, length)) {
          const freq = soundingFrequency(context, moment.pitch, this.score.keySignature);
          if (!freq) continue;
          this.voiced += 1;
          if (instrument === "percussion") {
            if (instrumentLevel > 0.001) {
              const midi = 69 + 12 * Math.log2(freq / 440);
              noise(context, this.master, moment.when, moment.length, peak * instrumentLevel, audibleFrequency(context, 180 + midi * 8) || 400);
            }
            continue;
          }
          if (instrument && instrumentLevel > 0.001) {
            scheduleOrnament(context, this.master, item, moment.when, moment.length, freq, peak * instrumentLevel, instrument, this.score);
          }
          singers.forEach((singer) => {
            const key = `${item.staveId}:${singer}:${item.event.voice || 1}:${moment.index}`;
            const remembered = memory.get(key);
            const linked = remembered && start - remembered.end < 0.09;
            const gain = singerGain(this.score, singer);
            const tone = voiceProfile(this.score, singer);
            const voices = singer === "solo" || singer === "melody" ? 1 : 0;
            memory.set(key, { freq: placePitch(freq, tone), end: start + moment.length, slur: item.event.slur || item.event.tie || Boolean(item.event.neume) });
            if (gain <= 0.001) return;
            const syllable = moment.lyric ? String(sung.get(singer) || "").trim() : "";
            const neural = this.neuralClip(singer, syllable, placePitch(freq, tone), moment.length);
            if (neural) {
              try {
                playNeural(context, this.master, neural, moment.when, share * gain * (moment.index === 0 ? 1 : 0.7));
                return;
              } catch {
                /* la voix de synthèse reste disponible */
              }
            }
            try {
              sing(
                context,
                this.master,
                freq,
                moment.when,
                moment.length,
                share * gain * (moment.index === 0 ? 1 : 0.7),
                tone,
                syllable,
                linked ? remembered.freq : 0,
                Boolean(linked && remembered.slur),
                language,
                voices,
              );
            } catch {
              try {
                tone(context, this.master, freq, moment.when, moment.length, share * gain, "voice");
              } catch {
                /* une syllabe illisible ne coupe pas le reste du chant */
              }
            }
          });
        }
      } catch {
        /* une note illisible ne coupe pas le reste du morceau */
      }
    }
    if (!this.score.metronome) return;
    const beat = this.timeline.beat * this.unit;
    for (const mark of this.timeline.measures) {
      const beats = Math.round(measureLength(this.score) / this.timeline.beat);
      for (let index = 0; index < beats; index += 1) {
        const at = mark.start * this.unit + index * beat;
        if (at < fromSeconds || at >= untilSeconds) continue;
        try {
          click(context, this.master, this.origin + at, index === 0 ? 1800 : 1200, index === 0 ? 0.18 : 0.1);
        } catch {
          /* le clic suivant reste joué */
        }
      }
    }
  }

  tick() {
    if (this.state !== "playing" || !this.timeline) return;
    const seconds = this.mode === "file" && this.output
      ? this.fromSeconds + this.output.currentTime
      : this.context.currentTime - this.origin;
    const active = [];
    const midis = [];
    for (const item of this.timeline.items) {
      const start = item.start * this.unit;
      const end = (item.start + item.duration) * this.unit;
      if (seconds >= start && seconds < end && !item.event.rest) {
        active.push(item.event.id);
        for (const pitch of item.event.pitches || []) {
          try {
            const midi = midiOf(pitch, this.score.keySignature);
            if (Number.isFinite(midi)) midis.push(midi);
          } catch {
            /* la hauteur illisible ne coupe pas le suivi */
          }
        }
      }
    }
    this.onframe({ seconds, active, midis });
    this.frame = window.requestAnimationFrame(() => this.tick());
  }

  async pause() {
    if (this.state !== "playing") return;
    this.pausedAt = this.mode === "file" && this.output
      ? this.fromSeconds + this.output.currentTime
      : Math.max(0, this.context.currentTime - this.origin);
    this.output?.pause();
    this.state = "paused";
    window.clearTimeout(this.timer);
    window.cancelAnimationFrame(this.frame);
  }

  async resume() {
    if (this.state === "paused" && this.mode === "file" && this.output?.src) {
      this.state = "playing";
      this.tick();
      const pending = this.output.play();
      if (pending && typeof pending.then === "function") {
        try {
          await pending;
        } catch {
          this.blocked = true;
        }
      }
      return;
    }
    if (this.state !== "paused") return this.play(this.score, 0);
    const at = this.pausedAt;
    this.stop(false);
    return this.play(this.score, at);
  }

  stop(notify = true) {
    this.generation = (this.generation || 0) + 1;
    window.clearTimeout(this.timer);
    window.clearTimeout(this.later);
    window.cancelAnimationFrame(this.frame);
    for (const source of this.slices || []) {
      try {
        source.onended = null;
        source.stop();
      } catch {
        /* le passage est déjà terminé */
      }
    }
    this.slices = [];
    this.plan = null;
    this.noteStartOnly = false;
    this.releaseOutput();
    if (this.output) {
      this.output.onended = null;
      this.output.pause();
    }
    if (this.master) {
      try {
        this.master.disconnect();
      } catch {
        /* déjà détaché */
      }
      this.master.gain.value = 0;
    }
    this.master = null;
    this.mode = null;
    this.state = "stopped";
    this.starting = false;
    this.timeline = null;
    if (notify) this.onstop();
  }
}

export function wavBytes(buffer) {
  const channels = buffer.numberOfChannels;
  const rate = buffer.sampleRate;
  const length = buffer.length;
  const bytes = new ArrayBuffer(44 + length * channels * 2);
  const view = new DataView(bytes);
  const write = (offset, text) => {
    for (let index = 0; index < text.length; index += 1) view.setUint8(offset + index, text.charCodeAt(index));
  };
  write(0, "RIFF");
  view.setUint32(4, 36 + length * channels * 2, true);
  write(8, "WAVE");
  write(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * channels * 2, true);
  view.setUint16(32, channels * 2, true);
  view.setUint16(34, 16, true);
  write(36, "data");
  view.setUint32(40, length * channels * 2, true);
  const data = [];
  for (let channel = 0; channel < channels; channel += 1) data.push(buffer.getChannelData(channel));
  let offset = 44;
  for (let index = 0; index < length; index += 1) {
    for (let channel = 0; channel < channels; channel += 1) {
      const sample = Math.max(-1, Math.min(1, data[channel][index] || 0));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }
  return new Uint8Array(bytes);
}

export function mp3Bytes(buffer, kbps = 160) {
  const channels = [];
  for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
    channels.push(buffer.getChannelData(channel));
  }
  return encodeMp3(channels, buffer.sampleRate, kbps);
}

function soundingFrequency(ctx, pitch, keySignature) {
  if (!pitch || typeof pitch !== "object" || !pitch.step) return null;
  try {
    return audibleFrequency(ctx, frequencyOf(midiOf(pitch, keySignature)));
  } catch {
    return null;
  }
}

function measureLength(score) {
  const [count, denom] = score.timeSignature.split("/").map(Number);
  return count * ((96 * 4) / denom);
}

function click(ctx, dest, when, freq, peak) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.frequency.value = freq;
  osc.type = "square";
  env(gain, when, peak, 0.002, 0.05, 0.05);
  osc.connect(gain);
  gain.connect(dest);
  osc.start(when);
  osc.stop(when + 0.06);
}
