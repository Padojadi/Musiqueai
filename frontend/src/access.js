const granted = new Set();

export function allows(module) {
  return granted.has(module);
}

export async function startAccess() {
  const session = await loadSession();
  if (!session) return null;
  granted.clear();
  for (const module of session.modules || []) granted.add(module);
  apply(session);
  bind(session);
  return session;
}

async function loadSession() {
  try {
    const response = await fetch("/api/me", { credentials: "same-origin" });
    if (response.ok) return (await response.json()).user;
    if (response.status === 401) {
      location.replace("/connexion");
      return null;
    }
  } catch {
    /* aperçu sans service */
  }
  const local = location.hostname === "127.0.0.1" || location.hostname === "localhost";
  if (!local) {
    location.replace("/connexion");
    return null;
  }
  return {
    id: "admin",
    username: "admin",
    name: "Administrateur",
    role: "admin",
    modules: ["ecrire", "ecouter", "chanter", "paroles", "voix", "instruments", "harmoniser", "exporter", "importer", "utilisateurs", "groupes"],
  };
}

function apply(session) {
  const who = document.querySelector("#who");
  if (who) who.textContent = session.name || session.username;
  for (const element of document.querySelectorAll("[data-module]")) {
    element.hidden = !element.dataset.module.split(/\s+/).some((module) => granted.has(module));
  }
  const note = document.querySelector("#access-note");
  if (!note) return;
  note.hidden = granted.size > 0;
  note.textContent = granted.size ? "" : "Aucune fonction n'est ouverte pour ce compte.";
}

function bind(session) {
  document.querySelector("#logout")?.addEventListener("click", async () => {
    try {
      await fetch("/api/logout", { method: "POST", credentials: "same-origin" });
    } finally {
      location.href = "/connexion";
    }
  });
  const usersButton = document.querySelector("#manage-users");
  const groupsButton = document.querySelector("#manage-groups");
  usersButton?.addEventListener("click", () => openUsers(session));
  groupsButton?.addEventListener("click", () => openGroups());
  document.querySelector("#user-form")?.addEventListener("submit", (event) => saveUser(event, session));
  document.querySelector("#group-form")?.addEventListener("submit", saveGroup);
}

async function openUsers(session) {
  const dialog = document.querySelector("#users-dialog");
  dialog.showModal();
  dialog.querySelector("[name='editing']").value = "";
  dialog.querySelector("form").reset();
  dialog.querySelector("[name='active']").checked = true;
  await paintUserGroups();
  await paintUsers(session);
}

async function paintUserGroups() {
  const host = document.querySelector("#user-groups");
  host.replaceChildren();
  const { groups } = await api("/api/groups");
  for (const group of groups) host.append(check(group.id, group.name, "groupIds"));
}

async function paintUsers(session) {
  const list = document.querySelector("#user-list");
  const error = document.querySelector("#user-error");
  const { users } = await api("/api/users");
  list.replaceChildren();
  for (const user of users) {
    const item = document.createElement("li");
    const label = document.createElement("span");
    label.textContent = `${user.name} · ${user.username}${user.active ? "" : " · inactif"}`;
    item.append(label);
    if (user.role !== "admin") {
      item.append(action("Modifier", () => fillUser(user)));
      item.append(action(user.active ? "Désactiver" : "Activer", () => changeUser(user, { active: !user.active }, session)));
      item.append(action("Supprimer", () => removeUser(user, session)));
    } else {
      item.append(action("Modifier", () => fillUser(user)));
    }
    list.append(item);
  }
  error.textContent = "";
}

function fillUser(user) {
  const form = document.querySelector("#user-form");
  form.elements.editing.value = user.id;
  form.elements.name.value = user.name || "";
  form.elements.username.value = user.username;
  form.elements.password.value = "";
  form.elements.active.checked = user.active;
  form.elements.username.readOnly = user.role === "admin";
  for (const box of form.querySelectorAll("[name='groupIds']")) box.checked = user.groupIds.includes(box.value);
}

async function saveUser(event, session) {
  event.preventDefault();
  const form = event.currentTarget;
  const error = document.querySelector("#user-error");
  const id = form.elements.editing.value;
  const payload = {
    name: form.elements.name.value,
    username: form.elements.username.value,
    active: form.elements.active.checked,
    groupIds: [...form.querySelectorAll("[name='groupIds']:checked")].map((box) => box.value),
  };
  if (form.elements.password.value) payload.password = form.elements.password.value;
  try {
    if (id) await api(`/api/users/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(payload) });
    else await api("/api/users", { method: "POST", body: JSON.stringify(payload) });
    form.reset();
    form.elements.editing.value = "";
    form.elements.active.checked = true;
    form.elements.username.readOnly = false;
    await paintUsers(session);
  } catch (cause) {
    error.textContent = cause.message;
  }
}

async function changeUser(user, patch, session) {
  const error = document.querySelector("#user-error");
  try {
    await api(`/api/users/${encodeURIComponent(user.id)}`, { method: "PATCH", body: JSON.stringify(patch) });
    await paintUsers(session);
  } catch (cause) {
    error.textContent = cause.message;
  }
}

async function removeUser(user, session) {
  if (!confirm(`Supprimer ${user.username} ?`)) return;
  const error = document.querySelector("#user-error");
  try {
    await api(`/api/users/${encodeURIComponent(user.id)}`, { method: "DELETE" });
    await paintUsers(session);
  } catch (cause) {
    error.textContent = cause.message;
  }
}

async function openGroups() {
  const dialog = document.querySelector("#groups-dialog");
  dialog.showModal();
  dialog.querySelector("[name='editing']").value = "";
  dialog.querySelector("form").reset();
  await paintModules();
  await paintGroups();
}

async function paintModules() {
  const host = document.querySelector("#group-modules");
  host.replaceChildren();
  const { modules } = await api("/api/modules");
  for (const module of modules) host.append(check(module.id, module.label, "modules"));
}

async function paintGroups() {
  const list = document.querySelector("#group-list");
  const { groups } = await api("/api/groups");
  list.replaceChildren();
  for (const group of groups) {
    const item = document.createElement("li");
    const label = document.createElement("span");
    label.textContent = `${group.name} · ${group.modules.length} fonction${group.modules.length > 1 ? "s" : ""}`;
    item.append(label);
    item.append(action("Modifier", () => fillGroup(group)));
    item.append(action("Supprimer", () => removeGroup(group)));
    list.append(item);
  }
}

function fillGroup(group) {
  const form = document.querySelector("#group-form");
  form.elements.editing.value = group.id;
  form.elements.name.value = group.name;
  for (const box of form.querySelectorAll("[name='modules']")) box.checked = group.modules.includes(box.value);
}

async function saveGroup(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const error = document.querySelector("#group-error");
  const id = form.elements.editing.value;
  const payload = {
    name: form.elements.name.value,
    modules: [...form.querySelectorAll("[name='modules']:checked")].map((box) => box.value),
  };
  try {
    if (id) await api(`/api/groups/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(payload) });
    else await api("/api/groups", { method: "POST", body: JSON.stringify(payload) });
    form.reset();
    form.elements.editing.value = "";
    await paintGroups();
  } catch (cause) {
    error.textContent = cause.message;
  }
}

async function removeGroup(group) {
  if (!confirm(`Supprimer le groupe ${group.name} ?`)) return;
  const error = document.querySelector("#group-error");
  try {
    await api(`/api/groups/${encodeURIComponent(group.id)}`, { method: "DELETE" });
    await paintGroups();
  } catch (cause) {
    error.textContent = cause.message;
  }
}

function check(value, label, name) {
  const wrapper = document.createElement("label");
  const box = document.createElement("input");
  box.type = "checkbox";
  box.name = name;
  box.value = value;
  wrapper.append(box, document.createTextNode(` ${label}`));
  return wrapper;
}

function action(label, run) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  button.addEventListener("click", run);
  return button;
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    credentials: "same-origin",
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || "Action impossible.");
  return payload;
}
