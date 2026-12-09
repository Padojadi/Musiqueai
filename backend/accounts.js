import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const MODULES = [
  { id: "ecrire", label: "Écrire la partition" },
  { id: "ecouter", label: "Écouter" },
  { id: "chanter", label: "Chanter" },
  { id: "paroles", label: "Paroles" },
  { id: "voix", label: "Portées et voix" },
  { id: "instruments", label: "Instruments" },
  { id: "harmoniser", label: "Harmonisation à 4 voix" },
  { id: "exporter", label: "Exporter" },
  { id: "importer", label: "Importer" },
  { id: "utilisateurs", label: "Gestion des utilisateurs" },
  { id: "groupes", label: "Groupes d'accès" },
];

const MODULE_IDS = new Set(MODULES.map((item) => item.id));
const MUSICIANS = MODULES.filter((item) => item.id !== "utilisateurs" && item.id !== "groupes").map((item) => item.id);
const SESSION_MS = 12 * 60 * 60 * 1000;
const SCRYPT = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export function createStore(directory, { adminPassword } = {}) {
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const file = join(directory, "accounts.json");
  let data = read(file);
  if (!data) {
    const password = String(adminPassword || "");
    if (password.length < 8) throw new Error("Mot de passe admin trop court.");
    data = {
      users: [userRecord({
        id: "admin",
        username: "admin",
        name: "Administrateur",
        role: "admin",
        active: true,
        password,
        groupIds: [],
      })],
      groups: [{
        id: "musiciens",
        name: "Musiciens",
        modules: MUSICIANS,
      }],
      sessions: [],
      grantedHarmony: true,
    };
    save(file, data);
  }
  if (data && !data.grantedHarmony) {
    const musicians = (data.groups || []).find((group) => group.id === "musiciens");
    if (musicians && Array.isArray(musicians.modules) && !musicians.modules.includes("harmoniser")) {
      musicians.modules.push("harmoniser");
    }
    data.grantedHarmony = true;
    save(file, data);
  }

  function commit() {
    data.sessions = data.sessions.filter((item) => item.expires > Date.now());
    save(file, data);
  }

  return {
    modules() {
      return MODULES.map((item) => ({ ...item }));
    },
    login(username, password) {
      const user = findByUsername(data, username);
      if (!user || !user.active || !checkPassword(password, user.password)) return null;
      const token = randomBytes(24).toString("hex");
      data.sessions.push({ token, userId: user.id, expires: Date.now() + SESSION_MS });
      commit();
      return { token, user: present(data, user) };
    },
    logout(token) {
      data.sessions = data.sessions.filter((item) => item.token !== token);
      commit();
    },
    session(token) {
      if (!token) return null;
      const found = data.sessions.find((item) => item.token === token && item.expires > Date.now());
      if (!found) return null;
      const user = data.users.find((item) => item.id === found.userId && item.active);
      return user ? present(data, user) : null;
    },
    listUsers() {
      return data.users.map((user) => present(data, user));
    },
    createUser(input) {
      const username = cleanUsername(input.username);
      if (!username) return fail("Indiquez un utilisateur.");
      if (username.toLowerCase() === "admin" || findByUsername(data, username)) return fail("Cet utilisateur existe déjà.");
      const password = String(input.password || "");
      if (password.length < 8 || password.length > 200) return fail("Le mot de passe doit contenir au moins 8 caractères.");
      const record = userRecord({
        id: `u${randomBytes(4).toString("hex")}`,
        username,
        name: cleanName(input.name, username),
        role: "user",
        active: input.active !== false,
        password,
        groupIds: knownGroups(data, input.groupIds),
      });
      data.users.push(record);
      commit();
      return { ok: true, user: present(data, record) };
    },
    updateUser(id, input, actorId) {
      const user = data.users.find((item) => item.id === id);
      if (!user) return fail("Utilisateur introuvable.");
      if (input.username !== undefined && user.role !== "admin") {
        const username = cleanUsername(input.username);
        if (!username) return fail("Indiquez un utilisateur.");
        const taken = findByUsername(data, username);
        if (taken && taken.id !== user.id) return fail("Cet utilisateur existe déjà.");
        user.username = username;
      }
      if (input.name !== undefined) user.name = cleanName(input.name, user.username);
      if (input.password) {
        const password = String(input.password);
        if (password.length < 8 || password.length > 200) return fail("Le mot de passe doit contenir au moins 8 caractères.");
        user.password = hashPassword(password);
      }
      if (input.active !== undefined) {
        if (user.role === "admin" && input.active === false) return fail("Le compte admin reste actif.");
        if (user.id === actorId && input.active === false) return fail("Vous ne pouvez pas désactiver votre propre compte.");
        user.active = Boolean(input.active);
      }
      if (input.groupIds !== undefined && user.role !== "admin") user.groupIds = knownGroups(data, input.groupIds);
      if (!user.active) data.sessions = data.sessions.filter((item) => item.userId !== user.id);
      commit();
      return { ok: true, user: present(data, user) };
    },
    deleteUser(id, actorId) {
      const user = data.users.find((item) => item.id === id);
      if (!user) return fail("Utilisateur introuvable.");
      if (user.role === "admin") return fail("Le compte admin ne se supprime pas.");
      if (user.id === actorId) return fail("Vous ne pouvez pas supprimer votre propre compte.");
      data.users = data.users.filter((item) => item.id !== id);
      data.sessions = data.sessions.filter((item) => item.userId !== id);
      commit();
      return { ok: true };
    },
    listGroups() {
      return data.groups.map(presentGroup);
    },
    createGroup(input) {
      const name = cleanName(input.name, "");
      if (name.length < 2) return fail("Indiquez le nom du groupe.");
      if (data.groups.some((item) => item.name.toLowerCase() === name.toLowerCase())) return fail("Ce groupe existe déjà.");
      const modules = cleanModules(input.modules);
      if (!modules.length) return fail("Choisissez au moins une fonction.");
      const group = { id: `g${randomBytes(4).toString("hex")}`, name, modules };
      data.groups.push(group);
      commit();
      return { ok: true, group: presentGroup(group) };
    },
    updateGroup(id, input) {
      const group = data.groups.find((item) => item.id === id);
      if (!group) return fail("Groupe introuvable.");
      if (input.name !== undefined) {
        const name = cleanName(input.name, "");
        if (name.length < 2) return fail("Indiquez le nom du groupe.");
        const taken = data.groups.find((item) => item.name.toLowerCase() === name.toLowerCase());
        if (taken && taken.id !== group.id) return fail("Ce groupe existe déjà.");
        group.name = name;
      }
      if (input.modules !== undefined) {
        const modules = cleanModules(input.modules);
        if (!modules.length) return fail("Choisissez au moins une fonction.");
        group.modules = modules;
      }
      commit();
      return { ok: true, group: presentGroup(group) };
    },
    deleteGroup(id) {
      if (!data.groups.some((item) => item.id === id)) return fail("Groupe introuvable.");
      data.groups = data.groups.filter((item) => item.id !== id);
      for (const user of data.users) user.groupIds = (user.groupIds || []).filter((item) => item !== id);
      commit();
      return { ok: true };
    },
  };
}

function userRecord({ id, username, name, role, active, password, groupIds }) {
  return {
    id,
    username,
    name,
    role,
    active,
    password: hashPassword(password),
    groupIds,
  };
}

function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 32, SCRYPT).toString("hex");
  return { salt, hash, N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p };
}

function checkPassword(password, stored) {
  if (!stored || typeof password !== "string" || password.length < 1 || password.length > 200) return false;
  const next = scryptSync(password, stored.salt, 32, { N: stored.N, r: stored.r, p: stored.p, maxmem: SCRYPT.maxmem });
  const current = Buffer.from(stored.hash, "hex");
  return current.length === next.length && timingSafeEqual(current, next);
}

function present(data, user) {
  const modules = user.role === "admin"
    ? MODULES.map((item) => item.id)
    : [...new Set((user.groupIds || []).flatMap((id) => data.groups.find((group) => group.id === id)?.modules || []))];
  return {
    id: user.id,
    username: user.username,
    name: user.name,
    role: user.role,
    active: user.active,
    groupIds: [...(user.groupIds || [])],
    modules,
  };
}

function presentGroup(group) {
  return { id: group.id, name: group.name, modules: [...group.modules] };
}

function findByUsername(data, username) {
  const key = String(username || "").trim().toLowerCase();
  return data.users.find((item) => item.username.toLowerCase() === key);
}

function knownGroups(data, ids) {
  const known = new Set(data.groups.map((item) => item.id));
  return [...new Set((Array.isArray(ids) ? ids : []).filter((id) => known.has(id)))];
}

function cleanModules(ids) {
  return [...new Set((Array.isArray(ids) ? ids : []).filter((id) => MODULE_IDS.has(id)))];
}

function cleanUsername(value) {
  const username = String(value || "").trim();
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{1,39}$/.test(username)) return "";
  return username;
}

function cleanName(value, fallback) {
  const name = String(value || "").trim().slice(0, 80);
  return name || fallback;
}

function fail(error) {
  return { ok: false, error };
}

function read(file) {
  try {
    const data = JSON.parse(readFileSync(file, "utf8"));
    if (!Array.isArray(data.users) || !Array.isArray(data.groups)) return null;
    data.sessions = Array.isArray(data.sessions) ? data.sessions : [];
    return data;
  } catch {
    return null;
  }
}

function save(file, data) {
  const temporary = `${file}.${process.pid}.tmp`;
  writeFileSync(temporary, JSON.stringify(data), { mode: 0o600 });
  renameSync(temporary, file);
}
