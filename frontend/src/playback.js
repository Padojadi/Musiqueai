import { buildTimeline } from "./score.js";
import { DYNAMIC_VELOCITY, frequencyOf, midiOf } from "./theory.js";

function articulationGate(event) {
  const marks = event.articulations || [];
  if (marks.includes("av")) return { gate: 0.22, gain: 1 };
  if (marks.includes("a.")) return { gate: 0.38, gain: 1 };
  if (marks.includes("a^")) return { gate: 0.45, gain: 1.28 };
  if (marks.includes("a>")) return { gate: 0.7, gain: 1.22 };
  if (marks.includes("a-")) return { gate: 1, gain: 1 };
  if (event.slur) return { gate: 0.98, gain: 1 };
  return { gate: 0.86, gain: 1 };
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
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), when + attack);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak * hold), when + Math.max(attack + 0.02, release * 0.45));
  gain.gain.exponentialRampToValueAtTime(0.0001, when + release);
}

function tone(ctx, dest, freq, when, duration, peak, instrument) {
  const master = ctx.createGain();
  master.connect(dest);
  const stop = when + duration + 0.25;
  const partials = {
    piano: [[1, 1], [2, 0.35], [3, 0.16], [4, 0.08], [6, 0.04]],
    violin: [[1, 0.7], [2, 0.45], [3, 0.2], [4, 0.08]],
    flute: [[1, 0.85], [2, 0.12], [3, 0.04]],
    guitar: [[1, 0.9], [2, 0.28], [3, 0.12]],
    organ: [[1, 0.55], [2, 0.35], [3, 0.22], [4, 0.12]],
    voice: [[1, 0.7], [2, 0.22], [3, 0.12]],
  }[instrument] || [[1, 1], [2, 0.2]];
  const attack = instrument === "flute" || instrument === "violin" ? 0.08 : instrument === "organ" ? 0.03 : 0.012;
  const hold = instrument === "organ" ? 0.9 : instrument === "piano" || instrument === "guitar" ? 0.25 : 0.65;
  for (const [ratio, amount] of partials) {
    const osc = ctx.createOscillator();
    osc.type = instrument === "violin" ? "sawtooth" : "sine";
    osc.frequency.value = freq * ratio;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = instrument === "voice" ? 1400 : 4200;
    const gain = ctx.createGain();
    env(gain, when, peak * amount * 0.22, attack, hold, duration);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    if (instrument === "violin" || instrument === "voice") {
      const lfo = ctx.createOscillator();
      const depth = ctx.createGain();
      lfo.frequency.value = instrument === "voice" ? 4.8 : 5.4;
      depth.gain.value = instrument === "voice" ? 6 : 9;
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
      const velocity = Math.min(1, (DYNAMIC_VELOCITY[item.dynamic] || 0.68) + (item.boost || 0));
      const peak = velocity * gate.gain;
      for (const pitch of item.event.pitches) {
        const midi = midiOf(pitch, this.score.keySignature);
        const freq = frequencyOf(midi);
        const instrument = item.instrument || this.score.instrument;
        if (item.clef === "percussion" || instrument === "percussion") noise(context, this.master, when, seconds * gate.gate, peak, 180 + midi * 8);
        else scheduleOrnament(context, this.master, item, when, seconds * gate.gate * fermata, freq, peak, instrument, this.score);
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
