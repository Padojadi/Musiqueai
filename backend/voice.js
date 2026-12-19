import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const NEURAL_VOICES = {
  femme: { id: "femme", label: "Femme", model: "fr_FR-siwis-medium.onnx" },
  homme: { id: "homme", label: "Homme", model: "fr_FR-tom-medium.onnx" },
};

const MAX_TEXT = 80;

export function voiceReady(env = process.env) {
  const piper = env.LUTRIN_PIPER || "";
  const folder = env.LUTRIN_PIPER_VOICES || "";
  if (!piper || !folder || !existsSync(piper)) return false;
  return Object.values(NEURAL_VOICES).every((voice) => existsSync(join(folder, voice.model)));
}

export function cleanSpeech(text) {
  return String(text || "")
    .replace(/[\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_TEXT);
}

export function createVoiceService({
  piper = process.env.LUTRIN_PIPER || "",
  voices = process.env.LUTRIN_PIPER_VOICES || "",
  cache = process.env.LUTRIN_VOICE_CACHE || "",
  speak = runPiper,
} = {}) {
  let active = 0;
  const waiting = [];
  const limit = 2;
  const ready = () => voiceReady({ LUTRIN_PIPER: piper, LUTRIN_PIPER_VOICES: voices });

  function acquire() {
    if (active < limit) {
      active += 1;
      return Promise.resolve();
    }
    return new Promise((resolve) => waiting.push(resolve));
  }

  function release() {
    const next = waiting.shift();
    if (next) next();
    else active = Math.max(0, active - 1);
  }

  function cachedPath(voice, text) {
    if (!cache) return "";
    const hash = createHash("sha256").update(`${voice}\n${text}`).digest("hex");
    return join(cache, `${hash}.wav`);
  }

  async function render(voiceId, text) {
    const voice = NEURAL_VOICES[voiceId];
    const speech = cleanSpeech(text);
    if (!voice || !speech) {
      const error = new Error("Texte ou voix invalide.");
      error.status = 400;
      throw error;
    }
    if (!ready()) {
      const error = new Error("Voix neuronales indisponibles.");
      error.status = 503;
      throw error;
    }
    const file = cachedPath(voice.id, speech);
    if (file && existsSync(file)) return readFileSync(file);
    await acquire();
    try {
      if (file && existsSync(file)) return readFileSync(file);
      const wav = await speak({
        piper,
        model: join(voices, voice.model),
        text: speech,
      });
      if (file) {
        mkdirSync(cache, { recursive: true, mode: 0o700 });
        writeFileSync(file, wav);
      }
      return wav;
    } finally {
      release();
    }
  }

  return {
    ready,
    list() {
      return {
        available: ready(),
        voices: Object.values(NEURAL_VOICES).map(({ id, label }) => ({ id, label })),
      };
    },
    render,
  };
}

function runPiper({ piper, model, text }) {
  return new Promise((resolve, reject) => {
    const child = spawn(piper, ["--model", model, "--output_file", "-"], {
      cwd: piper.replace(/\/[^/]+$/, "") || ".",
      stdio: ["pipe", "pipe", "pipe"],
    });
    const chunks = [];
    const errors = [];
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error("Voix trop lente."));
    }, 15000);
    child.stdout.on("data", (chunk) => chunks.push(chunk));
    child.stderr.on("data", (chunk) => errors.push(chunk));
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      const wav = Buffer.concat(chunks);
      if (code !== 0 || wav.length < 44 || wav.subarray(0, 4).toString() !== "RIFF") {
        reject(new Error(Buffer.concat(errors).toString("utf8") || "Voix indisponible."));
        return;
      }
      resolve(wav);
    });
    child.stdin.end(`${text}\n`);
  });
}
