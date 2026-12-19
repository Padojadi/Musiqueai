import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { cleanSpeech, createVoiceService } from "./voice.js";
import { start } from "./server.js";

test("le texte chanté est borné et une voix absente reste fermée", async () => {
  assert.equal(cleanSpeech("  Au   clair\n"), "Au clair");
  assert.equal(cleanSpeech("a".repeat(100)).length, 80);
  const service = createVoiceService({ piper: "", voices: "", cache: "" });
  assert.equal(service.ready(), false);
  await assert.rejects(() => service.render("femme", "clair"), /indisponibles/);
});

test("une syllabe déjà dite revient du cache", async () => {
  const folder = mkdtempSync(join(tmpdir(), "lutrin-voice-"));
  const { writeFileSync } = await import("node:fs");
  writeFileSync(join(folder, "fr_FR-siwis-medium.onnx"), "model");
  writeFileSync(join(folder, "fr_FR-tom-medium.onnx"), "model");
  let calls = 0;
  const wav = Buffer.alloc(48);
  wav.write("RIFF");
  const service = createVoiceService({
    piper: "/bin/true",
    voices: folder,
    cache: folder,
    speak: async () => {
      calls += 1;
      return wav;
    },
  });
  assert.equal(service.ready(), true);
  const first = await service.render("femme", "clair");
  const second = await service.render("femme", "clair");
  assert.equal(calls, 1);
  assert.equal(first.subarray(0, 4).toString(), "RIFF");
  assert.equal(second.subarray(0, 4).toString(), "RIFF");
});

test("les voix neuronales demandent une session", async () => {
  process.env.LUTRIN_DATA = mkdtempSync(join(tmpdir(), "lutrin-voice-http-"));
  process.env.LUTRIN_ADMIN_PASSWORD = "admin-passe";
  delete process.env.LUTRIN_PIPER;
  delete process.env.LUTRIN_PIPER_VOICES;
  const server = await start(0);
  const port = server.address().port;
  const locked = await fetch(`http://127.0.0.1:${port}/api/voice`);
  assert.equal(locked.status, 401);
  const login = await fetch(`http://127.0.0.1:${port}/api/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "admin", password: "admin-passe" }),
  });
  const cookie = login.headers.get("set-cookie").split(";")[0];
  const listed = await fetch(`http://127.0.0.1:${port}/api/voice`, { headers: { Cookie: cookie } });
  assert.equal(listed.status, 200);
  assert.equal((await listed.json()).available, false);
  const refused = await fetch(`http://127.0.0.1:${port}/api/voice`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ text: "clair", voice: "femme" }),
  });
  assert.equal(refused.status, 503);
  server.close();
});
