import { campuses, Query, run, Scope } from "./db";
import { BadRequestException } from "@nestjs/common";
const walkin =
  "Walk-ins are welcome at the student desk from 10 am to noon on weekdays.";
const booking =
  "Book an appointment before visiting. The student desk cannot take walk-ins.";
export const handbook = (campus: string) => ({
  access: ["Student desk visits", campus === campuses[0] ? walkin : booking],
  hours: [
    "Student desk hours",
    "The desk opens at 9 am and closes at 4 pm, Monday to Friday.",
  ],
  fees: ["Session fees", "Student sessions are free with a campus ID."],
  privacy: [
    "Journal privacy",
    "Your journal stays private. Counsellors only see your booking and any details you choose to share.",
  ],
  change: [
    "Changing a booking",
    "Open Appointments and select Reschedule to choose a new time.",
  ],
  group: [
    "Study circles",
    "First-year study circles meet in the library on Wednesdays.",
  ],
  support: [
    "Human support",
    campus === campuses[0]
      ? "India • Banyan Hall, room 2. Ask for the student coordinator."
      : "India • Cedar Hall, room 5. Ask for the duty coordinator.",
  ],
});
export async function seed(s: Scope) {
  await run({ ...s, actor: "Noor" }, async (q) => {
    for (const [topic, [title, body]] of Object.entries(handbook(s.campus)))
      await q(
        "insert into resources(topic,version,title,body,source,stage) values ($1,1,$2,$3,$4,'published') on conflict do nothing",
        [topic, title, body, "Student guide § " + topic],
      );
  });
}
export const directory = (q: Query) =>
  q(
    "select topic,title,body,version,stage,source,effective,expires,language,audience from resources order by topic,version desc",
  );
export async function edit(q: Query, action: string) {
  const [item] = await q(
    "select * from resources where topic='access' order by version desc limit 1 for update",
  );
  if (item?.stage === "published" && action === "draft") {
    await q(
      "insert into resources(topic,version,title,body,source,stage) values('access',$1,$2,$3,$4,'draft')",
      [
        item.version + 1,
        item.title,
        item.body === booking ? walkin : booking,
        item.source,
      ],
    );
  } else if (item?.stage === "draft" && action === "review") {
    await q(
      "update resources set stage='review' where stage='draft' and topic='access'",
    );
  } else if (
    item?.stage === "review" &&
    ["publish", "conflict"].includes(action)
  ) {
    if (action === "publish")
      await q(
        "update resources set stage='retired',expires=current_date where topic='access' and stage='published'",
      );
    await q(
      "update resources set stage='published' where stage='review' and topic='access'",
    );
  } else throw new BadRequestException();
}
