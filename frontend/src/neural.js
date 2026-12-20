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
  if (best >= 0.3) {
    for (let step = minLag + 1; step < maxLag; step += 1) {
      if (corr[step] >= best * 0.92 && corr[step] >= corr[step - 1] && corr[step] >= corr[step + 1]) {
        lag = step;
        best = corr[step];
        break;
      }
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

function voicedStart(samples, sampleRate) {
  const window = Math.max(256, Math.floor(sampleRate * 0.03));
  const hop = Math.max(1, Math.floor(sampleRate * 0.008));
  for (let at = 0; at + window < samples.length; at += hop) {
    if (rmsOf(samples, at, window) < 0.025) continue;
    if (pitchIn(samples, sampleRate, at, window) > 70) return at;
  }
  return 0;
}

function joinOnset(prefix, voiced) {
  if (!prefix.length) return voiced;
  const fade = Math.min(Math.floor(prefix.length / 3), Math.floor(voiced.length / 4), 180);
  const out = new Float32Array(prefix.length + voiced.length - fade);
  out.set(prefix, 0);
  for (let index = 0; index < voiced.length; index += 1) {
    const dest = prefix.length - fade + index;
    if (dest < 0 || dest >= out.length) continue;
    if (index < fade && dest < prefix.length) {
      const mix = index / fade;
      out[dest] = out[dest] * (1 - mix) + voiced[index] * mix;
    } else out[dest] = voiced[index];
  }
  return out;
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

function renderEpochs(samples, marks, period, sequence, synthPeriod, frames) {
  const out = new Float32Array(frames);
  const weight = new Float32Array(frames);
  const radius = Math.max(8, period);
  sequence.forEach((markIndex, step) => {
    const center = marks[Math.max(0, Math.min(marks.length - 1, markIndex))];
    const synth = step * synthPeriod;
    for (let offset = -radius; offset <= radius; offset += 1) {
      const source = center + offset;
      const dest = Math.round(synth) + offset;
      if (source < 0 || source >= samples.length || dest < 0 || dest >= frames) continue;
      const window = 0.5 + 0.5 * Math.cos((Math.PI * offset) / radius);
      out[dest] += samples[source] * window;
      weight[dest] += window;
    }
  });
  for (let index = 0; index < frames; index += 1) {
    if (weight[index] > 1e-3) out[index] /= weight[index];
  }
  return out;
}

function lowpass(samples, sampleRate, cutoff) {
  const freq = Math.min(cutoff, sampleRate * 0.45);
  const w0 = (2 * Math.PI * freq) / sampleRate;
  const cos = Math.cos(w0);
  const sin = Math.sin(w0);
  const alpha = sin / (2 * 0.707);
  const b0 = (1 - cos) / 2;
  const b1 = 1 - cos;
  const b2 = (1 - cos) / 2;
  const a0 = 1 + alpha;
  const a1 = -2 * cos;
  const a2 = 1 - alpha;
  const out = new Float32Array(samples.length);
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let index = 0; index < samples.length; index += 1) {
    const x0 = samples[index] || 0;
    const y0 = (b0 / a0) * x0 + (b1 / a0) * x1 + (b2 / a0) * x2 - (a1 / a0) * y1 - (a2 / a0) * y2;
    out[index] = y0;
    x2 = x1;
    x1 = x0;
    y2 = y1;
    y1 = y0;
  }
  return out;
}

function vibrato(samples, sampleRate, startAt) {
  const out = new Float32Array(samples.length);
  const depth = sampleRate * 0.00045;
  for (let index = 0; index < samples.length; index += 1) {
    const time = index / sampleRate;
    const rise = time <= startAt ? 0 : Math.min(1, (time - startAt) / 0.12);
    const delay = rise * depth * Math.sin(2 * Math.PI * 5.2 * time);
    const source = index - delay;
    const left = Math.floor(source);
    const frac = source - left;
    const a = samples[Math.max(0, Math.min(samples.length - 1, left))] || 0;
    const b = samples[Math.max(0, Math.min(samples.length - 1, left + 1))] || 0;
    out[index] = a + (b - a) * frac;
  }
  return out;
}

function loopVowel(vowel, count) {
  const sequence = [];
  if (!vowel.length) return sequence;
  while (sequence.length < count) sequence.push(vowel[sequence.length % vowel.length]);
  return sequence;
}

function holdNote(pitched, frames, sampleRate, targetHz) {
  const { marks, period } = marksOf(pitched, sampleRate, targetHz || 200);
  if (marks.length < 3) {
    const out = new Float32Array(frames);
    out.set(pitched.subarray(0, Math.min(frames, pitched.length)));
    return out;
  }
  const hop = Math.max(1, Math.floor(sampleRate * 0.01));
  let peak = 0;
  const bodyFrom = Math.min(pitched.length, Math.floor(sampleRate * 0.03));
  const bodyTo = Math.max(bodyFrom + hop, pitched.length - Math.floor(sampleRate * 0.02));
  for (let at = bodyFrom; at + hop < bodyTo; at += hop) peak = Math.max(peak, rmsOf(pitched, at, hop));
  if (peak < 0.01) {
    for (let at = 0; at + hop < pitched.length; at += hop) peak = Math.max(peak, rmsOf(pitched, at, hop));
  }
  const loud = [];
  marks.forEach((mark, index) => {
    if (rmsOf(pitched, mark - period, period * 2) > peak * 0.68) loud.push(index);
  });
  let firstVowel = loud[0] ?? Math.min(1, marks.length - 1);
  let lastVowel = firstVowel;
  let runStart = firstVowel;
  let runEnd = firstVowel;
  let bestScore = -Infinity;
  const consider = () => {
    const length = runEnd - runStart;
    if (length < 2) return;
    const levels = [];
    for (let index = runStart; index <= runEnd; index += 1) levels.push(rmsOf(pitched, marks[index] - period, period * 2));
    const mean = levels.reduce((sum, level) => sum + level, 0) / levels.length;
    const variance = levels.reduce((sum, level) => sum + (level - mean) ** 2, 0) / levels.length;
    const score = mean - Math.sqrt(variance) * 1.4 + length * 0.002;
    if (score > bestScore) {
      bestScore = score;
      firstVowel = runStart;
      lastVowel = runEnd;
    }
  };
  for (let index = 1; index <= loud.length; index += 1) {
    const contiguous = index < loud.length && loud[index] === loud[index - 1] + 1;
    if (contiguous) {
      runEnd = loud[index];
      continue;
    }
    consider();
    if (index < loud.length) {
      runStart = loud[index];
      runEnd = loud[index];
    }
  }
  if (lastVowel - firstVowel > 8) {
    const inset = Math.floor((lastVowel - firstVowel) * 0.18);
    firstVowel += inset;
    lastVowel -= inset;
  }
  const vowel = [];
  for (let index = firstVowel; index <= lastVowel; index += 1) vowel.push(index);
  if (!vowel.length) vowel.push(firstVowel);
  const vowelStart = Math.max(0, (marks[firstVowel] || 0) - period);
  const vowelStop = Math.min(pitched.length, (marks[lastVowel] || pitched.length) + period);
  const vowelLevel = rmsOf(pitched, vowelStart, Math.max(1, vowelStop - vowelStart)) || 0.1;
  const synthPeriod = sampleRate / Math.max(80, targetHz || 200);
  const vowelEnd = Math.min(pitched.length, (marks[lastVowel] || pitched.length) + period);
  const out = new Float32Array(frames);
  if (pitched.length >= frames) {
    out.set(pitched.subarray(0, frames));
    return lowpass(out, sampleRate, 5600);
  }
  const body = Math.min(frames, Math.max(vowelEnd, Math.floor(sampleRate * 0.08)));
  const coda = pitched.subarray(Math.min(pitched.length, body));
  const codaFrames = Math.min(coda.length, Math.max(0, frames - body - Math.floor(sampleRate * 0.04)));
  out.set(pitched.subarray(0, body));
  const sustainFrames = Math.max(1, frames - body - codaFrames + Math.floor(synthPeriod * 3));
  const sustainCount = Math.max(2, Math.round(sustainFrames / synthPeriod));
  const sequence = loopVowel(vowel, sustainCount);
  const sustain = renderEpochs(pitched, marks, period, sequence, synthPeriod, sustainFrames);
  const heard = rmsOf(sustain, 0, sustain.length) || vowelLevel;
  const scale = Math.min(1.35, Math.max(0.75, vowelLevel / heard));
  for (let index = 0; index < sustain.length; index += 1) sustain[index] *= scale;
  const fade = Math.min(Math.floor(synthPeriod * 4), Math.floor(body / 2), sustain.length);
  for (let index = 0; index < sustain.length; index += 1) {
    const dest = body - fade + index;
    if (dest < 0 || dest >= frames - codaFrames) continue;
    if (index < fade) {
      const mix = index / fade;
      out[dest] = out[dest] * (1 - mix) + sustain[index] * mix;
    } else out[dest] = sustain[index];
  }
  if (codaFrames > 0) {
    const codaAt = frames - codaFrames;
    const codaFade = Math.min(Math.floor(synthPeriod * 6), Math.floor(codaFrames / 2), codaAt);
    for (let index = 0; index < codaFrames; index += 1) {
      const dest = codaAt + index;
      if (index < codaFade) {
        const mix = index / codaFade;
        out[dest] = out[dest] * (1 - mix) + coda[index] * mix;
      } else out[dest] = coda[index];
    }
  }
  const sung = frames > sampleRate * 0.28 ? vibrato(out, sampleRate, Math.max(0.16, body / sampleRate)) : out;
  return lowpass(sung, sampleRate, 5600);
}

/** Place une syllabe dite sur la hauteur et la durée de la note, en tenant la voyelle. */
export function fitVoice(samples, sampleRate, targetHz, durationSec) {
  const source = samples instanceof Float32Array ? samples : Float32Array.from(samples || []);
  const frames = Math.max(1, Math.round(Math.max(0.05, durationSec) * sampleRate));
  if (!source.length || !(sampleRate > 0)) return new Float32Array(frames);
  const speech = trimSpeech(source, sampleRate);
  const onset = voicedStart(speech, sampleRate);
  const lead = Math.max(0, onset - Math.floor(sampleRate * 0.012));
  const prefix = speech.subarray(0, lead);
  const voiced = lead > 0 ? speech.subarray(lead) : speech;
  const heard = estimatePitch(voiced, sampleRate) || estimatePitch(speech, sampleRate) || 180;
  const goal = targetHz || heard;
  let shifted = psolaShift(voiced, sampleRate, goal);
  const sung = estimatePitch(shifted, sampleRate);
  if (sung && goal && Math.abs(sung - goal) / goal > 0.04) shifted = psolaShift(shifted, sampleRate, goal);
  const pitched = joinOnset(prefix, shifted);
  const fitted = holdNote(pitched, frames, sampleRate, goal);
  const fadeIn = Math.min(Math.floor(sampleRate * 0.004), Math.floor(fitted.length / 10));
  const fadeOut = Math.min(Math.floor(sampleRate * 0.004), Math.floor(fitted.length / 10));
  for (let index = 0; index < fadeIn; index += 1) fitted[index] *= index / fadeIn;
  for (let index = 0; index < fadeOut; index += 1) fitted[fitted.length - 1 - index] *= index / fadeOut;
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
