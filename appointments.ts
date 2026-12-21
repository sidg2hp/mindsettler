import {
  ConflictException,
  BadRequestException,
  ForbiddenException,
} from "@nestjs/common";
import { actors, Scope, run } from "./db";
import { goals, who } from "./sessions";
export type Request = {
  action: string;
  id: string;
  student?: string;
  slot: number;
  recipient: string;
  shared: string | null;
};
export function appointment(s: Scope, b: Request) {
  const { id, slot, action, shared, recipient } = b;
  const student = actors[s.actor] === "student";
  if (
    !(
      student
        ? ["book", "cancel", "move", "withdraw", "retry", "outage"]
        : actors[s.actor] === "counsellor"
          ? ["block", "open", "follow"]
          : []
    ).includes(action)
  )
    throw new ForbiddenException();
  return run(s, async (q) => {
    if (action === "follow") {
      if (!b.student) throw new BadRequestException();
      return q(
        "update appointments set followup=not followup where id=$1 and student=$2",
        [id, b.student],
      );
    }
    if (action === "withdraw")
      return q("update appointments set shared=null where id=$1", [id]);
    if (action === "cancel")
      return q(
        "update appointments set cancelled=true,shared=null,calendar='removed' where id=$1",
        [id],
      );
    if (action === "retry" || action === "outage")
      return q(
        "update appointments set attempts=attempts+1,calendar=$2 where id=$1 and calendar='pending'",
        [id, action === "retry" ? "ready" : "pending"],
      );
    if (!Number.isInteger(slot) || slot < 0 || slot > 7)
      throw new BadRequestException();
    await q("select pg_advisory_xact_lock(hashtext($1),$2)", [
      s.space + s.campus,
      slot,
    ]);
    if (action === "open")
      return q("delete from blocked where slot=$1", [slot]);
    if (
      action === "book" &&
      (await q("select id from appointments where id=$1", [id])).length
    )
      return;
    if ((await q("select * from busy() where slot=$1", [slot])).length)
      throw new ConflictException(
        "That time was taken. Choose another slot and review what you share.",
      );
    if (action === "block")
      return q("insert into blocked(slot) values($1)", [slot]);
    if ((shared !== null && !goals.includes(shared)) || recipient !== who(slot))
      throw new BadRequestException();
    if (action === "move")
      return q(
        "update appointments set slot=$1,shared=$2,calendar='pending',attempts=0,followup=false where id=$3 and not cancelled",
        [slot, shared, id],
      );
    await q(
      "insert into appointments(slot,shared,id) values($1,$2,$3) on conflict (space,campus,student,id) do nothing",
      [slot, shared, id],
    );
  });
}
