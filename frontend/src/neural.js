/** Voix neuronales : le texte est dit, puis placé sur la note écrite. */

export function neuralVoiceFor(singerId) {
  return singerId === "tenor" || singerId === "bass" ? "homme" : "femme";
}

function pitchIn(samples, sampleRate, start, size) {
  const minLag = Math.max(2, Math.floor(sampleRate / 400));
  const maxLag = Math.min(size - 2, Math.floor(sampleRate / 80));
  let best = 0;
  let lag = 0;
  const corr = new Float64Array(maxLag + 2);
  for (let step = minLag; step <= maxLag; step += 1) {
    let sum = 0;
    let left = 0;
    let right = 0;
    for (let index = 0; index < size - step; index += 1) {
      const a = samples[start + index];
      const b = samples[start + index + step];
      sum += a * b;
      left += a * a;
      right += b * b;
    }
    const norm = Math.sqrt(left * right) || 1;
    corr[step] = sum / norm;
    if (corr[step] > best) {
      best = corr[step];
      lag = step;
    }
  }
  if (!lag || best < 0.3) return 0;
  const before = corr[lag - 1] || best;
  const after = corr[lag + 1] || best;
  const denom = before - 2 * best + after;
  const shift = denom ? (before - after) / (2 * denom) : 0;
  return sampleRate / (lag + Math.max(-1, Math.min(1, shift)));
}

export function estimatePitch(samples, sampleRate) {
  if (!samples?.length || !(sampleRate > 0)) return 0;
  const size = Math.min(2048, samples.length);
  if (size < 512) return 0;
  let loudest = 0;
  let start = 0;
  const hop = Math.max(1, Math.floor(size / 4));
  for (let at = 0; at + size <= samples.length; at += hop) {
    let energy = 0;
    for (let index = 0; index < size; index += 1) energy += samples[at + index] * samples[at + index];
    if (energy > loudest) {
      loudest = energy;
      start = at;
    }
  }
  if (start + size > samples.length) start = Math.max(0, samples.length - size);
  return pitchIn(samples, sampleRate, start, size);
}

function rmsOf(samples, start, length) {
  const from = Math.max(0, start);
  const end = Math.min(samples.length, from + Math.max(1, length));
  let sum = 0;
  for (let index = from; index < end; index += 1) sum += samples[index] * samples[index];
  return Math.sqrt(sum / Math.max(1, end - from));
}

function trimSpeech(samples, sampleRate) {
  const window = Math.max(1, Math.floor(sampleRate * 0.01));
  let peak = 0;
  for (let at = 0; at + window <= samples.length; at += window) peak = Math.max(peak, rmsOf(samples, at, window));
  if (peak < 0.01) return Float32Array.from(samples);
  const gate = Math.max(0.018, peak * 0.16);
  let start = 0;
  let end = samples.length;
  for (let at = 0; at + window <= samples.length; at += window) {
    if (rmsOf(samples, at, window) >= gate) {
      start = at;
      break;
    }
  }
  for (let at = samples.length - window; at >= 0; at -= window) {
    if (rmsOf(samples, at, window) >= gate) {
      end = Math.min(samples.length, at + window);
      break;
    }
  }
  start = Math.max(0, start - Math.floor(sampleRate * 0.028));
  end = Math.min(samples.length, end + Math.floor(sampleRate * 0.008));
  return Float32Array.from(samples.subarray(start, Math.max(start + 1, end)));
}

function marksOf(samples, sampleRate, hz) {
  const period = Math.max(8, Math.round(sampleRate / hz));
  const marks = [];
  let start = Math.floor(period / 2);
  let best = -1;
  const lead = Math.min(samples.length - 2, period * 2);
  for (let index = 1; index < lead; index += 1) {
    if (samples[index] > best && samples[index] >= samples[index - 1] && samples[index] >= samples[index + 1]) {
      best = samples[index];
      start = index;
    }
  }
  marks.push(Math.max(1, start));
  while (marks[marks.length - 1] + Math.floor(period * 0.6) < samples.length - 2) {
    const previous = marks[marks.length - 1];
    const expected = previous + period;
    const radius = Math.max(2, Math.floor(period * 0.28));
    let chosen = Math.min(samples.length - 2, expected);
    let bestScore = -Infinity;
    const from = Math.max(previous + Math.floor(period * 0.55), expected - radius);
    const to = Math.min(samples.length - 2, expected + radius);
    for (let candidate = from; candidate <= to; candidate += 1) {
      let corr = 0;
      let energy = 0;
      const width = Math.min(period, previous, samples.length - candidate);
      const half = Math.floor(width / 2);
      for (let index = 0; index < width; index += 1) {
        const left = samples[previous - half + index] || 0;
        const right = samples[candidate - half + index] || 0;
        corr += left * right;
        energy += right * right;
      }
      const score = corr / Math.sqrt(energy || 1);
      if (score > bestScore) {
        bestScore = score;
        chosen = candidate;
      }
    }
    marks.push(chosen);
  }
  return { marks, period };
}

function psolaShift(samples, sampleRate, targetHz) {
  const heard = estimatePitch(samples, sampleRate);
  if (!heard || !targetHz || Math.abs(targetHz - heard) / heard < 0.015) return Float32Array.from(samples);
  const { marks, period } = marksOf(samples, sampleRate, heard);
  if (marks.length < 3) return Float32Array.from(samples);
  const out = new Float32Array(samples.length);
  const weight = new Float32Array(samples.length);
  const targetPeriod = sampleRate / targetHz;
  let synth = marks[0];
  while (synth < samples.length + period) {
    let nearest = 0;
    let distance = Infinity;
    for (let index = 0; index < marks.length; index += 1) {
      const gap = Math.abs(marks[index] - synth);
      if (gap < distance) {
        distance = gap;
        nearest = index;
      }
    }
    const center = marks[nearest];
    for (let offset = -period; offset <= period; offset += 1) {
      const source = center + offset;
      const dest = Math.round(synth) + offset;
      if (source < 0 || source >= samples.length || dest < 0 || dest >= out.length) continue;
      const window = 0.5 + 0.5 * Math.cos((Math.PI * offset) / period);
      out[dest] += samples[source] * window;
      weight[dest] += window;
    }
    synth += targetPeriod;
  }
  for (let index = 0; index < out.length; index += 1) {
    out[index] = weight[index] > 1e-3 ? out[index] / weight[index] : samples[index] * 0.2;
  }
  return out;
}

function vowelGrain(samples, sampleRate, targetHz) {
  const period = Math.max(8, Math.round(sampleRate / Math.max(80, targetHz || 200)));
  const grainLen = Math.min(samples.length - 1, period * 6);
  const hop = Math.max(1, Math.floor(sampleRate * 0.01));
  let peak = 0;
  let peakAt = 0;
  for (let at = 0; at + hop < samples.length; at += hop) {
    const level = rmsOf(samples, at, hop);
    if (level > peak) {
      peak = level;
      peakAt = at;
    }
  }
  let grainAt = Math.max(0, Math.min(samples.length - grainLen, peakAt - period));
  let best = -1;
  const from = Math.max(0, peakAt - period * 8);
  const to = Math.max(from, samples.length - grainLen);
  for (let at = from; at <= to; at += period) {
    const left = rmsOf(samples, at, Math.floor(grainLen / 2));
    const right = rmsOf(samples, at + Math.floor(grainLen / 2), Math.floor(grainLen / 2));
    const steady = Math.min(left, right) / (Math.max(left, right) || 1);
    const score = Math.min(left, right) * steady;
    if (score > best) {
      best = score;
      grainAt = at;
    }
  }
  const marks = marksOf(samples, sampleRate, targetHz || estimatePitch(samples, sampleRate) || 200).marks;
  let snap = grainAt;
  let distance = Infinity;
  for (const mark of marks) {
    const gap = Math.abs(mark - grainAt);
    if (gap < distance) {
      distance = gap;
      snap = mark;
    }
  }
  grainAt = Math.max(0, Math.min(samples.length - grainLen, snap));
  return { grainAt, grainLen, period, peak, peakAt };
}

function holdNote(pitched, frames, sampleRate, targetHz) {
  const out = new Float32Array(frames);
  if (pitched.length >= frames) {
    const tail = Math.min(Math.floor(sampleRate * 0.04), Math.floor(frames * 0.28));
    out.set(pitched.subarray(0, frames - tail));
    const fade = Math.min(Math.floor(sampleRate * 0.012), tail);
    for (let index = 0; index < tail; index += 1) {
      const sample = pitched[pitched.length - tail + index] || 0;
      const dest = frames - tail + index;
      if (index < fade) out[dest] = out[dest] * (1 - index / fade) + sample * (index / fade);
      else out[dest] = sample;
    }
    return out;
  }
  const grain = vowelGrain(pitched, sampleRate, targetHz);
  const codaLen = Math.min(Math.floor(sampleRate * 0.042), Math.floor(pitched.length * 0.18), Math.floor(frames * 0.2));
  const codaLevel = rmsOf(pitched, pitched.length - codaLen, codaLen);
  const grainLevel = rmsOf(pitched, grain.grainAt, grain.grainLen);
  const codaTail = rmsOf(pitched, pitched.length - Math.floor(sampleRate * 0.012), Math.floor(sampleRate * 0.012));
  const keepCoda = codaLen > 8 && codaLevel > grainLevel * 0.45 && codaTail > grainLevel * 0.28;
  let bodyEnd = pitched.length;
  const hop = Math.max(1, Math.floor(sampleRate * 0.01));
  for (let at = grain.peakAt; at + hop < pitched.length - codaLen; at += hop) {
    if (rmsOf(pitched, at, hop) < grain.peak * 0.42) {
      bodyEnd = Math.max(grain.grainAt + grain.grainLen, at);
      break;
    }
  }
  bodyEnd = Math.min(pitched.length - Math.floor(codaLen / 2), Math.max(bodyEnd, grain.grainAt + Math.floor(grain.grainLen / 2)));
  out.set(pitched.subarray(0, Math.min(bodyEnd, frames)));
  const fade = Math.max(8, grain.period);
  let at = Math.max(0, Math.min(bodyEnd, frames) - fade);
  const stop = Math.max(at + 1, keepCoda ? frames - codaLen : frames);
  while (at < stop) {
    for (let index = 0; index < grain.grainLen; index += 1) {
      const dest = at + index;
      if (dest >= stop) break;
      const sample = pitched[grain.grainAt + index] || 0;
      if (index < fade) out[dest] = out[dest] * (1 - index / fade) + sample * (index / fade);
      else out[dest] = sample;
    }
    at += Math.max(1, grain.grainLen - fade);
  }
  if (keepCoda && frames > codaLen) {
    for (let index = 0; index < codaLen; index += 1) {
      const sample = pitched[pitched.length - codaLen + index] || 0;
      const dest = frames - codaLen + index;
      const mix = Math.min(1, index / fade);
      out[dest] = out[dest] * (1 - mix) + sample * mix;
    }
  }
  return out;
}

/** Place une syllabe dite sur la hauteur et la durée de la note, en tenant la voyelle. */
export function fitVoice(samples, sampleRate, targetHz, durationSec) {
  const source = samples instanceof Float32Array ? samples : Float32Array.from(samples || []);
  const frames = Math.max(1, Math.round(Math.max(0.05, durationSec) * sampleRate));
  if (!source.length || !(sampleRate > 0)) return new Float32Array(frames);
  const speech = trimSpeech(source, sampleRate);
  const heard = estimatePitch(speech, sampleRate) || estimatePitch(source, sampleRate) || 180;
  const goal = targetHz || heard;
  let pitched = psolaShift(speech, sampleRate, goal);
  const sung = estimatePitch(pitched, sampleRate);
  if (sung && goal && Math.abs(sung - goal) / goal > 0.04) pitched = psolaShift(pitched, sampleRate, goal);
  const fitted = holdNote(pitched, frames, sampleRate, goal);
  let peak = 0;
  for (const value of fitted) peak = Math.max(peak, Math.abs(value));
  if (peak > 0.98) {
    const scale = 0.98 / peak;
    for (let index = 0; index < fitted.length; index += 1) fitted[index] *= scale;
  }
  return fitted;
}

export async function loadNeuralVoices() {
  try {
    const response = await fetch("/api/voice", { credentials: "same-origin" });
    if (!response.ok) return { available: false, voices: [] };
    return await response.json();
  } catch {
    return { available: false, voices: [] };
  }
}

export async function fetchNeuralClip(text, voice) {
  const response = await fetch("/api/voice", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, voice }),
  });
  if (!response.ok) return null;
  return response.arrayBuffer();
}
