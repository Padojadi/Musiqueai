import assert from "node:assert/strict";
import test from "node:test";
import { OFFLINE_LIMIT, offlineSeconds } from "./playback.js";
import { addMeasure, buildTimeline, createScore } from "./score.js";

test("un morceau de plus d'une minute et demie n'est plus rendu hors ligne", () => {
  assert.equal(offlineSeconds(30), 30.5);
  assert.equal(offlineSeconds(OFFLINE_LIMIT), OFFLINE_LIMIT);
  assert.equal(offlineSeconds(OFFLINE_LIMIT + 0.01), 0);
  assert.equal(offlineSeconds(900), 0);
  const score = createScore();
  score.tempo = 96;
  while (score.measures.length < 400) addMeasure(score);
  const total = buildTimeline(score).total * ((60 / score.tempo) / 96);
  assert.ok(total > 900);
  assert.equal(offlineSeconds(total), 0);
});
