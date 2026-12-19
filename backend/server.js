import { createServer } from "node:http";
import { createReadStream, existsSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { createStore } from "./accounts.js";
import { createLibrary } from "./scores.js";
import { createVoiceService } from "./voice.js";

const HOST = process.env.LUTRIN_HOST || "127.0.0.1";
const PORT = Number(process.env.LUTRIN_PORT || 8791);
const failures = new Map();

let store;
let library;
let voices;

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".mp3": "audio/mpeg",
  ".pdf": "application/pdf",
  ".xml": "application/xml",
  ".mid": "audio/midi",
  ".midi": "audio/midi",
};

export function start(port = PORT) {
  const data = process.env.LUTRIN_DATA || "/var/lib/lutrin";
  store = createStore(data, { adminPassword: process.env.LUTRIN_ADMIN_PASSWORD });
  library = createLibrary(data);
  voices = createVoiceService({ cache: join(data, "voice-cache") });
  const server = createServer((req, res) => {
    handle(req, res).catch((error) => {
      console.error(error);
      send(res, 500, { error: "Service indisponible." });
    });
  });
  return new Promise((resolve) => server.listen(port, HOST, () => resolve(server)));
}

async function handle(req, res) {
  const url = new URL(req.url || "/", "http://lutrin.local");
  const path = url.pathname;
  if (req.method === "POST" && path === "/api/login") return login(req, res);
  if (req.method === "POST" && path === "/api/logout") return logout(req, res);
  if (req.method === "GET" && path === "/api/me") return me(req, res);
  if (req.method === "GET" && path === "/auth/check") return check(req, res);
  const user = store.session(tokenOf(req));
  if (req.method === "GET" && path === "/api/modules") return privileged(res, user, ["utilisateurs", "groupes"], () => send(res, 200, { modules: store.modules() }));
  if (req.method === "GET" && path === "/api/users") return privileged(res, user, ["utilisateurs"], () => send(res, 200, { users: store.listUsers() }));
  if (req.method === "POST" && path === "/api/users") return privileged(res, user, ["utilisateurs"], async () => sendResult(res, store.createUser(await body(req))));
  const userId = path.match(/^\/api\/users\/([^/]+)$/);
  if (userId && req.method === "PATCH") return privileged(res, user, ["utilisateurs"], async () => sendResult(res, store.updateUser(decodeURIComponent(userId[1]), await body(req), user.id)));
  if (userId && req.method === "DELETE") return privileged(res, user, ["utilisateurs"], () => sendResult(res, store.deleteUser(decodeURIComponent(userId[1]), user.id)));
  if (req.method === "GET" && path === "/api/groups") return privileged(res, user, ["utilisateurs", "groupes"], () => send(res, 200, { groups: store.listGroups() }));
  if (req.method === "POST" && path === "/api/groups") return privileged(res, user, ["groupes"], async () => sendResult(res, store.createGroup(await body(req))));
  const groupId = path.match(/^\/api\/groups\/([^/]+)$/);
  if (groupId && req.method === "PATCH") return privileged(res, user, ["groupes"], async () => sendResult(res, store.updateGroup(decodeURIComponent(groupId[1]), await body(req))));
  if (groupId && req.method === "DELETE") return privileged(res, user, ["groupes"], () => sendResult(res, store.deleteGroup(decodeURIComponent(groupId[1]))));
  if (path === "/api/voice") return voice(req, res, user);
  if (path === "/api/scores" || path.startsWith("/api/scores/")) return scores(req, res, user, path);
  if (req.method === "GET" && process.env.LUTRIN_STATIC) return serveStatic(req, res, path);
  send(res, 404, { error: "Introuvable." });
}

async function voice(req, res, user) {
  if (!user) return send(res, 401, { error: "Connexion requise." });
  if (!user.modules.includes("ecouter")) return send(res, 403, { error: "Fonction non ouverte." });
  if (req.method === "GET") return send(res, 200, voices.list());
  if (req.method !== "POST") return send(res, 405, { error: "Méthode refusée." });
  if (!sameOrigin(req)) return send(res, 403, { error: "Origine refusée." });
  const input = await body(req, 2000);
  try {
    const wav = await voices.render(input.voice, input.text);
    res.writeHead(200, {
      "Content-Type": "audio/wav",
      "Content-Length": wav.length,
      "Cache-Control": "no-store",
    });
    res.end(wav);
  } catch (error) {
    send(res, error.status || 503, { error: error.message || "Voix neuronales indisponibles." });
  }
}

async function scores(req, res, user, path) {
  if (!user) return send(res, 401, { error: "Connexion requise." });
  const one = path.match(/^\/api\/scores\/([^/]+)$/);
  if (req.method === "GET" && path === "/api/scores") return send(res, 200, { scores: library.list(user.id) });
  if (one && req.method === "GET") {
    const score = library.read(user.id, decodeURIComponent(one[1]));
    if (!score) return send(res, 404, { error: "Partition introuvable." });
    return send(res, 200, { score });
  }
  if (req.method === "PUT" && path === "/api/scores") {
    let input;
    try {
      input = await body(req, 8_000_000);
    } catch (error) {
      if (error.status === 413) return send(res, 413, { error: "Partition trop volumineuse." });
      throw error;
    }
    return sendResult(res, library.save(user.id, input.scores));
  }
  return send(res, 404, { error: "Introuvable." });
}

function privileged(res, user, modules, action) {
  if (!user) return send(res, 401, { error: "Connexion requise." });
  if (!modules.some((id) => user.modules.includes(id))) return send(res, 403, { error: "Fonction non ouverte." });
  return action();
}

async function login(req, res) {
  if (!sameOrigin(req)) return send(res, 403, { error: "Origine refusée." });
  const key = req.socket.remoteAddress || "local";
  const blocked = failures.get(key);
  if (blocked && blocked.until > Date.now()) return send(res, 429, { error: "Trop d'essais. Patientez un moment." });
  const input = await body(req);
  const result = store.login(input.username, input.password);
  if (!result) {
    const count = (blocked?.count || 0) + 1;
    failures.set(key, { count, until: count >= 8 ? Date.now() + 30_000 : 0 });
    return send(res, 401, { error: "Utilisateur ou mot de passe incorrect." });
  }
  failures.delete(key);
  const secure = (req.headers["x-forwarded-proto"] || "http") === "https";
  res.setHeader("Set-Cookie", cookie(result.token, secure, 12 * 3600));
  send(res, 200, { user: result.user });
}

function logout(req, res) {
  store.logout(tokenOf(req));
  const secure = (req.headers["x-forwarded-proto"] || "http") === "https";
  res.setHeader("Set-Cookie", cookie("", secure, 0));
  send(res, 200, { ok: true });
}

function me(req, res) {
  const user = store.session(tokenOf(req));
  if (!user) return send(res, 401, { error: "Connexion requise." });
  send(res, 200, { user });
}

function check(req, res) {
  if (!store.session(tokenOf(req))) {
    res.writeHead(401, { "Cache-Control": "no-store" });
    res.end();
    return;
  }
  res.writeHead(204, { "Cache-Control": "no-store" });
  res.end();
}

function serveStatic(req, res, path) {
  const rootDir = process.env.LUTRIN_STATIC;
  if (path === "/connexion" || path === "/connexion.html") return file(res, join(rootDir, "login.html"));
  const user = store.session(tokenOf(req));
  if (!user) {
    res.writeHead(401, { "Cache-Control": "no-store" });
    res.end();
    return;
  }
  const target = staticFile(rootDir, path);
  if (!target) return send(res, 404, { error: "Introuvable." });
  return file(res, target);
}

function staticFile(rootDir, path) {
  const root = normalize(`${rootDir}/`);
  let relative;
  if (path === "/" || path === "/index.html") relative = "atelier.html";
  else if (path.startsWith("/ecrire/")) relative = path.slice("/ecrire/".length);
  else if (path.startsWith("/assets/")) relative = `atelier-assets/${path.slice("/assets/".length)}`;
  else relative = path.replace(/^\/+/, "");
  if (!relative || relative.endsWith("/")) relative += "index.html";
  const target = normalize(join(root, relative));
  if (!target.startsWith(root) || !existsSync(target) || !statSync(target).isFile()) return "";
  return target;
}

function file(res, target) {
  res.writeHead(200, {
    "Content-Type": TYPES[extname(target)] || "application/octet-stream",
    "Cache-Control": "no-store",
  });
  createReadStream(target).pipe(res);
}

function tokenOf(req) {
  const header = req.headers.cookie || "";
  const match = header.match(/(?:^|;\s*)lutrin_session=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : "";
}

function cookie(token, secure, maxAge) {
  const parts = [`lutrin_session=${encodeURIComponent(token)}`, "Path=/", "HttpOnly", "SameSite=Lax", `Max-Age=${maxAge}`];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  const host = req.headers["x-forwarded-host"] || req.headers.host;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

function body(req, limit = 32_000) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > limit) {
        const error = new Error("corps trop grand");
        error.status = 413;
        reject(error);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"));
      } catch {
        resolve({});
      }
    });
    req.on("error", reject);
  });
}

function sendResult(res, result) {
  if (!result.ok) return send(res, 400, { error: result.error });
  send(res, 200, result);
}

function send(res, status, payload) {
  const data = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(data),
    "Cache-Control": "no-store",
  });
  res.end(data);
}

if (process.argv[1] && process.argv[1].endsWith("server.js")) {
  start().then((server) => {
    const address = server.address();
    console.log(`Lutrin comptes sur ${HOST}:${address.port}`);
  });
}
