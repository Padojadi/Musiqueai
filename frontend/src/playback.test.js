import assert from "node:assert/strict";
import test from "node:test";
import { OFFLINE_LIMIT, offlineSeconds } from "./playback.js";
import { addMeasure, buildTimeline, createScore } from "./score.js";

test("un chant n'est plus rendu hors ligne au rafraîchissement", () => {
  assert.equal(offlineSeconds(OFFLINE_LIMIT), OFFLINE_LIMIT);
  assert.equal(offlineSeconds(OFFLINE_LIMIT + 0.01), 0);
  assert.equal(offlineSeconds(180), 0);
  assert.equal(offlineSeconds(900), 0);
  const score = createScore();
  score.tempo = 96;
  while (score.measures.length < 80) addMeasure(score);
  const total = buildTimeline(score).total * ((60 / score.tempo) / 96);
  assert.ok(total > 60);
  assert.equal(offlineSeconds(total), 0);
});
