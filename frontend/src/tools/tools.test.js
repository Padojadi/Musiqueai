import assert from "node:assert/strict";
import test from "node:test";
import { TOOLS } from "./catalog.js";
import { HANDLED } from "./page.js";
import { arrangeScore, composeSong, extendScore, PRESETS } from "./compose.js";
import { exportMidi } from "../midi.js";
import { eventUnits, frequencyOf, measureUnits, midiOf } from "../theory.js";
import { placePitch, playedInstrument, singerIdFor } from "../voice.js";
import {
  analyzeLyrics,
  camelot,
  countSyllables,
  formatSrt,
  nameChord,
  parseCues,
  progressions,
  scaleCues,
  syllableWord,
} from "./words.js";
import { encodeMp3, encodeWav, pitchShift, separate, timeStretch } from "./audio.js";

const ENGLISH = [
  "MIDI to Song", "Hum to Song", "AI Song Extender", "Personalized Song Gift", "Devotional Song Generator",
  "AI Choir Generator", "Political Campaign Song Generator", "AI Voice Cloning", "Song Generator with My Voice",
  "Text to Song", "Lyrics to Song", "Image to Music", "AI Rap Generator", "AI Country Song Generator",
  "AI Metal Song Generator", "AI Birthday Song Generator", "Diss Track Generator", "8-Bit Music Generator",
  "AI Jingle Generator", "Voicemail Greeting Generator", "Text to Speech", "Robot Voice Generator",
  "PDF to Audio", "Image to Speech", "Santa Voice Generator", "Announcer Voice Generator",
  "Business Voicemail Greeting", "AI Bedtime Story Generator", "Storyteller Voice Generator",
  "AI Story Generator for Kids", "AI Storybook Maker", "Audio to Text", "Audio to SRT", "Video to SRT",
  "Spanish Text to Speech", "Japanese Text to Speech", "Chinese Text to Speech", "French Text to Speech",
  "Korean Text to Speech", "German Text to Speech", "Portuguese Text to Speech", "Phonk Maker",
  "Gymnastics Floor Music", "Cheer Music Maker", "AI Beat Maker", "AI Instrumental Generator",
  "Story to Song", "AI Kids Song Generator", "Classroom Song Maker", "AI Lullaby Generator",
  "AI Christmas Song Generator", "Singing Birthday Card", "Notes to Song", "Rap Lyrics Generator",
  "Custom Music for Business", "Chord Progression Generator", "AI Radio Station", "AI Sample Generator",
  "AI Mastering", "Autotune Online", "Mashup Maker", "BPM & Key Finder", "Song Key Changer",
  "MP3 Tag Editor", "Audio Speed Changer", "Audio Looper", "Syllable Counter", "AI Stem Splitter",
  "Bass Extractor", "Piano Extractor", "Drum Remover", "Instrument Remover", "UVR Online",
  "Reverb Remover", "Drum Kit Splitter", "Guitar Separator", "Choir Voice Separator",
  "Crowd Noise Remover", "Music Enhancer", "Remove Background Music from Video", "Karaoke Maker",
  "Instrumental Maker", "Lead Vocal Remover", "Lead and Backing Vocal Splitter", "Voice Isolator",
  "Noise Remover", "AI Cover Generator", "808 Samples", "Lyrics Analyzer", "Add Lyrics to MP3",
  "AI Mixing", "AI Vocal Mixing", "Vocal Remover", "Pitch Detector", "Vocal Range Test", "Tap Tempo",
  "Nightcore Maker", "Ringtone Maker", "Song Analyzer", "Chord Finder", "Chord Progressions",
  "Circle of Fifths", "Drum Machine", "Album Cover Generator", "Lyric Video Maker", "Music Visualizer",
  "LRC Generator", "Song Name Generator", "Band Name Generator", "Lyrics Extractor", "Lyrics to SRT",
  "Synced Lyrics for Musicians", "Fix LRC Timing", "LRC to SRT", "AI MIDI Generator", "MP3 to MIDI",
  "Sheet Music to MIDI", "MIDI Editor", "MIDI to Sheet Music", "Sheet Music Scanner", "MIDI to MP3",
  "MIDI to WAV", "MusicXML to MIDI", "ABC to MIDI", "Sight Reading Generator", "PDF to MusicXML",
  "Sheet Music to Audio", "Sheet Music Simplifier", "Guitar Tab to Sheet Music", "Tab to MIDI",
  "AI Sheet Music Generator", "AI Melody Generator", "PDF to MIDI", "Piano to MIDI", "Vocals to MIDI",
  "Guitar to MIDI", "Audio to MIDI", "Audio to Sheet Music", "Audio Converter", "WAV to MP3 Converter",
  "MP3 to WAV Converter", "MP3 Compressor", "M4A to MP3 Converter", "OGG to MP3 Converter",
  "MP3 to OGG Converter", "FLAC to MP3 Converter",
];

test("chaque outil demandé est là, une seule fois, et a un écran", () => {
  assert.equal(TOOLS.length, ENGLISH.length);
  assert.deepEqual(TOOLS.map((tool) => tool.english), ENGLISH);
  assert.equal(new Set(TOOLS.map((tool) => tool.id)).size, TOOLS.length);
  for (const tool of TOOLS) assert.equal(HANDLED.has(tool.kind), true, tool.kind);
});

test("une chanson remplit ses mesures et s'exporte en MIDI", () => {
  for (const preset of Object.keys(PRESETS)) {
    const score = composeSong({ preset, title: "Essai", text: "Au clair de la lune", name: "Lina", key: "G" });
    const capacity = measureUnits(score.timeSignature);
    for (const measure of score.measures) {
      for (const stave of score.staves) {
        const used = (measure.events[stave.id] || []).reduce((sum, event) => sum + eventUnits(event, false), 0);
        assert.equal(used, capacity, `${preset} ${stave.name}`);
      }
    }
    assert.equal(exportMidi(score).slice(0, 4).join(","), "77,84,104,100");
  }
});

test("la basse du chœur chante son octave, et la basse d'orchestre se joue", () => {
  const choir = composeSong({ preset: "choir", title: "Choeur", text: "La nuit" });
  const bass = choir.staves.find((stave) => stave.part === "bass-voice");
  const tenor = choir.staves.find((stave) => stave.part === "tenor");
  assert.equal(bass.clef, "bass");
  assert.equal(tenor.clef, "bass");
  assert.equal(singerIdFor(bass), "bass");
  const written = midiOf(choir.measures[0].events[bass.id][0].pitches[0], choir.keySignature);
  const heard = Math.round(69 + 12 * Math.log2(placePitch(frequencyOf(written), "bass") / 440));
  assert.equal(heard, written);
  const band = composeSong({ preset: "pop", title: "Pop", text: "La nuit" });
  const line = band.staves.find((stave) => stave.name === "Basse");
  assert.equal(singerIdFor(line), null);
  assert.equal(playedInstrument({ staves: band.staves }, line), "contrabass");
});

test("arranger et prolonger gardent la mélodie d'origine", () => {
  const score = composeSong({ preset: "melody", title: "Ligne", key: "C" });
  const before = score.measures.length;
  const arranged = arrangeScore(score);
  assert.ok(arranged.staves.some((stave) => stave.name === "Batterie"));
  assert.equal(arranged.measures.length, before);
  const extended = extendScore(score);
  assert.equal(extended.measures.length, before + 8);
});

test("syllabes, accords, camelot et paroles minutées", () => {
  assert.equal(syllableWord("lune"), 1);
  assert.equal(syllableWord("clair"), 1);
  assert.equal(countSyllables("Au clair\nde la lune")[0].total, 2);
  assert.equal(nameChord([60, 64, 67]), "Do majeur");
  assert.equal(nameChord([69, 72, 76]), "La mineur");
  assert.equal(camelot("C"), "8B");
  assert.equal(camelot("Am"), "8A");
  assert.equal(progressions().length, 80);
  const cues = scaleCues(parseCues("[00:01.00]Bonjour\n[00:03.00]Lutrin"), 8);
  assert.ok(formatSrt(cues).includes("Bonjour"));
  const lyrics = analyzeLyrics("Nuit claire\nNuit claire\nla mer");
  assert.equal(lyrics.chorus.length, 1);
  assert.ok(lyrics.themes.includes("Nuit"));
});

test("le son se transpose sans changer la durée, et la voix centrale recule", () => {
  const tone = new Float32Array(4096);
  for (let index = 0; index < tone.length; index += 1) tone[index] = Math.sin(index / 8);
  assert.equal(pitchShift(tone, 2).length, tone.length);
  assert.ok(timeStretch(tone, 2).length < tone.length);
  const right = tone.map((sample) => sample * 0.2);
  const left = tone.map((sample, index) => sample + Math.sin(index / 20));
  const stems = separate({ sampleRate: 44100, channels: [left, right] }, "isolate");
  assert.equal(stems[0].name, "Centre");
  const wav = encodeWav([tone, tone], 44100);
  assert.equal(String.fromCharCode(...wav.slice(0, 4)), "RIFF");
  const mp3 = encodeMp3([tone, tone], 44100, 96);
  assert.ok(mp3.length > 100);
});
