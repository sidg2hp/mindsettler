import { run, Scope, campuses, actors, Actor } from "./db";
import { randomUUID } from "node:crypto";
import { seed, directory } from "./resources";
import { ForbiddenException } from "@nestjs/common";
import { prompts } from "./search";
export const notes = [
  "I found a quiet spot near the library.",
  "I tried a new study routine.",
];
export const goals = ["Take a screen break", "Meet my study group"];
export const moods = ["Steady", "Tired", "Hopeful"];
export const times = Array.from(
  { length: 8 },
  (_, i) =>
    String(10 + Math.floor(i / 2)).padStart(2, "0") +
    ":" +
    (i % 2 ? "30" : "00"),
);
export const who = (slot: number) => (slot < 4 ? "Mira" : "Ravi");
export const profiles = (campus: string) =>
  Object.keys(actors).filter((x) => campus === campuses[0] || x !== "Kabir");
export function scope(space: string, campus: string, actor: Actor) {
  if (!campuses.includes(campus) || !profiles(campus).includes(actor))
    throw new ForbiddenException();
  return { space, campus, actor };
}
export async function create() {
  const space = randomUUID();
  for (const campus of campuses) await seed({ space, campus, actor: "Noor" });
  return space;
}
export function state(s: Scope) {
  return run(s, async (q) => ({
    campus: s.campus,
    actor: s.actor,
    role: actors[s.actor],
    profiles: profiles(s.campus),
    campuses,
    times,
    prompts,
    ...(actors[s.actor] === "student" ? { moods, goals, notes } : {}),
    resources: await directory(q),
    metrics: await q("select * from statistics()"),
    entries: await q("select mood,goal,note from entries order by id desc"),
    busy: (await q("select * from busy()")).map((r) => r.slot),
    blocked: (await q("select slot from blocked")).map((r) => r.slot),
    appointments: await q(
      "select id,student,slot,recipient,shared,calendar,attempts,cancelled,followup from appointments order by created_at desc",
    ),
  }));
}
export async function destroy(space: string) {
  for (const campus of campuses)
    for (const actor of Object.keys(actors) as Actor[]) {
      await run({ space, campus, actor }, async (q) => {
        for (const table of ["entries", "appointments", "blocked", "resources"])
          await q("delete from " + table);
      });
    }
}
