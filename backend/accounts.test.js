import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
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
  const check = await fetch(`${base}/auth/check`, { headers: { Cookie: session } });
  assert.equal(check.status, 204);
  server.close();
});
