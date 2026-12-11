import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createStore } from "./accounts.js";
import { start } from "./server.js";

function store() {
  return createStore(mkdtempSync(join(tmpdir(), "lutrin-")), { adminPassword: "admin-passe" });
}

test("l'admin se connecte et un utilisateur inactif non", () => {
  const accounts = store();
  assert.equal(accounts.login("admin", "mauvais"), null);
  const session = accounts.login("admin", "admin-passe");
  assert.equal(session.user.role, "admin");
  assert.ok(session.user.modules.includes("utilisateurs"));
  assert.ok(session.user.modules.includes("groupes"));
  const created = accounts.createUser({ username: "lea", name: "Léa", password: "chanteuse", active: false, groupIds: ["musiciens"] });
  assert.equal(created.ok, true);
  assert.equal(accounts.login("lea", "chanteuse"), null);
  accounts.updateUser(created.user.id, { active: true }, "admin");
  assert.equal(accounts.login("lea", "chanteuse").user.modules.includes("ecrire"), true);
  assert.equal(accounts.login("lea", "chanteuse").user.modules.includes("harmoniser"), true);
  assert.equal(accounts.login("lea", "chanteuse").user.modules.includes("utilisateurs"), false);
});

test("l'admin ne se supprime pas et un groupe limite les fonctions", () => {
  const accounts = store();
  assert.match(accounts.deleteUser("admin", "admin").error, /admin/);
  assert.match(accounts.updateUser("admin", { active: false }, "admin").error, /actif/);
  const group = accounts.createGroup({ name: "Écoute", modules: ["ecouter", "inconnu"] });
  const user = accounts.createUser({ username: "paul", password: "pianiste", groupIds: [group.group.id] });
  assert.deepEqual(accounts.login("paul", "pianiste").user.modules, ["ecouter"]);
  accounts.deleteGroup(group.group.id);
  assert.deepEqual(accounts.session(accounts.login("paul", "pianiste").token).modules, []);
  assert.equal(user.ok, true);
});

test("un groupe de musiciens déjà créé reçoit l'harmonisation une seule fois", () => {
  const dir = mkdtempSync(join(tmpdir(), "lutrin-"));
  createStore(dir, { adminPassword: "admin-passe" });
  const file = join(dir, "accounts.json");
  const data = JSON.parse(readFileSync(file, "utf8"));
  const group = data.groups.find((item) => item.id === "musiciens");
  group.modules = group.modules.filter((id) => id !== "harmoniser");
  delete data.grantedHarmony;
  writeFileSync(file, JSON.stringify(data));
  const reopened = createStore(dir, { adminPassword: "admin-passe" });
  const created = reopened.createUser({ username: "lea", name: "Léa", password: "chanteuse", groupIds: ["musiciens"] });
  assert.equal(reopened.login("lea", "chanteuse").user.modules.includes("harmoniser"), true);
  const saved = JSON.parse(readFileSync(file, "utf8"));
  const musicians = saved.groups.find((item) => item.id === "musiciens");
  musicians.modules = musicians.modules.filter((id) => id !== "harmoniser");
  writeFileSync(file, JSON.stringify(saved));
  const kept = createStore(dir, { adminPassword: "admin-passe" });
  assert.equal(kept.login("lea", "chanteuse").user.modules.includes("harmoniser"), false);
  assert.equal(created.ok, true);
});

test("la page et l'éditeur exigent le cookie", async () => {
  process.env.LUTRIN_DATA = mkdtempSync(join(tmpdir(), "lutrin-http-"));
  process.env.LUTRIN_ADMIN_PASSWORD = "admin-passe";
  process.env.LUTRIN_STATIC = new URL("../frontend", import.meta.url).pathname;
  const server = await start(0);
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}`;
  const gate = await fetch(`${base}/connexion`);
  assert.equal(gate.status, 200);
  assert.match(await gate.text(), /Mot de passe/);
  const lockedHome = await fetch(base);
  assert.equal(lockedHome.status, 401);
  const locked = await fetch(`${base}/ecrire/`);
  assert.equal(locked.status, 401);
  const refused = await fetch(`${base}/api/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "admin", password: "non" }),
  });
  assert.equal(refused.status, 401);
  const accepted = await fetch(`${base}/api/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "admin", password: "admin-passe" }),
  });
  const cookie = accepted.headers.get("set-cookie");
  assert.equal(accepted.status, 200);
  const session = cookie.split(";")[0];
  const home = await fetch(base, { headers: { Cookie: session } });
  assert.equal(home.status, 200);
  assert.match(await home.text(), /chœur et instruments/);
  const editor = await fetch(`${base}/ecrire/`, { headers: { Cookie: session } });
  assert.equal(editor.status, 200);
  assert.match(await editor.text(), /Écrire une partition/);
  const assets = await fetch(`${base}/assets/index-legato.js`, { headers: { Cookie: session } });
  assert.equal(assets.status, 200);
  assert.match(assets.headers.get("content-type") || "", /javascript/);
  const lockedAssets = await fetch(`${base}/assets/index-legato.js`);
  assert.equal(lockedAssets.status, 401);
  const tools = await fetch(`${base}/outils/`, { headers: { Cookie: session } });
  assert.equal(tools.status, 200);
  assert.match(await tools.text(), /Outils/);
  const check = await fetch(`${base}/auth/check`, { headers: { Cookie: session } });
  assert.equal(check.status, 204);
  const lockedScores = await fetch(`${base}/api/scores`);
  assert.equal(lockedScores.status, 401);
  const saved = await fetch(`${base}/api/scores`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: session },
    body: JSON.stringify({
      scores: [{ id: "chant-1", title: "Chant du soir", staves: [{ id: "s1", name: "Mélodie" }], measures: [], updated: 5 }],
    }),
  });
  assert.equal(saved.status, 200);
  assert.equal((await saved.json()).saved, 1);
  const list = await fetch(`${base}/api/scores`, { headers: { Cookie: session } });
  assert.equal((await list.json()).scores[0].title, "Chant du soir");
  const one = await fetch(`${base}/api/scores/chant-1`, { headers: { Cookie: session } });
  assert.equal((await one.json()).score.title, "Chant du soir");
  const created = await fetch(`${base}/api/users`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: session },
    body: JSON.stringify({ username: "lea", name: "Léa", password: "chanteuse", groupIds: ["musiciens"] }),
  });
  assert.equal(created.status, 200);
  const lea = await fetch(`${base}/api/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "lea", password: "chanteuse" }),
  });
  const leaCookie = lea.headers.get("set-cookie").split(";")[0];
  const bulky = "la".repeat(850_000);
  const large = await fetch(`${base}/api/scores`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: session },
    body: JSON.stringify({
      scores: [{
        id: "chant-long",
        title: "Chant long",
        staves: [{ id: "s1", name: "Mélodie" }],
        measures: [],
        note: bulky,
        updated: 6,
      }],
    }),
  });
  assert.equal(large.status, 200);
  assert.equal((await large.json()).saved, 1);
  const opened = await fetch(`${base}/api/scores/chant-long`, { headers: { Cookie: session } });
  assert.equal((await opened.json()).score.note, bulky);
  const hidden = await fetch(`${base}/api/scores/chant-1`, { headers: { Cookie: leaCookie } });
  assert.equal(hidden.status, 404);
  assert.equal((await (await fetch(`${base}/api/scores`, { headers: { Cookie: leaCookie } })).json()).scores.length, 0);
  server.close();
});
