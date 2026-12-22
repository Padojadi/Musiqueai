import { GROUPS, TOOLS } from "./catalog.js";
import { arrangeScore, composeSong, extendScore, simplifyScore } from "./compose.js";
import { exportMidi } from "../midi.js";
import { importDocument } from "../import.js";
import { loadVoiceTake, saveVoiceTake, voiceRangeLabel } from "../saved-voice.js";
import { blankMeasure, buildTimeline, createScore, exportMusicXml, makeEvent } from "../score.js";
import { frequencyOf, midiOf } from "../theory.js";
import { pitchFromMidi } from "../sing.js";
import {
  autotune,
  detectKey,
  detectTempo,
  encodeMp3,
  encodeWav,
  loopAudio,
  matchLoudness,
  melodyMidi,
  mix,
  oneShot,
  pitchOf,
  pitchShift,
  radioNotes,
  readId3,
  separate,
  speakRobot,
  synthMidi,
  timeStretch,
  writeId3,
  coverPixels,
} from "./audio.js";
import {
  abcNotes,
  analyzeLyrics,
  camelot,
  countSyllables,
  degreeMidi,
  formatLrc,
  formatSrt,
  formatTtml,
  formatVtt,
  nameChord,
  nameIdeas,
  noteName,
  parseCues,
  pdfPlainText,
  progressions,
  rapLines,
  scaleCues,
  storyText,
  tabNotes,
  timedLines,
} from "./words.js";

export const HANDLED = new Set([
  "song", "arrange", "extend", "hum", "image-song", "voice", "speech", "robot", "pdf-read", "image-read",
  "story", "storybook", "transcribe", "drums", "progressions", "radio", "sample", "master", "autotune",
  "mashup", "analyze", "pitch", "tags", "time", "loop", "syllables", "separate", "cover", "mix", "live",
  "tap", "chords", "circle", "art", "lyric-video", "visualizer", "lrc", "roll", "score-file", "scan",
  "abc", "tab", "simplify", "audio-midi", "midi-audio", "convert", "writer",
]);

const KEYS = ["C", "G", "D", "A", "E", "B", "F#", "F", "Bb", "Eb", "Ab", "Am", "Em", "Dm", "Gm"];
const LABELS = {
  title: "Titre", name: "Nom", text: "Texte", key: "Tonalité", slogan: "Slogan", brand: "Marque",
  place: "Lieu", memory: "Souvenir", notes: "Notes ou liste de mots", idea: "Idée", team: "Équipe",
  topic: "Sujet", genre: "Genre", mood: "Climat", style: "Style",
};
const VOICE_KEY = "lutrin.voice.v1";

let audioContext = null;
let stopRadio = null;

function boot() {
  const catalog = document.querySelector("#catalog");
  const panel = document.querySelector("#panel");
  const search = document.querySelector(".search");
  const paint = () => {
    const query = search.value.trim().toLowerCase();
    catalog.replaceChildren();
    for (const group of GROUPS) {
      const tools = TOOLS.filter((tool) => tool.group === group.id && (!query || `${tool.title} ${tool.english} ${tool.text}`.toLowerCase().includes(query)));
      if (!tools.length) continue;
      const section = document.createElement("section");
      section.className = "group";
      const heading = document.createElement("h2");
      heading.textContent = group.title;
      const grid = document.createElement("div");
      grid.className = "grid";
      for (const tool of tools) {
        const card = document.createElement("button");
        card.type = "button";
        card.className = "card";
        card.dataset.tool = tool.id;
        const title = document.createElement("strong");
        title.textContent = tool.title;
        const english = document.createElement("em");
        english.textContent = tool.english;
        const text = document.createElement("span");
        text.textContent = tool.text;
        card.append(title, english, text);
        card.addEventListener("click", () => openTool(tool));
        grid.append(card);
      }
      section.append(heading, grid);
      catalog.append(section);
    }
  };
  search.addEventListener("input", paint);
  paint();

  function openTool(tool) {
    panel.hidden = false;
    panel.replaceChildren();
    const back = document.createElement("button");
    back.type = "button";
    back.className = "second";
    back.textContent = "Tous les outils";
    back.addEventListener("click", () => { panel.hidden = true; panel.replaceChildren(); });
    const title = document.createElement("h2");
    title.textContent = tool.title;
    const english = document.createElement("p");
    english.className = "english";
    english.textContent = tool.english;
    const help = document.createElement("p");
    help.className = "help";
    help.textContent = tool.text;
    const form = document.createElement("form");
    form.className = "form";
    form.addEventListener("submit", (event) => event.preventDefault());
    buildFields(tool, form);
    const actions = document.createElement("div");
    actions.className = "actions";
    const go = document.createElement("button");
    go.type = "button";
    go.textContent = actionLabel(tool);
    const status = document.createElement("p");
    status.className = "status";
    const result = document.createElement("div");
    result.className = "result";
    go.addEventListener("click", () => {
      status.textContent = "Travail…";
      result.replaceChildren();
      run(tool, form, result, status).catch((error) => {
        status.textContent = messageOf(error);
      });
    });
    actions.append(go, back);
    panel.append(title, english, help, form, actions, status, result);
    panel.scrollIntoView({ behavior: "smooth", block: "start" });
    if (tool.id === "voice-clone") showSavedVoice(result, status);
  }
}

function actionLabel(tool) {
  if (tool.kind === "speech" || tool.kind === "story" || tool.kind === "storybook") return "Lire";
  if (tool.kind === "live" || tool.kind === "hum" || tool.kind === "voice" || tool.kind === "transcribe") return "Écouter le micro";
  if (tool.kind === "radio") return "Lancer";
  if (tool.kind === "tap") return "Remettre à zéro";
  return "Lancer";
}

function buildFields(tool, form) {
  if (["chords", "circle", "progressions", "drums", "tap", "live", "radio"].includes(tool.kind)) {
    special(tool, form);
    return;
  }
  const fields = tool.fields || (tool.kind === "speech" || tool.kind === "syllables" ? ["text"] : []);
  for (const field of fields) {
    const label = document.createElement("label");
    label.textContent = LABELS[field] || field;
    let input;
    if (field === "key") input = select(KEYS);
    else if (field === "place") input = select(["café", "boutique", "studio"]);
    else if (field === "style") input = select(["sport", "journal", "radio", "haut-parleur"]);
    else if (field === "mood") input = select(["clair", "sombre", "doux", "vif"]);
    else if (field === "text" || field === "notes" || field === "memory" || field === "idea") {
      input = document.createElement("textarea");
    } else input = document.createElement("input");
    input.name = field;
    if (input.tagName === "INPUT") input.type = "text";
    label.append(input);
    form.append(label);
  }
  if (tool.kind === "robot") {
    form.append(namedField("Effet", select(["anneau", "bits", "vibrato", "chuchotement"], "effect")));
    form.append(namedField("Texte", area("text")));
  }
  if (tool.kind === "sample") form.append(namedField("Tonalité", select(KEYS, "key")));
  if (tool.kind === "pitch" || tool.kind === "autotune") form.append(namedField("Tonalité", select(KEYS, "key")));
  if (tool.kind === "pitch") form.append(namedField("Demi-tons", numberField("semitones", -12, 12, 2)));
  if (tool.kind === "time" && tool.preset === "speed") form.append(namedField("Vitesse", numberField("speed", 0.5, 2, 1.25, 0.05)));
  if (tool.kind === "loop") {
    form.append(namedField("Début (s)", numberField("start", 0, 600, 0, 0.1)));
    form.append(namedField("Fin (s)", numberField("end", 0, 600, 15, 0.1)));
  }
  if (tool.kind === "tags" && tool.preset !== "extract") {
    form.append(namedField("Titre", textField("title")));
    form.append(namedField("Artiste", textField("artist")));
    form.append(namedField("Album", textField("album")));
    form.append(namedField("Paroles", area("lyrics")));
  }
  if (tool.kind === "lrc") {
    form.append(namedField("Paroles ou fichier minuté", area("text")));
    form.append(namedField("Durée (secondes)", numberField("seconds", 1, 3600, 60, 1)));
  }
  if (tool.kind === "abc" || tool.kind === "tab") form.append(namedField(tool.kind === "abc" ? "Notation ABC" : "Tablature", area("text")));
  if (needsFile(tool)) form.append(fileField(tool));
  if (tool.kind === "master" || tool.kind === "mashup" || tool.kind === "mix") form.append(fileField(tool, tool.kind === "master" ? "Référence ou instrumental" : "Deuxième fichier", "file2"));
}

function special(tool, form) {
  if (tool.kind === "tap") {
    const read = document.createElement("strong");
    read.textContent = "0 BPM";
    const times = [];
    const hit = document.createElement("button");
    hit.type = "button";
    hit.textContent = "Tap";
    hit.addEventListener("click", () => {
      const now = performance.now();
      times.push(now);
      while (times.length && now - times[0] > 4000) times.shift();
      if (times.length < 2) return;
      const gaps = times.slice(1).map((time, index) => time - times[index]);
      const average = gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length;
      read.textContent = `${Math.round(60000 / average)} BPM`;
    });
    form.append(hit, read);
    return;
  }
  if (tool.kind === "live") {
    const read = document.createElement("strong");
    read.dataset.live = "1";
    read.textContent = tool.preset === "range" ? "Grave — Aigu" : "Note";
    form.append(read);
    return;
  }
  if (tool.kind === "radio") {
    form.append(namedField("Station", select(["concentration", "sommeil", "nature"], "station")));
    return;
  }
  if (tool.kind === "chords") {
    form.dataset.chord = "1";
    const chosen = new Set();
    const read = document.createElement("strong");
    read.textContent = "Aucune note";
    const row = document.createElement("div");
    row.className = "keys";
    for (let midi = 60; midi < 72; midi += 1) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = noteName(midi);
      button.addEventListener("click", () => {
        if (chosen.has(midi)) chosen.delete(midi);
        else chosen.add(midi);
        button.classList.toggle("on", chosen.has(midi));
        read.textContent = nameChord([...chosen]);
        if (chosen.size) playTone(frequencyOf(midi), 0.4);
      });
      row.append(button);
    }
    const lookup = select(["Do majeur", "La mineur", "Sol majeur", "Ré mineur", "Fa majeur", "Mi mineur"], "lookup");
    form.append(row, read, namedField("Nom connu", lookup));
    return;
  }
  if (tool.kind === "circle") {
    const read = document.createElement("p");
    const row = document.createElement("div");
    row.className = "circle";
    for (const key of KEYS) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = key;
      button.addEventListener("click", () => {
        read.textContent = `${key} · Camelot ${camelot(key) || "—"} · ${nameChord([degreeMidi("I", key), degreeMidi("III", key), degreeMidi("V", key)])}`;
        playTone(frequencyOf(degreeMidi("I", key)), 0.3);
        playTone(frequencyOf(degreeMidi("III", key)), 0.3);
        playTone(frequencyOf(degreeMidi("V", key)), 0.3);
      });
      row.append(button);
    }
    form.append(row, read);
    return;
  }
  if (tool.kind === "progressions") {
    form.append(namedField("Tonalité", select(KEYS, "key")));
    const list = document.createElement("div");
    list.className = "result";
    for (const item of progressions()) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "second";
      button.textContent = item.name;
      button.addEventListener("click", () => {
        const key = form.querySelector("[name='key']")?.value || "C";
        const score = progressionScore(item, key);
        showScore(score, form.parentElement.querySelector(".result"), form.parentElement.querySelector(".status"));
      });
      list.append(button);
    }
    form.append(list);
    return;
  }
  if (tool.kind === "drums") {
    form.dataset.drums = "1";
    const rows = ["Kick", "Caisse", "Charleston", "Clap"];
    const grid = Array.from({ length: 4 }, () => Array(16).fill(false));
    const presets = {
      trap: [[0, 8], [4, 12], [2, 6, 10, 14], []],
      "boom bap": [[0, 8], [4, 12], [0, 4, 8, 12], []],
      drill: [[0, 6, 10], [4, 12], [2, 6, 10, 14], [8]],
      "lo-fi": [[0, 7], [4, 12], [2, 10], []],
    };
    const styles = document.createElement("div");
    styles.className = "actions";
    const steps = document.createElement("div");
    const paint = () => {
      steps.replaceChildren();
      rows.forEach((name, row) => {
        const line = document.createElement("div");
        line.className = "steps";
        const label = document.createElement("span");
        label.textContent = name;
        line.append(label);
        for (let step = 0; step < 16; step += 1) {
          const button = document.createElement("button");
          button.type = "button";
          button.textContent = String(step + 1);
          button.classList.toggle("on", grid[row][step]);
          button.addEventListener("click", () => {
            grid[row][step] = !grid[row][step];
            button.classList.toggle("on", grid[row][step]);
          });
          line.append(button);
        }
        steps.append(line);
      });
    };
    for (const [name, pattern] of Object.entries(presets)) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "second";
      button.textContent = name;
      button.addEventListener("click", () => {
        pattern.forEach((hits, row) => { grid[row] = Array.from({ length: 16 }, (_, index) => hits.includes(index)); });
        paint();
      });
      styles.append(button);
    }
    form.append(styles, steps);
    form.grid = grid;
    paint();
  }
}

async function run(tool, form, result, status) {
  const input = Object.fromEntries(new FormData(form).entries());
  if (tool.kind === "song") {
    const voice = savedVoice();
    const score = composeSong({ ...input, preset: input.place || tool.preset, range: tool.preset === "my-voice" ? voice?.range : null });
    if (tool.preset === "my-voice" && !voice) status.textContent = "Aucune tessiture enregistrée : la mélodie reste dans une étendue moyenne.";
    showScore(score, result, status);
    return;
  }
  if (tool.kind === "arrange" || tool.kind === "extend" || tool.kind === "simplify" || tool.kind === "score-file" || tool.kind === "midi-audio" || tool.kind === "roll") {
    const file = await readFile(form);
    const score = await importDocument(file.name, file.bytes);
    const next = tool.kind === "arrange" ? arrangeScore(score) : tool.kind === "extend" ? extendScore(score) : tool.kind === "simplify" ? simplifyScore(score) : score;
    if (tool.kind === "roll") return showRoll(next, result, status);
    if (tool.preset === "xml-midi" || tool.preset === "pdf-midi" || tool.kind === "midi-audio") {
      showScore(next, result, status);
      if (tool.preset === "pdf-xml") result.append(downloadButton("partition.musicxml", new TextEncoder().encode(exportMusicXml(next)), "application/xml"));
      return;
    }
    showScore(next, result, status);
    if (tool.preset === "pdf-xml") result.append(downloadButton("partition.musicxml", new TextEncoder().encode(exportMusicXml(next)), "application/xml"));
    return;
  }
  if (tool.kind === "hum" || tool.kind === "voice" || tool.kind === "live" || tool.kind === "transcribe") return microphone(tool, input, result, status);
  if (tool.kind === "image-song") return imageSong(form, result, status);
  if (tool.kind === "speech") return speakText(tool, input, result, status);
  if (tool.kind === "robot") return robot(input, result, status);
  if (tool.kind === "pdf-read" || tool.kind === "image-read") return readDocument(tool, form, result, status);
  if (tool.kind === "story" || tool.kind === "storybook") return tell(tool, input, result, status);
  if (tool.kind === "radio") return startRadio(input.station || "concentration", status);
  if (tool.kind === "sample") return samples(tool, input, result, status);
  if (tool.kind === "drums") return playDrums(form, result, status);
  if (tool.kind === "master" || tool.kind === "mashup" || tool.kind === "mix" || tool.kind === "autotune" || tool.kind === "pitch" || tool.kind === "time" || tool.kind === "loop" || tool.kind === "separate" || tool.kind === "analyze" || tool.kind === "convert" || tool.kind === "cover" || tool.kind === "audio-midi") {
    return audioTool(tool, form, input, result, status);
  }
  if (tool.kind === "tags") return tags(tool, form, input, result, status);
  if (tool.kind === "syllables") return showText(countSyllables(input.text || "").map((line) => `${line.total} · ${line.line}`).join("\n") || "0", result, status);
  if (tool.kind === "writer") return writeCopy(tool, input, result, status);
  if (tool.kind === "lrc") return lyricsFile(tool, input, result, status);
  if (tool.kind === "art") return drawCover(input.title || "Lutrin", result, status);
  if (tool.kind === "scan") return scan(form, result, status);
  if (tool.kind === "abc") return abc(input.text || "", result, status);
  if (tool.kind === "tab") return tab(input.text || "", result, status);
  if (tool.kind === "lyric-video" || tool.kind === "visualizer") return visuals(tool, form, input, result, status);
  if (tool.kind === "chords" || tool.kind === "circle" || tool.kind === "progressions" || tool.kind === "tap") {
    status.textContent = "Choisissez une note, une tonalité ou tapez le tempo.";
    return;
  }
  status.textContent = "Cet outil est prêt.";
}

function showScore(score, result, status) {
  status.textContent = `${score.title} · ${score.measures.length} mesures`;
  const play = document.createElement("button");
  play.type = "button";
  play.textContent = "Écouter ici";
  play.addEventListener("click", () => playScore(score));
  const midi = downloadButton("chanson.mid", exportMidi(score), "audio/midi");
  const xml = downloadButton("chanson.musicxml", new TextEncoder().encode(exportMusicXml(score)), "application/xml");
  xml.classList.add("second");
  const open = document.createElement("button");
  open.type = "button";
  open.textContent = "Ouvrir dans l'éditeur";
  open.addEventListener("click", () => sendToEditor(score));
  result.append(play, midi, xml, open);
}

async function sendToEditor(score) {
  const bytes = new TextEncoder().encode(JSON.stringify(score));
  await new Promise((resolve, reject) => {
    const request = indexedDB.open("lutrin-inbox", 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains("files")) request.result.createObjectStore("files");
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const tx = request.result.transaction("files", "readwrite");
      tx.objectStore("files").put({ name: "chant.json", bytes: bytes.buffer.slice(0) }, "pdf");
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    };
  });
  location.href = "/ecrire/";
}

function playScore(score) {
  const ctx = context();
  const timeline = buildTimeline(score);
  const seconds = (60 / (score.tempo || 96)) / 96;
  const now = ctx.currentTime + 0.08;
  for (const item of timeline.items) {
    if (item.event.rest) continue;
    for (const pitch of item.event.pitches || []) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = item.clef === "percussion" ? "square" : "triangle";
      osc.frequency.value = item.clef === "percussion" ? frequencyOf(midiOf(pitch, "C")) : frequencyOf(midiOf(pitch, score.keySignature));
      const start = now + item.start * seconds;
      const end = start + Math.max(0.06, item.duration * seconds * 0.92);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(item.clef === "percussion" ? 0.05 : 0.07, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(end + 0.02);
    }
  }
}

function playTone(freq, duration) {
  const ctx = context();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.frequency.value = freq;
  osc.type = "triangle";
  const start = ctx.currentTime;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(0.08, start + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

async function imageSong(form, result, status) {
  const file = form.querySelector("input[type=file]")?.files?.[0];
  if (!file) throw new Error("fichier");
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(bitmap, 0, 0, 16, 16);
  const data = ctx.getImageData(0, 0, 16, 16).data;
  let red = 0;
  let green = 0;
  let blue = 0;
  for (let index = 0; index < data.length; index += 4) {
    red += data[index];
    green += data[index + 1];
    blue += data[index + 2];
  }
  const count = data.length / 4;
  red /= count;
  green /= count;
  blue /= count;
  const bright = (red + green + blue) / 3;
  const preset = blue > red && blue > green ? "hymn" : red > green + 30 ? (bright > 140 ? "birthday" : "metal") : green > red ? "kids" : bright < 90 ? "lullaby" : "pop";
  const score = composeSong({ preset, title: file.name.replace(/\.[^.]+$/, ""), text: preset });
  status.textContent = `Climat lu dans l'image : ${preset}.`;
  showScore(score, result, status);
}

function speakText(tool, input, result, status) {
  const preset = tool.preset;
  const text = preset === "business"
    ? `Bonjour, vous êtes bien chez ${input.name || "notre équipe"}. Nous ne pouvons pas répondre pour le moment. Laissez un message après le signal.`
    : preset === "santa"
      ? `${input.name || "mon enfant"}. ${input.text || "Joyeux Noël."}`
      : input.text || "";
  if (!text.trim()) throw new Error("texte");
  const languages = { es: "es-ES", ja: "ja-JP", zh: "zh-CN", ko: "ko-KR", de: "de-DE", pt: "pt-PT", fr: "fr-FR", santa: "fr-FR", announcer: "fr-FR", business: "fr-FR", story: "fr-FR" };
  const utter = new SpeechSynthesisUtterance(text.replace(/\[[^\]]+\]/g, ""));
  utter.lang = languages[preset] || "fr-FR";
  if (preset === "santa") { utter.pitch = 0.55; utter.rate = 0.82; }
  if (preset === "announcer") {
    utter.rate = input.style === "sport" ? 1.15 : input.style === "haut-parleur" ? 0.9 : 1;
    utter.pitch = input.style === "journal" ? 0.8 : 0.95;
  }
  const emotion = String(input.text || "").match(/\[(joyeux|triste|calme|fort)\]/);
  if (emotion?.[1] === "joyeux") { utter.pitch = 1.35; utter.rate = 1.08; }
  if (emotion?.[1] === "triste") { utter.pitch = 0.75; utter.rate = 0.86; }
  if (emotion?.[1] === "calme") utter.rate = 0.82;
  if (emotion?.[1] === "fort") { utter.pitch = 0.9; utter.rate = 1.04; }
  const voices = speechSynthesis.getVoices().filter((voice) => voice.lang.toLowerCase().startsWith(utter.lang.slice(0, 2)));
  if (voices[0]) utter.voice = voices[0];
  speechSynthesis.cancel();
  speechSynthesis.speak(utter);
  status.textContent = voices[0] ? `Voix du navigateur : ${voices[0].name}.` : "Cette langue n'a pas de voix installée. Le navigateur lit avec sa voix par défaut.";
  result.append(document.createTextNode(text));
}

function robot(input, result, status) {
  const effect = { anneau: "ring", bits: "bitcrush", vibrato: "vibrato", chuchotement: "whisper" }[input.effect] || "ring";
  const spoken = speakRobot(input.text || "Bonjour", effect);
  playBuffer(spoken);
  result.append(downloadButton("robot.wav", encodeWav(spoken.channels, spoken.sampleRate), "audio/wav"));
  result.append(downloadButton("robot.mp3", encodeMp3(spoken.channels, spoken.sampleRate), "audio/mpeg"));
  status.textContent = "La voix robot est prête.";
}

async function readDocument(tool, form, result, status) {
  const file = await readFile(form);
  const text = file.name.toLowerCase().endsWith(".pdf") || tool.kind === "pdf-read" ? await pdfPlainText(file.bytes) : "";
  if (!text) {
    status.textContent = "Aucun texte numérique dans ce fichier. Un scan ou une photo n'est pas lu.";
    return;
  }
  speakText({ preset: "fr" }, { text: text.slice(0, 800) }, result, status);
  const score = composeSong({ preset: "story", title: file.name, text: text.slice(0, 180) });
  showScore(score, result, status);
}

function tell(tool, input, result, status) {
  const pages = storyText({ name: input.name, idea: input.idea, tone: tool.preset === "kids" ? "kids" : "bedtime" });
  speakText({ preset: "story" }, { text: pages.join(" ") }, result, status);
  if (tool.kind === "storybook") {
    const wrap = document.createElement("div");
    wrap.className = "pages";
    pages.forEach((page, index) => {
      const card = document.createElement("article");
      card.className = "page-card";
      card.append(scene(index), document.createTextNode(page));
      const again = document.createElement("button");
      again.type = "button";
      again.className = "second";
      again.textContent = "Lire cette page";
      again.addEventListener("click", () => speakText({ preset: "story" }, { text: page }, result, status));
      card.append(again);
      wrap.append(card);
    });
    result.append(wrap);
  } else {
    showText(pages.join("\n\n"), result, status);
  }
  if (tool.preset === "bedtime") showScore(composeSong({ preset: "lullaby", name: input.name, title: `Berceuse de ${input.name || "ce soir"}` }), result, status);
}

function scene(index) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 120 80");
  const sky = document.createElementNS("http://www.w3.org/2000/svg", "rect");
  sky.setAttribute("width", "120");
  sky.setAttribute("height", "80");
  sky.setAttribute("fill", index % 2 ? "#1d3b4a" : "#f3eee4");
  const mark = document.createElementNS("http://www.w3.org/2000/svg", "circle");
  mark.setAttribute("cx", String(30 + index * 18));
  mark.setAttribute("cy", String(24 + (index % 2) * 10));
  mark.setAttribute("r", "10");
  mark.setAttribute("fill", "#8c2f2a");
  svg.append(sky, mark);
  return svg;
}

async function microphone(tool, input, result, status) {
  if (tool.kind === "transcribe") return transcribe(result, status);
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  if (tool.kind === "live") return livePitch(tool, stream, result, status);
  const recorder = voiceRecorder(stream);
  const chunks = [];
  recorder.addEventListener("dataavailable", (event) => {
    if (event.data?.size) chunks.push(event.data);
  });
  const done = new Promise((resolve) => recorder.addEventListener("stop", resolve));
  recorder.start(250);
  status.textContent = "Enregistrement… encore 6 secondes.";
  await wait(6000);
  if (recorder.state === "recording") recorder.requestData();
  recorder.stop();
  stream.getTracks().forEach((track) => track.stop());
  await done;
  const type = recorder.mimeType || chunks[0]?.type || "audio/webm";
  const blob = new Blob(chunks, { type });
  const decoded = await decodeBlob(blob);
  if (tool.kind === "voice") {
    const notes = melodyMidi(decoded, 0.1).filter((note) => note);
    const range = notes.length ? [Math.min(...notes), Math.max(...notes)] : [57, 76];
    const bytes = await blob.arrayBuffer();
    await saveVoiceTake({ range, at: Date.now(), type, bytes });
    showVoiceTake(result, { range, type, bytes }, decoded.channels[0]);
    status.textContent = `Votre voix est gardée : ${voiceRangeLabel(range)}.`;
    result.scrollIntoView({ block: "nearest" });
    return;
  }
  const score = composeSong({ preset: "pop", title: "Fredonnement", melody: melodyMidi(decoded, 0.25), key: input.key || "C" });
  showScore(score, result, status);
}

function livePitch(tool, stream, result, status) {
  const ctx = context();
  const source = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 2048;
  source.connect(analyser);
  const frame = new Float32Array(analyser.fftSize);
  const lows = [];
  const highs = [];
  let stopped = false;
  const stop = document.createElement("button");
  stop.type = "button";
  stop.className = "second";
  stop.textContent = "Arrêter";
  stop.addEventListener("click", () => { stopped = true; stream.getTracks().forEach((track) => track.stop()); });
  result.append(stop);
  const tick = () => {
    if (stopped) return;
    analyser.getFloatTimeDomainData(frame);
    const freq = pitchOf(frame, ctx.sampleRate);
    const read = document.querySelector("[data-live]");
    if (freq > 70 && read) {
      const midi = Math.round(69 + 12 * Math.log2(freq / 440));
      if (tool.preset === "range") {
        lows.push(midi);
        highs.push(midi);
        read.textContent = `${noteName(Math.min(...lows))} – ${noteName(Math.max(...highs))}`;
      } else read.textContent = noteName(midi);
    }
    requestAnimationFrame(tick);
  };
  status.textContent = "Le micro écoute.";
  tick();
}

function transcribe(result, status) {
  const Recognition = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
  if (!Recognition) {
    status.textContent = "Ce navigateur ne transcrit pas le micro.";
    return;
  }
  const recognition = new Recognition();
  recognition.lang = "fr-FR";
  recognition.continuous = true;
  const started = performance.now();
  const cues = [];
  recognition.onresult = (event) => {
    const said = event.results[event.results.length - 1];
    if (!said.isFinal) return;
    const end = (performance.now() - started) / 1000;
    cues.push({ start: Math.max(0, end - 3), end, text: said[0].transcript.trim() });
    status.textContent = cues.map((cue) => cue.text).join(" ");
  };
  recognition.start();
  status.textContent = "Parlez. La transcription s'arrête au bout de 12 secondes.";
  wait(12000).then(() => {
    recognition.stop();
    const text = cues.map((cue) => cue.text).join("\n");
    result.append(downloadButton("transcription.txt", new TextEncoder().encode(text), "text/plain"));
    result.append(downloadButton("transcription.srt", new TextEncoder().encode(formatSrt(cues)), "text/plain"));
    result.append(downloadButton("transcription.vtt", new TextEncoder().encode(formatVtt(cues)), "text/vtt"));
  });
}

function startRadio(station, status) {
  if (stopRadio) stopRadio();
  const ctx = context();
  const name = station === "sommeil" ? "sleep" : station === "nature" ? "nature" : "focus";
  if (name === "nature") {
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let index = 0; index < data.length; index += 1) {
      last = (last + (Math.random() * 2 - 1) * 0.05) * 0.96;
      data[index] = last;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 700;
    const gain = ctx.createGain();
    gain.gain.value = 0.2;
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start();
    stopRadio = () => source.stop();
  } else {
    const events = radioNotes(name, 32);
    const nodes = [];
    const now = ctx.currentTime + 0.05;
    for (const note of events) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = note.freq;
      gain.gain.setValueAtTime(0.0001, now + note.start);
      gain.gain.exponentialRampToValueAtTime(note.gain, now + note.start + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + note.start + note.duration);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + note.start);
      osc.stop(now + note.start + note.duration + 0.05);
      nodes.push(osc);
    }
    stopRadio = () => nodes.forEach((osc) => osc.stop());
  }
  status.textContent = "La radio joue dans cette page. Relancez pour changer de station, ou fermez l'onglet pour tout arrêter.";
}

function samples(tool, input, result, status) {
  const midi = degreeMidi("I", input.key || "C");
  const kinds = tool.preset === "808"
    ? [["808", "808", midi], ["boucle", "loop", midi]]
    : [["batterie", "kick", 48], ["caisse", "snare", 38], ["voix", "chop", 64], ["effet", "fx", 72]];
  for (const [label, kind, note] of kinds) {
    const audio = oneShot(kind, note);
    result.append(downloadButton(`${label}.wav`, encodeWav(audio.channels, audio.sampleRate), "audio/wav"));
  }
  status.textContent = "Échantillons prêts.";
}

function playDrums(form, result, status) {
  const grid = form.grid || [];
  const drums = [36, 38, 42, 39];
  const score = createScore();
  score.title = "Beat";
  score.tempo = 96;
  score.staves = [{ id: "drums", clef: "percussion", name: "Batterie", instrument: "percussion", rank: 1 }];
  score.measures = [];
  for (let bar = 0; bar < 2; bar += 1) {
    const measure = blankMeasure(score);
    const events = [];
    for (let step = 0; step < 16; step += 1) {
      const hit = drums.find((_, row) => grid[row]?.[step]);
      events.push(hit ? makeEvent({ duration: "16", pitches: [pitchFromMidi(hit, "C")] }) : makeEvent({ rest: true, duration: "16", pitches: [] }));
    }
    measure.events.drums = events;
    score.measures.push(measure);
  }
  showScore(score, result, status);
  status.textContent = "Le beat est prêt.";
}

async function audioTool(tool, form, input, result, status) {
  const file = await readFile(form);
  const audio = await decodeBytes(file.bytes);
  if (tool.kind === "analyze") {
    const tempo = detectTempo(audio);
    const key = detectKey(audio);
    status.textContent = `${tempo} BPM · ${key} · Camelot ${camelot(key) || "—"}. Estimation sur le début du fichier.`;
    return;
  }
  if (tool.kind === "audio-midi" || tool.kind === "cover") {
    const melody = melodyMidi(audio, tool.preset === "guitar" ? 0.12 : 0.2);
    const score = tool.kind === "cover"
      ? composeSong({ preset: "choir", title: file.name, melody, range: savedVoice()?.range })
      : composeSong({ preset: "melody", title: file.name, melody, key: "C" });
    showScore(score, result, status);
    return;
  }
  let outputs = [];
  if (tool.kind === "separate") outputs = separate(audio, tool.preset === "uvr" || tool.preset === "stems" || tool.preset === "video" ? "stems" : tool.preset);
  if (tool.kind === "autotune") outputs = [{ name: "accordé", ...autotune(audio, input.key || "C") }];
  if (tool.kind === "pitch") outputs = [{ name: "transposé", channels: audio.channels.map((channel) => pitchShift(channel, Number(input.semitones || 0))), sampleRate: audio.sampleRate }];
  if (tool.kind === "time") {
    const speed = tool.preset === "nightcore" ? 1.25 : Number(input.speed || 1);
    const channels = audio.channels.map((channel) => (tool.preset === "nightcore" ? resampleStretch(channel, speed) : timeStretch(channel, speed)));
    outputs = [{ name: tool.preset === "nightcore" ? "nightcore" : "vitesse", channels, sampleRate: audio.sampleRate }];
  }
  if (tool.kind === "loop") outputs = [{ name: "boucle", ...loopAudio(audio, Number(input.start || 0), Number(input.end || 15)) }];
  if (tool.kind === "convert") outputs = [{ name: "audio", ...audio }];
  if (tool.kind === "master" || tool.kind === "mashup" || tool.kind === "mix") {
    const other = await readNamed(form, "file2");
    const second = other ? await decodeBytes(other.bytes) : null;
    if (!second) throw new Error("fichier");
    if (tool.kind === "master") outputs = [{ name: "master", ...matchLoudness(audio, second) }];
    if (tool.kind === "mashup") {
      const vocal = separate(audio, "isolate")[0];
      const bed = separate(second, "karaoke")[0];
      outputs = [{ name: "mashup", ...mix([vocal, bed], [0.8, 0.7]) }];
    }
    if (tool.kind === "mix") outputs = [{ name: "mix", ...mix([audio, second], tool.preset === "vocal" ? [0.9, 0.6] : [0.7, 0.7]) }];
  }
  for (const output of outputs) {
    const safe = output.name.replace(/\s+/g, "-").toLowerCase();
    result.append(downloadButton(`${safe}.wav`, encodeWav(output.channels, output.sampleRate), "audio/wav"));
    if (tool.preset !== "mp3-wav") result.append(downloadButton(`${safe}.mp3`, encodeMp3(output.channels, output.sampleRate, tool.preset === "compress" ? 96 : 160), "audio/mpeg"));
    const listen = document.createElement("button");
    listen.type = "button";
    listen.className = "second";
    listen.textContent = `Écouter ${output.name}`;
    listen.addEventListener("click", () => playBuffer(output));
    result.append(listen);
  }
  status.textContent = outputs.length ? "Fichiers prêts. Ils n'ont pas quitté cette page." : "Rien à écrire.";
}

function resampleStretch(channel, speed) {
  const length = Math.max(1, Math.floor(channel.length / speed));
  const out = new Float32Array(length);
  for (let index = 0; index < length; index += 1) out[index] = channel[Math.min(channel.length - 1, Math.floor(index * speed))] || 0;
  return out;
}

async function tags(tool, form, input, result, status) {
  const file = await readFile(form);
  if (tool.preset === "extract") {
    const found = readId3(file.bytes);
    showText(found.lyrics || found.title || "Aucune parole dans ce fichier.", result, status);
    return;
  }
  const current = readId3(file.bytes);
  const next = writeId3(file.bytes, {
    title: input.title || current.title,
    artist: input.artist || current.artist,
    album: input.album || current.album,
    lyrics: input.lyrics || current.lyrics,
  });
  result.append(downloadButton("morceau.mp3", next, "audio/mpeg"));
  status.textContent = "Étiquettes réécrites.";
}

function writeCopy(tool, input, result, status) {
  if (tool.preset === "analyze") {
    const found = analyzeLyrics(input.text || "");
    showText(`${found.lines} lignes, ${found.syllables} syllabes.\nThèmes : ${found.themes.join(", ") || "—"}\nRefrain : ${found.chorus.join(" / ") || "aucune ligne répétée"}`, result, status);
    return;
  }
  if (tool.preset === "rap") {
    showText(rapLines(input.topic || input.text), result, status);
    return;
  }
  showText(nameIdeas(tool.preset, input.genre, input.mood).join("\n"), result, status);
}

function lyricsFile(tool, input, result, status) {
  const parsed = parseCues(input.text || "");
  const cues = tool.preset === "fix" ? scaleCues(parsed, Number(input.seconds || 60)) : parsed.length ? parsed : timedLines(input.text || "", Number(input.seconds || 60));
  if (tool.preset === "srt" || tool.preset === "convert") result.append(downloadButton("paroles.srt", new TextEncoder().encode(formatSrt(cues)), "text/plain"));
  result.append(downloadButton("paroles.lrc", new TextEncoder().encode(formatLrc(cues)), "text/plain"));
  result.append(downloadButton("paroles.ttml", new TextEncoder().encode(formatTtml(cues)), "application/xml"));
  result.append(downloadButton("paroles.vtt", new TextEncoder().encode(formatVtt(cues)), "text/vtt"));
  status.textContent = `${cues.length} lignes minutées.`;
}

function drawCover(title, result, status) {
  const pixels = coverPixels(title, 80);
  const canvas = document.createElement("canvas");
  canvas.width = 800;
  canvas.height = 800;
  const ctx = canvas.getContext("2d");
  const image = ctx.createImageData(80, 80);
  image.data.set(pixels);
  const small = document.createElement("canvas");
  small.width = 80;
  small.height = 80;
  small.getContext("2d").putImageData(image, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(small, 0, 0, 800, 800);
  ctx.fillStyle = "#fffaf2";
  ctx.font = "64px Outfit, sans-serif";
  ctx.fillText(title, 48, 720);
  canvas.toBlob((blob) => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "pochette.png";
    link.textContent = "Télécharger la pochette";
    result.append(canvas, link);
  });
  status.textContent = "Pochette dessinée à partir du titre.";
}

async function scan(form, result, status) {
  const file = form.querySelector("input[type=file]")?.files?.[0];
  if (!file) throw new Error("fichier");
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(bitmap, 0, 0);
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  let min = 255;
  let max = 0;
  for (let index = 0; index < image.data.length; index += 4) {
    const tone = image.data[index] * 0.3 + image.data[index + 1] * 0.59 + image.data[index + 2] * 0.11;
    min = Math.min(min, tone);
    max = Math.max(max, tone);
  }
  const span = Math.max(1, max - min);
  for (let index = 0; index < image.data.length; index += 4) {
    const tone = image.data[index] * 0.3 + image.data[index + 1] * 0.59 + image.data[index + 2] * 0.11;
    const value = Math.max(0, Math.min(255, ((tone - min) / span) * 255));
    image.data[index] = value;
    image.data[index + 1] = value;
    image.data[index + 2] = value;
  }
  ctx.putImageData(image, 0, 0);
  result.append(canvas);
  status.textContent = "Contraste renforcé. Les notes de la photo ne sont pas lues.";
}

function abc(text, result, status) {
  const parsed = abcNotes(text);
  if (!parsed.notes.length) throw new Error("texte");
  const score = lineFrom(parsed.notes.map((note) => ({ ...note })), parsed.key);
  showScore(score, result, status);
}

function tab(text, result, status) {
  const notes = tabNotes(text);
  if (!notes.length) throw new Error("texte");
  const score = composeSong({ preset: "melody", title: "Tablature", melody: notes, key: "C" });
  showScore(score, result, status);
}

function lineFrom(notes, key) {
  const score = createScore();
  score.title = "ABC";
  score.keySignature = key || "C";
  score.measures = [];
  let measure = blankMeasure(score);
  let used = 0;
  const stave = score.staves[0].id;
  for (const note of notes) {
    measure.events[stave].push(makeEvent({ duration: note.duration || "q", pitches: [{ step: note.step, octave: note.octave, accidental: note.accidental }] }));
    used += note.duration === "h" ? 192 : note.duration === "8" ? 48 : 96;
    if (used >= 384) {
      score.measures.push(measure);
      measure = blankMeasure(score);
      used = 0;
    }
  }
  if (used) score.measures.push(measure);
  if (!score.measures.length) score.measures.push(blankMeasure(score));
  score.measures[score.measures.length - 1].endBar = "final";
  return score;
}

async function visuals(tool, form, input, result, status) {
  const canvas = document.createElement("canvas");
  canvas.width = 960;
  canvas.height = 540;
  const ctx = canvas.getContext("2d");
  result.append(canvas);
  const file = form.querySelector("input[type=file]")?.files?.[0];
  const element = new Audio();
  if (file) element.src = URL.createObjectURL(file);
  const audioCtx = context();
  const source = audioCtx.createMediaElementSource(element);
  const analyser = audioCtx.createAnalyser();
  analyser.fftSize = 256;
  source.connect(analyser);
  analyser.connect(audioCtx.destination);
  const bins = new Uint8Array(analyser.frequencyBinCount);
  const lines = String(input.text || "").split(/\n/).filter(Boolean);
  let frame = 0;
  const draw = () => {
    frame += 1;
    analyser.getByteFrequencyData(bins);
    ctx.fillStyle = "#221c16";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    bins.forEach((value, index) => {
      ctx.fillStyle = "#8c2f2a";
      ctx.fillRect(index * 8, canvas.height - value, 6, value);
    });
    if (tool.kind === "lyric-video" && lines.length) {
      ctx.fillStyle = "#fffaf2";
      ctx.font = "42px Outfit, sans-serif";
      ctx.fillText(lines[Math.floor(frame / 90) % lines.length], 48, 120);
    }
    if (!element.paused) requestAnimationFrame(draw);
  };
  if (file) {
    await element.play();
    draw();
    status.textContent = "Lecture. L'image reste dans cette page.";
  } else status.textContent = "Ajoutez un fichier audio pour voir le dessin.";
}

function progressionScore(item, key) {
  const score = createScore();
  score.title = item.name.slice(0, 60);
  score.keySignature = key;
  score.tempo = 96;
  score.measures = [];
  const stave = score.staves[0].id;
  for (const degree of item.degrees) {
    const measure = blankMeasure(score);
    const root = degreeMidi(degree.replace(/[^IVivb]/g, "") || degree, key);
    const third = root + (degree === degree.toLowerCase() ? 3 : 4);
    measure.events[stave] = [makeEvent({
      duration: "w",
      pitches: [pitchFromMidi(root, key), pitchFromMidi(third, key), pitchFromMidi(root + 7, key)],
    })];
    score.measures.push(measure);
  }
  score.measures[score.measures.length - 1].endBar = "final";
  return score;
}

function showRoll(score, result, status) {
  const stave = score.staves[0];
  const list = document.createElement("div");
  list.className = "result";
  for (const measure of score.measures) {
    for (const event of measure.events[stave.id] || []) {
      if (event.rest || !event.pitches?.length) continue;
      const row = document.createElement("div");
      row.className = "actions";
      const label = document.createElement("span");
      const paint = () => { label.textContent = event.pitches.map((pitch) => `${pitch.step}${pitch.accidental || ""}${pitch.octave}`).join(" "); };
      paint();
      const up = document.createElement("button");
      up.type = "button";
      up.className = "second";
      up.textContent = "Monter";
      const down = document.createElement("button");
      down.type = "button";
      down.className = "second";
      down.textContent = "Descendre";
      const shift = (delta) => {
        const midi = Math.max(24, Math.min(96, midiOf(event.pitches[0], score.keySignature) + delta));
        event.pitches[0] = pitchFromMidi(midi, score.keySignature);
        paint();
      };
      up.addEventListener("click", () => shift(1));
      down.addEventListener("click", () => shift(-1));
      row.append(down, label, up);
      list.append(row);
    }
  }
  result.append(list);
  showScore(score, result, status);
  status.textContent = "Montez ou descendez une note, puis exportez.";
}

function showText(text, result, status) {
  const block = document.createElement("pre");
  block.textContent = text;
  result.append(block);
  status.textContent = "Texte prêt.";
}

function needsFile(tool) {
  return ["arrange", "extend", "simplify", "score-file", "midi-audio", "roll", "image-song", "pdf-read", "image-read", "master", "mashup", "mix", "autotune", "pitch", "time", "loop", "separate", "analyze", "convert", "cover", "audio-midi", "tags", "scan", "lyric-video", "visualizer"].includes(tool.kind);
}

function fileField(tool, label = "Fichier", name = "file") {
  const field = document.createElement("label");
  field.textContent = label;
  const input = document.createElement("input");
  input.type = "file";
  input.name = name;
  input.accept = acceptOf(tool);
  field.append(input);
  return field;
}

function acceptOf(tool) {
  if (tool.kind === "image-song" || tool.kind === "image-read" || tool.kind === "scan") return "image/*,.pdf";
  if (tool.kind === "pdf-read" || tool.preset === "pdf-xml" || tool.preset === "pdf-midi" || tool.preset === "sheet") return ".pdf,.xml,.musicxml,.mid,.midi,.mxl";
  if (tool.kind === "score-file" || tool.kind === "arrange" || tool.kind === "extend" || tool.kind === "simplify" || tool.kind === "roll" || tool.kind === "midi-audio") return ".mid,.midi,.xml,.musicxml,.mxl,.pdf";
  if (tool.preset === "video" || tool.kind === "lyric-video") return "audio/*,video/*";
  return "audio/*,.mp3,.wav,.m4a,.ogg,.flac";
}

function namedField(label, input) {
  const field = document.createElement("label");
  field.textContent = label;
  field.append(input);
  return field;
}

function select(values, name = "key") {
  const input = document.createElement("select");
  input.name = name;
  for (const value of values) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = value;
    input.append(option);
  }
  return input;
}

function textField(name) {
  const input = document.createElement("input");
  input.name = name;
  input.type = "text";
  return input;
}

function area(name) {
  const input = document.createElement("textarea");
  input.name = name;
  return input;
}

function numberField(name, min, max, value, step = 1) {
  const input = document.createElement("input");
  input.name = name;
  input.type = "number";
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  input.value = String(value);
  return input;
}

function downloadButton(name, bytes, type) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([bytes], { type }));
  link.download = name;
  link.textContent = name;
  return link;
}

async function readFile(form) {
  return readNamed(form, "file");
}

async function readNamed(form, name) {
  const file = form.querySelector(`[name='${name}']`)?.files?.[0];
  if (!file) throw new Error("fichier");
  const bytes = new Uint8Array(await file.arrayBuffer());
  return { name: file.name, bytes };
}

async function decodeBytes(bytes) {
  const ctx = context();
  const copy = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const audio = await ctx.decodeAudioData(copy);
  const channels = [];
  for (let index = 0; index < audio.numberOfChannels; index += 1) channels.push(new Float32Array(audio.getChannelData(index)));
  const cap = audio.sampleRate * 180;
  return { sampleRate: audio.sampleRate, channels: channels.map((channel) => (channel.length > cap ? channel.slice(0, cap) : channel)) };
}

async function decodeBlob(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  return decodeBytes(bytes);
}

function playBuffer(audio) {
  const ctx = context();
  const buffer = ctx.createBuffer(audio.channels.length, audio.channels[0].length, audio.sampleRate);
  audio.channels.forEach((channel, index) => buffer.copyToChannel(channel, index));
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(ctx.destination);
  source.start();
}

function context() {
  if (!audioContext) audioContext = new AudioContext();
  if (audioContext.state === "suspended") audioContext.resume();
  return audioContext;
}

function savedVoice() {
  try { return JSON.parse(localStorage.getItem(VOICE_KEY) || "null"); } catch { return null; }
}

function voiceRecorder(stream) {
  const types = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm"];
  const mime = types.find((type) => globalThis.MediaRecorder?.isTypeSupported?.(type));
  return mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
}

function showVoiceTake(result, take, channel) {
  result.replaceChildren();
  const label = document.createElement("p");
  label.className = "voice-kept";
  label.textContent = take.range ? `Ma voix : ${voiceRangeLabel(take.range)}.` : "Ma voix enregistrée.";
  result.append(label);
  if (channel?.length) {
    const canvas = document.createElement("canvas");
    canvas.className = "voice-wave";
    canvas.width = 640;
    canvas.height = 88;
    canvas.setAttribute("aria-label", "Forme de la voix enregistrée");
    drawVoiceWave(canvas, channel);
    result.append(canvas);
  }
  if (take.bytes) {
    const audio = document.createElement("audio");
    audio.controls = true;
    audio.preload = "metadata";
    audio.src = URL.createObjectURL(new Blob([take.bytes], { type: take.type || "audio/webm" }));
    audio.setAttribute("aria-label", "Écouter ma voix enregistrée");
    result.append(audio);
  }
}

function drawVoiceWave(canvas, channel) {
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fffaf2";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = "#8c2f2a";
  ctx.beginPath();
  const step = Math.max(1, Math.floor(channel.length / canvas.width));
  for (let x = 0; x < canvas.width; x += 1) {
    let min = 1;
    let max = -1;
    for (let index = 0; index < step; index += 1) {
      const value = channel[x * step + index] || 0;
      if (value < min) min = value;
      if (value > max) max = value;
    }
    const y1 = ((1 - max) * canvas.height) / 2;
    const y2 = ((1 - min) * canvas.height) / 2;
    ctx.moveTo(x + 0.5, y1);
    ctx.lineTo(x + 0.5, Math.max(y1 + 1, y2));
  }
  ctx.stroke();
}

async function showSavedVoice(result, status) {
  const take = await loadVoiceTake();
  if (!take) return;
  let channel = null;
  if (take.bytes) {
    try {
      const decoded = await decodeBytes(new Uint8Array(take.bytes));
      channel = decoded.channels[0];
    } catch {
      channel = null;
    }
  }
  showVoiceTake(result, take, channel);
  if (take.range) status.textContent = `Voix déjà gardée : ${voiceRangeLabel(take.range)}.`;
}

function messageOf(error) {
  if (error?.message === "fichier") return "Choisissez un fichier.";
  if (error?.message === "texte") return "Écrivez d'abord le texte.";
  if (error?.message === "pdf") return "Ce PDF ne contient pas la musique.";
  if (error?.name === "NotAllowedError") return "Le micro est bloqué.";
  return "Ce fichier n'a pas pu être lu.";
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

if (typeof document !== "undefined") boot();
