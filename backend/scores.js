import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const MAX_SCORES = 30;

function safeId(value) {
  const id = String(value || "");
  return /^[A-Za-z0-9_-]{1,64}$/.test(id) ? id : "";
}

function readScore(file) {
  try {
    const score = JSON.parse(readFileSync(file, "utf8"));
    if (!score || !Array.isArray(score.staves) || !score.staves.length || !Array.isArray(score.measures)) return null;
    if (!safeId(score.id)) return null;
    return score;
  } catch {
    return null;
  }
}

function summary(score) {
  return {
    id: score.id,
    title: String(score.title || "Sans titre").slice(0, 120),
    composer: String(score.composer || "").slice(0, 120),
    updated: Number(score.updated) || 0,
  };
}

export function createLibrary(directory) {
  const root = join(directory, "scores");
  mkdirSync(root, { recursive: true, mode: 0o700 });

  function folder(userId) {
    const id = safeId(userId);
    if (!id) return "";
    const dir = join(root, id);
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    return dir;
  }

  function files(userId) {
    const dir = folder(userId);
    if (!dir) return [];
    return readdirSync(dir)
      .filter((name) => name.endsWith(".json"))
      .map((name) => readScore(join(dir, name)))
      .filter(Boolean)
      .sort((a, b) => (Number(b.updated) || 0) - (Number(a.updated) || 0));
  }

  return {
    list(userId) {
      return files(userId).map(summary);
    },
    read(userId, scoreId) {
      const dir = folder(userId);
      const id = safeId(scoreId);
      if (!dir || !id) return null;
      return readScore(join(dir, `${id}.json`));
    },
    save(userId, scores) {
      const dir = folder(userId);
      if (!dir) return { ok: false, error: "Compte illisible." };
      const incoming = Array.isArray(scores) ? scores : [];
      let saved = 0;
      for (const score of incoming) {
        if (!score || !Array.isArray(score.staves) || !score.staves.length || !Array.isArray(score.measures)) continue;
        const id = safeId(score.id);
        if (!id) continue;
        const stored = { ...score, id, updated: Number(score.updated) || Date.now() };
        const temporary = join(dir, `${id}.${process.pid}.tmp`);
        writeFileSync(temporary, JSON.stringify(stored), { mode: 0o600 });
        renameSync(temporary, join(dir, `${id}.json`));
        saved += 1;
      }
      const kept = files(userId).slice(0, MAX_SCORES);
      const keep = new Set(kept.map((score) => score.id));
      for (const name of readdirSync(dir)) {
        const id = name.replace(/\.json$/, "");
        if (name.endsWith(".json") && !keep.has(id)) rmSync(join(dir, name), { force: true });
      }
      if (!saved) return { ok: false, error: "Aucune partition à sauvegarder." };
      return { ok: true, saved: Math.min(saved, MAX_SCORES) };
    },
  };
}
