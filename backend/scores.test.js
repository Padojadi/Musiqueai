import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createLibrary } from "./scores.js";

test("chaque compte ne voit que ses partitions", () => {
  const library = createLibrary(mkdtempSync(join(tmpdir(), "lutrin-scores-")));
  const score = { id: "chant-1", title: "Soir", staves: [{ id: "s" }], measures: [], updated: 4 };
  assert.equal(library.save("admin", [score]).saved, 1);
  assert.equal(library.save("lea", [{ ...score, title: "Léa" }]).saved, 1);
  assert.equal(library.read("admin", "chant-1").title, "Soir");
  assert.equal(library.read("lea", "chant-1").title, "Léa");
  assert.equal(library.list("admin")[0].title, "Soir");
  assert.equal(library.read("admin", "../lea/chant-1"), null);
  assert.equal(library.save("admin", [{ title: "sans id", staves: [{ id: "s" }], measures: [] }]).ok, false);
});
