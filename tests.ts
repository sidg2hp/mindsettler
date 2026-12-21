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
import { seed, directory, edit } from "./resources";
test("review history stays internal after atomic replacement", async () => {
  await seed(home);
  for (const action of ["draft", "review", "publish"])
    await run({ ...home, actor: "Noor" }, (q) => edit(q, action));
  assert.deepEqual(
    (await run(home, directory))
      .filter((r) => r.topic === "access")
      .map((r) => r.version),
    [2],
  );
  assert.equal((await run({ ...home, actor: "Noor" }, directory)).length, 8);
});
import { search, prompts } from "./search";
test("extract current campus evidence and decline unknown requests", async () => {
  for (const campus of campuses) {
    const s = { ...home, campus, space: randomUUID() };
    await seed(s);
    for (const question of prompts.slice(0, 3)) {
      const result = await run(s, (q) => search(q, question));
      assert.equal(result.source.topic, "access");
      assert.equal(
        result.source.body.startsWith("Walk-ins"),
        campus === campuses[0],
      );
    }
    assert.equal((await run(s, (q) => search(q, prompts[6]))).route, "abstain");
    assert.equal((await run(s, (q) => search(q, prompts[7]))).route, "support");
  }
});
import { state, scope, create, destroy } from "./sessions";
test("sandbox reset removes records across memberships", async () => {
  const space = await create();
  assert.throws(() => scope(space, campuses[1], "Kabir"));
  await destroy(space);
  for (const campus of campuses)
    assert.equal((await state({ ...home, space, campus })).resources.length, 0);
});
