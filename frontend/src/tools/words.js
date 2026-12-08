/** Texte, accords, paroles minutées et noms. */

const MAJOR_PROFILE = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR_PROFILE = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

const NAMES = ["Do", "Ré", "Mi", "Fa", "Sol", "La", "Si"];
const SHARP = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
const SHARP_MARK = ["", "#", "", "#", "", "", "#", "", "#", "", "#", ""];
const FLAT_MARK = ["", "b", "", "b", "", "", "b", "", "b", "", "b", ""];
const FLAT_STEP = [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6];

const CAMELOT_MAJOR = ["B", "F#", "Db", "Ab", "Eb", "Bb", "F", "C", "G", "D", "A", "E"];
const CAMELOT_MINOR = ["G#m", "D#m", "Bbm", "Fm", "Cm", "Gm", "Dm", "Am", "Em", "Bm", "F#m", "C#m"];

const THEMES = [
  ["nuit", "Nuit"], ["amour", "Amour"], ["dieu", "Foi"], ["route", "Route"], ["mer", "Mer"],
  ["enfant", "Enfance"], ["soleil", "Lumière"], ["pluie", "Pluie"], ["ville", "Ville"],
  ["cœur", "Cœur"], ["coeur", "Cœur"], ["rêve", "Rêve"], ["reve", "Rêve"], ["noël", "Noël"],
  ["noel", "Noël"], ["maman", "Famille"], ["papa", "Famille"], ["école", "École"], ["ecole", "École"],
];

const RHYMES = [
  ["nuit", "bruit", "minuit", "lui"],
  ["ville", "tranquille", "mille", "fille"],
  ["cœur", "peur", "heure", "fleur"],
  ["route", "écoute", "doute", "toute"],
  ["nom", "sommes", "fond", "front"],
  ["voix", "fois", "toi", "moi"],
];

const TITLE_LEFT = ["Lumière", "Route", "Silence", "Orage", "Jardin", "Écho", "Minuit", "Rivage"];
const TITLE_RIGHT = ["ouvert", "dernier", "sans fin", "d'hiver", "du matin", "revenu", "clair"];
const BAND_LEFT = ["Les", "The", "Orchestre", "Chœur", "Station"];
const BAND_RIGHT = ["Lanternes", "Feuilles", "Horloges", "Phares", "Rives", "Étincelles"];

const SKELETONS = [
  ["I", "V", "vi", "IV"],
  ["I", "IV", "V", "I"],
  ["vi", "IV", "I", "V"],
  ["I", "vi", "IV", "V"],
  ["ii", "V", "I", "I"],
  ["I", "V", "IV", "V"],
  ["I", "iii", "IV", "V"],
  ["I", "IV", "vi", "V"],
  ["I", "bVII", "IV", "I"],
  ["i", "bVI", "bIII", "bVII"],
  ["i", "iv", "v", "i"],
  ["i", "bVII", "bVI", "v"],
  ["I", "vi", "ii", "V"],
  ["IV", "V", "iii", "vi"],
  ["I", "V", "vi", "iii"],
  ["ii", "IV", "V", "I"],
  ["I", "ii", "V", "I"],
  ["vi", "V", "IV", "V"],
  ["I", "IV", "I", "V"],
  ["i", "v", "bVI", "iv"],
];

const DEGREE = {
  I: 0, II: 2, III: 4, IV: 5, V: 7, VI: 9, VII: 11,
  i: 0, ii: 2, iii: 4, iv: 5, v: 7, vi: 9, vii: 11,
  bII: 1, bIII: 3, bVI: 8, bVII: 10,
};
const MINOR_DEGREE = { i: 0, ii: 2, iii: 3, iv: 5, v: 7, vi: 8, vii: 10, bIII: 3, bVI: 8, bVII: 10, III: 3, VI: 8, VII: 10 };

export function syllableWord(word) {
  const plain = String(word || "").toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/[^a-z']/g, "");
  if (!plain) return 0;
  const french = /[àâäéèêëïîôùûüçœ]/i.test(word) || /^(le|la|les|un|une|des|de|du|et|ou|je|tu|il|au|aux|ne|en|ce|se|sur|dans|pour|que|qui)$/.test(plain);
  let groups = plain.match(/[aeiouy]+/g) || [];
  if (!groups.length) return 1;
  if (!french && plain.endsWith("e") && groups.length > 1 && !/[aeiouy]/.test(plain.at(-2))) groups = groups.slice(0, -1);
  if (french && plain.endsWith("e") && groups.length > 1 && plain.length > 3 && !/[aeiouy]/.test(plain.at(-2))) groups = groups.slice(0, -1);
  return Math.max(1, groups.length);
}

export function countSyllables(text) {
  const lines = String(text || "").split(/\n/);
  return lines.map((line) => {
    const words = line.split(/\s+/).filter(Boolean).map((word) => ({ word, count: syllableWord(word) }));
    return { line, words, total: words.reduce((sum, item) => sum + item.count, 0) };
  });
}

export function nameChord(midis) {
  const pcs = [...new Set(midis.map((midi) => ((midi % 12) + 12) % 12))].sort((a, b) => a - b);
  if (!pcs.length) return "Aucune note";
  const shapes = [
    { steps: [0, 4, 7], name: "majeur" },
    { steps: [0, 3, 7], name: "mineur" },
    { steps: [0, 3, 6], name: "diminué" },
    { steps: [0, 4, 8], name: "augmenté" },
    { steps: [0, 4, 7, 10], name: "7" },
    { steps: [0, 4, 7, 11], name: "majeur 7" },
    { steps: [0, 3, 7, 10], name: "mineur 7" },
    { steps: [0, 5, 7], name: "sus4" },
    { steps: [0, 2, 7], name: "sus2" },
    { steps: [0, 4, 7, 9], name: "6" },
    { steps: [0, 7], name: "quinte" },
  ];
  for (const root of pcs) {
    const set = new Set(pcs.map((pc) => (pc - root + 12) % 12));
    const found = shapes.find((shape) => shape.steps.length === set.size && shape.steps.every((step) => set.has(step)));
    if (found) return `${noteName(root)} ${found.name}`;
  }
  return pcs.map(noteName).join(" · ");
}

export function noteName(pc, flats = false) {
  const value = ((pc % 12) + 12) % 12;
  if (!flats) {
    const step = SHARP[value];
    return NAMES[step] + (SHARP_MARK[value] === "#" ? "♯" : "");
  }
  return NAMES[FLAT_STEP[value]] + (FLAT_MARK[value] === "b" ? "♭" : "");
}

export function camelot(key) {
  const minor = String(key).endsWith("m");
  const list = minor ? CAMELOT_MINOR : CAMELOT_MAJOR;
  const index = list.indexOf(key);
  if (index < 0) return "";
  return `${index + 1}${minor ? "A" : "B"}`;
}

const MAJOR_BY_PC = ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
const MINOR_BY_PC = ["Cm", "C#m", "Dm", "D#m", "Em", "Fm", "F#m", "Gm", "G#m", "Am", "Bbm", "Bm"];

export function keyFromChroma(chroma) {
  let best = { key: "C", score: -Infinity };
  for (let root = 0; root < 12; root += 1) {
    let major = 0;
    let minor = 0;
    for (let pc = 0; pc < 12; pc += 1) {
      major += chroma[(root + pc) % 12] * MAJOR_PROFILE[pc];
      minor += chroma[(root + pc) % 12] * MINOR_PROFILE[pc];
    }
    if (major > best.score) best = { key: MAJOR_BY_PC[root], score: major };
    if (minor > best.score) best = { key: MINOR_BY_PC[root], score: minor };
  }
  return best.key;
}

export function progressions() {
  const variants = [
    { id: "écrit", shift: 0 },
    { id: "départ relatif", shift: 5 },
    { id: "départ sur IV", shift: 3 },
    { id: "finale sur IV", shift: 0, end: "IV" },
  ];
  const list = [];
  for (const skeleton of SKELETONS) {
    for (const variant of variants) {
      const degrees = skeleton.map((degree, index) => (variant.end && index === skeleton.length - 1 ? variant.end : degree));
      const turned = degrees.slice(variant.shift % degrees.length).concat(degrees.slice(0, variant.shift % degrees.length));
      list.push({
        name: `${turned.join("–")} · ${variant.id}`,
        degrees: turned,
      });
    }
  }
  return list;
}

export function degreeMidi(degree, key) {
  const minor = String(key).endsWith("m");
  const map = minor ? MINOR_DEGREE : DEGREE;
  const token = degree;
  const semi = map[token] ?? map[token.toLowerCase()] ?? DEGREE[token] ?? MINOR_DEGREE[token] ?? MINOR_DEGREE[token.toLowerCase()] ?? 0;
  const root = { C: 0, G: 7, D: 2, A: 9, E: 4, B: 11, "F#": 6, Db: 1, Ab: 8, Eb: 3, Bb: 10, F: 5 }[String(key).replace(/m$/, "")] ?? 0;
  return 60 + ((root + semi) % 12);
}

export function analyzeLyrics(text) {
  const lines = String(text || "").split(/\n/).map((line) => line.trim()).filter(Boolean);
  const counts = new Map();
  for (const line of lines) counts.set(line.toLowerCase(), (counts.get(line.toLowerCase()) || 0) + 1);
  const chorus = [...counts.entries()].filter(([, count]) => count > 1).map(([line]) => line);
  const folded = text.toLowerCase();
  const themes = [...new Set(THEMES.filter(([word]) => folded.includes(word)).map(([, label]) => label))];
  return {
    lines: lines.length,
    syllables: countSyllables(text).reduce((sum, line) => sum + line.total, 0),
    chorus,
    themes,
  };
}

export function rapLines(topic) {
  const words = String(topic || "la nuit").trim();
  const bank = RHYMES[words.length % RHYMES.length];
  const lines = [];
  for (let index = 0; index < 8; index += 1) {
    const rhyme = bank[index % bank.length];
    lines.push(index === 4 || index === 5 ? `Refrain : ${words}, encore ${rhyme}` : `${words}, une mesure vers ${rhyme}`);
  }
  return lines.join("\n");
}

export function nameIdeas(kind, genre, mood) {
  const left = kind === "bands" ? BAND_LEFT : TITLE_LEFT;
  const right = kind === "bands" ? BAND_RIGHT : TITLE_RIGHT;
  const seed = (genre || "").length + (mood || "").length;
  const ideas = [];
  for (let index = 0; index < 8; index += 1) {
    const a = left[(seed + index) % left.length];
    const b = right[(seed + index * 3) % right.length];
    ideas.push(kind === "bands" ? `${a} ${b}` : `${a} ${b}`);
  }
  return ideas;
}

export function storyText({ name, idea, tone }) {
  const who = String(name || "Lina").trim() || "Lina";
  const wish = String(idea || "une étoile qui écoute").trim();
  if (tone === "kids") {
    return [
      `${who} part chercher ${wish}.`,
      `Le chemin est clair, et ${who} compte ses pas.`,
      `${wish} répond, tout doux.`,
      `${who} rentre, le sourire encore là.`,
    ];
  }
  return [
    `${who} ferme les yeux. Ce soir, l'histoire parle de ${wish}.`,
    `Un petit chemin s'ouvre. ${who} avance sans se presser.`,
    `Là, ${wish} attend, et la nuit devient légère.`,
    `${who} sourit. Le sommeil arrive comme une couverture.`,
  ];
}

export function timedLines(text, seconds) {
  const lines = String(text || "").split(/\n/).map((line) => line.trim()).filter(Boolean);
  const total = Math.max(1, Number(seconds) || lines.length * 4);
  const step = total / Math.max(1, lines.length);
  return lines.map((line, index) => ({
    start: index * step,
    end: (index + 1) * step,
    text: line,
  }));
}

export function formatLrc(cues) {
  return cues.map((cue) => `[${stamp(cue.start)}]${cue.text}`).join("\n");
}

export function formatSrt(cues) {
  return cues.map((cue, index) => `${index + 1}\n${srtStamp(cue.start)} --> ${srtStamp(cue.end)}\n${cue.text}`).join("\n\n");
}

export function formatVtt(cues) {
  return `WEBVTT\n\n${cues.map((cue) => `${srtStamp(cue.start)} --> ${srtStamp(cue.end)}\n${cue.text}`).join("\n\n")}`;
}

export function formatTtml(cues) {
  const body = cues.map((cue) => `<p begin="${cue.start.toFixed(2)}s" end="${cue.end.toFixed(2)}s">${escapeXml(cue.text)}</p>`).join("");
  return `<?xml version="1.0" encoding="UTF-8"?><tt xmlns="http://www.w3.org/ns/ttml"><body><div>${body}</div></body></tt>`;
}

export function parseCues(text) {
  const raw = String(text || "").replace(/^\uFEFF/, "");
  if (raw.includes("-->")) {
    const blocks = raw.replace(/^WEBVTT[^\n]*\n/i, "").split(/\n\s*\n/);
    return blocks.map((block) => {
      const match = block.match(/(\d+):(\d+):(\d+)[,.](\d+)\s*-->\s*(\d+):(\d+):(\d+)[,.](\d+)\n([\s\S]*)$/);
      if (!match) return null;
      return {
        start: Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]) + Number(match[4]) / 1000,
        end: Number(match[5]) * 3600 + Number(match[6]) * 60 + Number(match[7]) + Number(match[8]) / 1000,
        text: match[9].trim(),
      };
    }).filter(Boolean);
  }
  const lrc = [...raw.matchAll(/\[(\d+):(\d+)(?:[.:](\d+))?\]\s*(.*)/g)];
  return lrc.map((match, index) => {
    const start = Number(match[1]) * 60 + Number(match[2]) + Number(`0.${match[3] || 0}`);
    const next = lrc[index + 1];
    const end = next ? Number(next[1]) * 60 + Number(next[2]) + Number(`0.${next[3] || 0}`) : start + 4;
    return { start, end, text: match[4] };
  });
}

export function scaleCues(cues, seconds) {
  if (!cues.length) return [];
  const last = Math.max(...cues.map((cue) => cue.end));
  const ratio = (Number(seconds) || last) / (last || 1);
  return cues.map((cue) => ({ ...cue, start: cue.start * ratio, end: cue.end * ratio }));
}

function stamp(seconds) {
  const total = Math.max(0, seconds);
  const minutes = Math.floor(total / 60);
  const rest = total - minutes * 60;
  return `${String(minutes).padStart(2, "0")}:${rest.toFixed(2).padStart(5, "0")}`;
}

function srtStamp(seconds) {
  const total = Math.max(0, seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = total - hours * 3600 - minutes * 60;
  const whole = Math.floor(rest);
  const millis = Math.round((rest - whole) * 1000);
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(whole).padStart(2, "0")},${String(millis).padStart(3, "0")}`;
}

function escapeXml(value) {
  return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

export async function pdfPlainText(bytes) {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const chunks = [data];
  const raw = latin1(data);
  const marked = /\/Length\s+(\d+)(?!\s+\d)([\s\S]{0,240}?)stream\r?\n/g;
  let match = marked.exec(raw);
  while (match) {
    const length = Number(match[1]);
    const start = match.index + match[0].length;
    if (length > 0 && start + length <= data.length) chunks.push(data.subarray(start, start + length));
    match = marked.exec(raw);
  }
  const texts = [];
  for (const chunk of chunks) {
    const opened = [chunk];
    if (typeof DecompressionStream === "function") {
      for (const format of ["deflate", "deflate-raw"]) {
        try {
          const stream = new Blob([chunk]).stream().pipeThrough(new DecompressionStream(format));
          opened.push(new Uint8Array(await new Response(stream).arrayBuffer()));
        } catch {
          /* flux suivant */
        }
      }
    }
    for (const source of opened) {
      const page = latin1(source);
      for (const found of page.matchAll(/\((?:\\\)|\\.|[^\\)]){1,400}\)\s*Tj/g)) {
        texts.push(unescapePdf(found[0].slice(1, found[0].lastIndexOf(")"))));
      }
    }
  }
  return texts.join(" ").replace(/\s+/g, " ").trim();
}

function unescapePdf(value) {
  return value.replace(/\\([nrtbf()\\])/g, (_, mark) => ({ n: "\n", r: "\r", t: "\t", b: "", f: "", "(": "(", ")": ")", "\\": "\\" }[mark] || mark));
}

function latin1(bytes) {
  let text = "";
  const step = 0x8000;
  for (let index = 0; index < bytes.length; index += step) {
    text += String.fromCharCode(...bytes.subarray(index, index + step));
  }
  return text;
}

export function abcNotes(source) {
  const key = (String(source).match(/^K:\s*([A-G][#b]?m?)/im) || [])[1] || "C";
  const body = String(source).replace(/^[^|:\n]*:/gm, "");
  const notes = [];
  const token = /([_=^]*)([A-Ga-g])([,']*)(\d+|\/\d+)?/g;
  let match = token.exec(body);
  while (match) {
    const accidental = match[1].includes("^") ? "#" : match[1].includes("_") ? "b" : null;
    const letter = match[2];
    const step = letter.toLowerCase();
    let octave = letter === letter.toLowerCase() ? 5 : 4;
    octave += (match[3].match(/'/g) || []).length;
    octave -= (match[3].match(/,/g) || []).length;
    const length = match[4] || "";
    const duration = length === "2" ? "h" : length.startsWith("/") ? "8" : "q";
    notes.push({ step, octave, accidental, duration, key });
    match = token.exec(body);
  }
  return { key, notes };
}

const TAB_STRINGS = [64, 59, 55, 50, 45, 40];

export function tabNotes(source) {
  const lines = String(source).split(/\n/).map((line) => line.trim()).filter((line) => /^[eBGDAE]\|/.test(line) || /^[eBGDAE]-/.test(line));
  if (!lines.length) return [];
  const rows = lines.map((line) => ({
    open: { e: 64, B: 59, G: 55, D: 50, A: 45, E: 40 }[line[0]] || 40,
    marks: line.slice(1),
  }));
  const width = Math.max(...rows.map((row) => row.marks.length));
  const notes = [];
  for (let column = 0; column < width; column += 1) {
    for (const row of rows) {
      const mark = row.marks[column];
      if (mark >= "0" && mark <= "9") {
        const next = row.marks[column + 1];
        const fret = next >= "0" && next <= "9" ? Number(mark + next) : Number(mark);
        notes.push(row.open + fret);
      }
    }
  }
  return notes.length ? notes : TAB_STRINGS.slice(0, 0);
}
