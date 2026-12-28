const DB = "lutrin-voice";
const STORE = "take";
const RANGE_KEY = "lutrin.voice.v1";

const NAMES = ["Do", "Do♯", "Ré", "Ré♯", "Mi", "Fa", "Fa♯", "Sol", "Sol♯", "La", "La♯", "Si"];

export function midiLabel(midi) {
  const value = Math.round(Number(midi) || 0);
  return `${NAMES[((value % 12) + 12) % 12]}${Math.floor(value / 12) - 1}`;
}

export function voiceRangeLabel(range) {
  if (!Array.isArray(range) || range.length < 2) return "";
  return `${midiLabel(range[0])} à ${midiLabel(range[1])}`;
}

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

export async function saveVoiceTake(take) {
  const range = take?.range;
  if (Array.isArray(range) && range.length >= 2) {
    localStorage.setItem(RANGE_KEY, JSON.stringify({ range, at: take.at || Date.now() }));
  }
  if (!globalThis.indexedDB || !take?.bytes) return;
  const db = await openDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put({
      range: take.range,
      at: take.at || Date.now(),
      type: take.type || "audio/webm",
      bytes: take.bytes,
    }, "mine");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function loadVoiceTake() {
  let range = null;
  try {
    const saved = JSON.parse(localStorage.getItem(RANGE_KEY) || "null");
    if (Array.isArray(saved?.range)) range = saved.range;
  } catch {
    range = null;
  }
  if (!globalThis.indexedDB) return range ? { range } : null;
  try {
    const db = await openDb();
    const take = await new Promise((resolve, reject) => {
      const request = db.transaction(STORE, "readonly").objectStore(STORE).get("mine");
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result || null);
    });
    db.close();
    if (take?.bytes) return take;
  } catch {
    /* la tessiture seule reste lisible */
  }
  return range ? { range } : null;
}
