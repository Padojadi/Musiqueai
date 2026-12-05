import { buildTimeline } from "./score.js";
import { DYNAMIC_VELOCITY, frequencyOf, heardInstrument, midiOf } from "./theory.js";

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

function env(gain, when, peak, attack, hold, release) {
  gain.gain.cancelScheduledValues(when);
  gain.gain.setValueAtTime(0.0001, when);
  const crest = Math.max(0.0002, peak);
  const attackEnd = when + Math.min(Math.max(0.012, attack), Math.max(0.02, release * 0.28));
  gain.gain.exponentialRampToValueAtTime(crest, attackEnd);
  const body = Math.max(0.0002, peak * hold);
  const releaseAt = when + Math.max(attackEnd - when + 0.02, release * 0.9);
  if (releaseAt > attackEnd + 0.015) gain.gain.exponentialRampToValueAtTime(body, releaseAt);
  gain.gain.exponentialRampToValueAtTime(0.0001, when + Math.max(release, attackEnd - when + 0.04));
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

function tone(ctx, dest, freq, when, duration, peak, instrument) {
  const master = ctx.createGain();
  master.connect(dest);
  const stop = when + duration + 0.25;
  const timbre = timbreOf(instrument);
  for (const [ratio, amount] of timbre.partials) {
    const osc = ctx.createOscillator();
    osc.type = timbre.type;
    osc.frequency.value = freq * ratio;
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
  }

  async play(score, fromSeconds = 0) {
    this.stop(false);
    this.score = score;
    this.timeline = buildTimeline(score);
    this.total = this.timeline.total * ((60 / score.tempo) / 96);
    if (this.total <= 0) return;
    if (!this.context || this.context.state === "closed") {
      this.context = new AudioContext();
      this.master = this.context.createGain();
      const compressor = this.context.createDynamicsCompressor();
      this.master.connect(compressor);
      compressor.connect(this.context.destination);
    }
    this.master.gain.value = this.volume ?? 0.9;
    if (this.context.state === "suspended") await this.context.resume();
    this.unit = (60 / score.tempo) / 96;
    const now = this.context.currentTime + 0.06;
    this.origin = now - fromSeconds;
    this.state = "playing";
    this.schedule(fromSeconds);
    this.tick();
    const remaining = Math.max(0, this.total - fromSeconds);
    this.timer = window.setTimeout(() => {
      if (this.score?.loop) {
        this.play(this.score, 0);
        return;
      }
      this.stop(true);
    }, remaining * 1000 + 40);
  }

  schedule(fromSeconds) {
    const { context } = this;
    const plan = soundPlan(this.score, this.timeline);
    for (const item of plan) {
      if (item.skip || item.event.rest) continue;
      const start = item.start * this.unit;
      const end = item.soundEnd * this.unit;
      if (end < fromSeconds) continue;
      const when = this.origin + start;
      const seconds = Math.max(0.05, end - start);
      const gate = articulationGate(item.event);
      const fermata = (item.event.articulations || []).includes("a@a") ? 1.7 : 1;
      const join = gate.gate >= 0.9 ? Math.min(0.05, seconds * 0.08) : 0;
      const velocity = Math.min(1, (DYNAMIC_VELOCITY[item.dynamic] || 0.68) + (item.boost || 0));
      const peak = velocity * gate.gain;
      for (const pitch of item.event.pitches) {
        const midi = midiOf(pitch, this.score.keySignature);
        const freq = frequencyOf(midi);
        const instrument = heardInstrument(this.score, { clef: item.clef, instrument: item.instrument });
        const length = seconds * gate.gate * fermata + join;
        if (instrument === "percussion") noise(context, this.master, when, length, peak, 180 + midi * 8);
        else scheduleOrnament(context, this.master, item, when, length, freq, peak, instrument, this.score);
      }
    }
    if (!this.score.metronome) return;
    const beat = this.timeline.beat * this.unit;
    for (const mark of this.timeline.measures) {
      const beats = Math.round(measureLength(this.score) / this.timeline.beat);
      for (let index = 0; index < beats; index += 1) {
        const at = mark.start * this.unit + index * beat;
        if (at < fromSeconds) continue;
        click(context, this.master, this.origin + at, index === 0 ? 1800 : 1200, index === 0 ? 0.18 : 0.1);
      }
    }
  }

  tick() {
    if (this.state !== "playing" || !this.context) return;
    const seconds = this.context.currentTime - this.origin;
    const active = [];
    const midis = [];
    for (const item of this.timeline.items) {
      const start = item.start * this.unit;
      const end = (item.start + item.duration) * this.unit;
      if (seconds >= start && seconds < end && !item.event.rest) {
        active.push(item.event.id);
        for (const pitch of item.event.pitches) midis.push(midiOf(pitch, this.score.keySignature));
      }
    }
    this.onframe({ seconds, active, midis });
    this.frame = window.requestAnimationFrame(() => this.tick());
  }

  async pause() {
    if (this.state !== "playing" || !this.context) return;
    this.pausedAt = Math.max(0, this.context.currentTime - this.origin);
    await this.context.suspend();
    this.state = "paused";
    window.clearTimeout(this.timer);
    window.cancelAnimationFrame(this.frame);
  }

  async resume() {
    if (this.state !== "paused") return this.play(this.score, 0);
    this.stop(false);
    return this.play(this.score, this.pausedAt);
  }

  stop(notify = true) {
    window.clearTimeout(this.timer);
    window.cancelAnimationFrame(this.frame);
    if (this.context && this.context.state !== "closed") {
      this.context.close();
    }
    this.context = null;
    this.master = null;
    this.state = "stopped";
    this.timeline = null;
    if (notify) this.onstop();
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
