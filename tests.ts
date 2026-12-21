import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { init, close, run, campuses, Scope } from "./db";
const home: Scope = {
  space: randomUUID(),
  actor: "Anaya",
  campus: campuses[0],
};
before(init);
after(close);
test("private records survive connection reuse without crossing identity, campus or sandbox", async () => {
  await run(home, (q) => q("insert into entries(note) values('orchid')"));
  for (const change of [
    { campus: campuses[1] },
    { actor: "Mira" },
    { actor: "Noor" },
    { actor: "Kabir" },
    { space: randomUUID() },
  ] as Partial<Scope>[]) {
    assert.deepEqual(
      await run({ ...home, ...change }, (q) => q("select * from entries")),
      [],
    );
  }
  await assert.rejects(
    run({ ...home, space: "" }, (q) => q("select * from entries")),
  );
  assert.deepEqual(await run(home, (q) => q("select note from entries")), [
    { note: "orchid" },
  ]);
});
