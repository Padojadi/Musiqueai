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

function resample(samples, ratio) {
  const length = Math.max(1, Math.round(samples.length / ratio));
  const out = new Float32Array(length);
  for (let index = 0; index < length; index += 1) {
    const at = index * ratio;
    const left = Math.floor(at);
    const frac = at - left;
    const a = samples[Math.min(samples.length - 1, left)] || 0;
    const b = samples[Math.min(samples.length - 1, left + 1)] || 0;
    out[index] = a + (b - a) * frac;
  }
  return out;
}

function fft(real, imag, inverse) {
  const n = real.length;
  for (let i = 1, j = 0; i < n; i += 1) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [real[i], real[j]] = [real[j], real[i]];
      [imag[i], imag[j]] = [imag[j], imag[i]];
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const angle = ((inverse ? 2 : -2) * Math.PI) / size;
    const wReal = Math.cos(angle);
    const wImag = Math.sin(angle);
    for (let start = 0; start < n; start += size) {
      let curReal = 1;
      let curImag = 0;
      for (let offset = 0; offset < size / 2; offset += 1) {
        const even = start + offset;
        const odd = even + size / 2;
        const tReal = curReal * real[odd] - curImag * imag[odd];
        const tImag = curReal * imag[odd] + curImag * real[odd];
        real[odd] = real[even] - tReal;
        imag[odd] = imag[even] - tImag;
        real[even] += tReal;
        imag[even] += tImag;
        const nextReal = curReal * wReal - curImag * wImag;
        curImag = curReal * wImag + curImag * wReal;
        curReal = nextReal;
      }
    }
  }
  if (!inverse) return;
  for (let i = 0; i < n; i += 1) {
    real[i] /= n;
    imag[i] /= n;
  }
}

function wrapPhase(phase) {
  const tau = Math.PI * 2;
  return phase - tau * Math.round(phase / tau);
}

function stretch(samples, length) {
  const out = new Float32Array(length);
  if (!samples.length || length < 1) return out;
  if (samples.length === length) {
    out.set(samples);
    return out;
  }
  const size = 1024;
  const hop = 256;
  const stretchRatio = length / samples.length;
  const analysisHop = hop / stretchRatio;
  const window = Float32Array.from({ length: size }, (_, index) => 0.5 - 0.5 * Math.cos((2 * Math.PI * index) / size));
  const previous = new Float32Array(size);
  const sumPhase = new Float32Array(size);
  const norm = new Float32Array(length);
  const real = new Float32Array(size);
  const imag = new Float32Array(size);
  const frames = Math.ceil(length / hop) + 1;
  for (let frame = 0; frame < frames; frame += 1) {
    const inAt = frame * analysisHop;
    real.fill(0);
    imag.fill(0);
    for (let index = 0; index < size; index += 1) {
      const source = inAt + index;
      const left = Math.floor(source);
      const frac = source - left;
      const a = samples[Math.min(samples.length - 1, Math.max(0, left))] || 0;
      const b = samples[Math.min(samples.length - 1, Math.max(0, left + 1))] || 0;
      real[index] = (a + (b - a) * frac) * window[index];
    }
    fft(real, imag, false);
    for (let bin = 0; bin < size; bin += 1) {
      const magnitude = Math.hypot(real[bin], imag[bin]);
      const phase = Math.atan2(imag[bin], real[bin]);
      const freqBin = bin <= size / 2 ? bin : bin - size;
      const omega = (2 * Math.PI * freqBin) / size;
      const delta = wrapPhase(phase - previous[bin] - omega * analysisHop);
      previous[bin] = phase;
      sumPhase[bin] = frame === 0 ? phase : sumPhase[bin] + omega * hop + delta;
      real[bin] = magnitude * Math.cos(sumPhase[bin]);
      imag[bin] = magnitude * Math.sin(sumPhase[bin]);
    }
    fft(real, imag, true);
    const outAt = frame * hop;
    for (let index = 0; index < size && outAt + index < length; index += 1) {
      out[outAt + index] += real[index] * window[index];
      norm[outAt + index] += window[index] * window[index];
    }
  }
  for (let index = 0; index < length; index += 1) {
    if (norm[index] > 1e-6) out[index] /= norm[index];
  }
  return out;
}

/** Place une syllabe dite sur la hauteur et la durée de la note. */
export function fitVoice(samples, sampleRate, targetHz, durationSec) {
  const source = samples instanceof Float32Array ? samples : Float32Array.from(samples || []);
  const frames = Math.max(1, Math.round(Math.max(0.05, durationSec) * sampleRate));
  if (!source.length) return new Float32Array(frames);
  const heard = estimatePitch(source, sampleRate) || 180;
  const ratio = Math.min(3, Math.max(0.4, (targetHz || heard) / heard));
  const fitted = stretch(resample(source, ratio), frames);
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
