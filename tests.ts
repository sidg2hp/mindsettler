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
import { appointment } from "./appointments";
import { calendarAdapter } from "./calendar";
test("race, replay, withdrawal, interruption and cancellation", async () => {
  const a = { ...home, space: randomUUID() },
    b: Scope = { ...a, actor: "Kabir" };
  const req = {
    id: randomUUID(),
    action: "book",
    recipient: "Mira",
    slot: 1,
    shared: "Take a screen break",
  };
  const result = await Promise.allSettled(
    [a, b].map((s) => appointment(s, req)),
  );
  assert.equal(result.filter((r) => r.status === "rejected").length, 1);
  const winner = result[0].status === "fulfilled" ? a : b;
  await appointment(winner, req);
  assert.equal((await state(winner)).appointments.length, 1);
  assert.equal((await state({ ...a, actor: "Ravi" })).appointments.length, 0);
  for (const action of ["outage", "retry", "retry", "withdraw"])
    await appointment(winner, { ...req, action });
  const [row] = (await state({ ...a, actor: "Mira" })).appointments;
  assert.equal(row.shared, null);
  assert.equal(row.attempts, 2);
  await appointment(winner, { ...req, action: "cancel" });
  assert.deepEqual((await state(a)).busy, []);
});
test("calendar duplicate falls back to a read with no personal details", async () => {
  const adapter = calendarAdapter("mock", "example", async (url, init) => {
    if (init?.method === "POST") {
      assert.ok(!String(init.body).includes("Anaya"));
      return new Response(null, { status: 409 });
    }
    return Response.json({ hangoutLink: "mock" });
  });
  assert.equal(await adapter(randomUUID(), new Date(), "book"), "mock");
});

test("staff payloads omit all private journal presets", async () => {
  for (const actor of ["Noor", "Ravi", "Mira"] as const) {
    const data = await state({ ...home, actor });
    for (const field of ["notes", "goals", "moods"])
      assert.equal(Object.hasOwn(data, field), false);
    assert.equal(JSON.stringify(data).includes("quiet spot"), false);
  }
});

test("a shared request id cannot update another student's follow-up", async () => {
  const s = { ...home, space: randomUUID() };
  const req = {
    id: randomUUID(),
    recipient: "Mira",
    slot: 1,
    action: "book",
    shared: null,
  };
  await appointment(s, req);
  await appointment({ ...s, actor: "Kabir" }, { ...req, slot: 2 });
  const assigned: Scope = { ...s, actor: "Mira" };
  const command = { ...req, action: "follow", student: "Anaya" };
  await appointment(assigned, command);
  const data = await state(assigned);
  assert.deepEqual(
    data.appointments.filter((a) => a.followup).map((a) => a.student),
    ["Anaya"],
  );
});

test("admin search keeps expired and future policy versions out of answers", async () => {
  const s: Scope = { ...home, actor: "Noor", space: randomUUID() };
  await seed(s);
  for (const dates of [
    "expires=current_date",
    "expires=null,effective=current_date+1",
  ]) {
    await run(s, (q) =>
      q("update resources set " + dates + " where topic='access'"),
    );
    assert.ok((await run(s, directory)).some((x) => x.topic === "access"));
    const result = await run(s, (q) => search(q, prompts[0]));
    assert.equal(result.route, "abstain");
  }
});

test("calendar retries preserve the event key and send no invitations", async () => {
  const id = randomUUID();
  const start = new Date("2027-01-04T10:00:00+05:30");
  const calls: string[] = [];
  const adapter = calendarAdapter("mock", "example", async (url, init) => {
    assert.ok(String(url).includes(id.replaceAll("-", "")));
    calls.push(init!.method!);
    if (init?.method === "GET") {
      return Response.json({
        conferenceData: {
          createRequest: { status: { statusCode: "pending" } },
        },
      });
    }
    assert.ok(String(url).includes("sendUpdates=none"));
    if (init?.method === "PATCH") {
      const body = JSON.parse(String(init.body));
      assert.deepEqual(Object.keys(body).sort(), ["end", "start"]);
      assert.equal(
        Date.parse(body.end.dateTime) - Date.parse(body.start.dateTime),
        1800000,
      );
      return Response.json({ hangoutLink: "mock-link" });
    }
    return new Response(null, { status: calls.length === 3 ? 204 : 410 });
  });
  assert.equal(await adapter(id, start, "poll"), "pending");
  assert.equal(await adapter(id, start, "move"), "mock-link");
  await adapter(id, start, "cancel");
  await adapter(id, start, "cancel");
  assert.deepEqual(calls, ["GET", "PATCH", "DELETE", "DELETE"]);
});

test("readiness checks exercise vector search without creating a visitor", async () => {
  const { ready } = await import("./db");
  assert.equal(await ready(), true);
  const rows = await run({ ...home, space: "readiness" }, directory);
  assert.deepEqual(rows, []);
});
