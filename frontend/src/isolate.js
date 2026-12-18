import { separate } from "./tools/audio.js";
import { SINGER_ORDER, SINGERS, singerIdFor, voiceCarrier } from "./voice.js";

/** Instruments d'une partition. Un piano à deux portées reste un seul instrument. Les voix n'y entrent pas. */
export function instrumentGroups(score) {
  const groups = [];
  for (const stave of score?.staves || []) {
    if (voiceCarrier(stave)) continue;
    const name = String(stave.name || stave.short || "Instrument").trim() || "Instrument";
    const key = `${stave.part || ""}:${name}`;
    let group = groups.find((item) => item.key === key);
    if (!group) {
      group = { key, name, ids: [] };
      groups.push(group);
    }
    group.ids.push(stave.id);
  }
  return groups;
}

/** Voix écrites sur la partition, dans l'ordre du chœur. */
export function voiceIds(score) {
  const found = new Set();
  for (const stave of score?.staves || []) {
    for (const voice of [1, 2]) {
      const id = singerIdFor(stave, voice);
      if (SINGERS[id]) found.add(id);
    }
  }
  return SINGER_ORDER.filter((id) => found.has(id));
}

function audible(track) {
  const channel = track?.channels?.[0];
  if (!channel?.length) return false;
  let energy = 0;
  let count = 0;
  const step = Math.max(1, Math.floor(channel.length / 4000));
  for (let index = 0; index < channel.length; index += step) {
    const sample = channel[index] || 0;
    energy += sample * sample;
    count += 1;
  }
  return Math.sqrt(energy / Math.max(1, count)) > 0.01;
}

function kept(pairs) {
  return pairs
    .filter(([, track]) => track && audible(track))
    .map(([name, track]) => ({ ...track, name }));
}

/** Pistes d'un audio : accompagnement, grave, médium et aigu. */
export function instrumentTracks(audio) {
  return kept([
    ["Accompagnement", separate(audio, "instrumental")[0]],
    ["Grave", separate(audio, "bass")[0]],
    ["Médium", separate(audio, "piano")[0]],
    ["Aigu", separate(audio, "drumkit").find((track) => track.name === "Aigu")],
  ]);
}

/** Pistes d'un audio : la voix du centre, puis l'aigu et le grave du chœur. */
export function voiceTracks(audio) {
  const choir = separate(audio, "choir");
  return kept([
    ["Voix", separate(audio, "isolate")[0]],
    ["Voix aiguë", choir.find((track) => track.name === "Aigu")],
    ["Voix grave", choir.find((track) => track.name === "Grave")],
  ]);
}
