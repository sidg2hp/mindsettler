import "reflect-metadata";
import {
  Controller,
  Get,
  ServiceUnavailableException,
  Post,
  Req,
  UnauthorizedException,
  HttpException,
  BadRequestException,
} from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { Module } from "@nestjs/common";
import express from "express";
import { randomUUID } from "node:crypto";
import { init, ready, run, actors, Scope, campuses } from "./db";
import { scope, create, state, destroy, goals, notes, moods } from "./sessions";
import { appointment } from "./appointments";
import { edit } from "./resources";
import { search, prompts } from "./search";
const active = new Map<string, { s: Scope; until: number }>();
const limits = new Map<string, number>();
setInterval(() => {
  limits.clear();
  for (const [id, a] of active)
    if (a.until < Date.now()) {
      active.delete(id);
      destroy(a.s.space).catch(() => console.warn("Cleanup failed"));
    }
}, 60000).unref();
@Controller()
class Portal {
  @Get("health")
  async health() {
    if (!(await ready().catch(() => false)))
      throw new ServiceUnavailableException();
    return { ok: true };
  }

  @Post("api")
  async handle(@Req() req: express.Request) {
    const ip = req.ip || "local";
    const count = (limits.get(ip) || 0) + 1;
    limits.set(ip, count);
    if (count > 180) throw new HttpException("Try again in a minute.", 429);
    const b = req.body || {};
    const token = req.headers.authorization || "";
    const a = active.get(token);
    if (b.action === "start") {
      if (active.size >= 150) throw new HttpException("Demo at capacity", 429);
      const key = randomUUID();
      const s = scope(await create(), campuses[0], "Anaya");
      active.set(key, { s, until: Date.now() + 1800000 });
      return { token: key, ...(await state(s)) };
    }
    if (!a || a.until < Date.now()) throw new UnauthorizedException();
    if (b.action === "reset") {
      active.delete(token);
      await destroy(a.s.space);
      return {};
    }
    if (b.action === "switch") a.s = scope(a.s.space, b.campus, b.actor);
    const s = a.s;
    if (b.action !== "switch" && (b.actor !== s.actor || b.campus !== s.campus))
      throw new UnauthorizedException();
    const role = actors[s.actor];
    let answer;
    if (b.action === "ask" && prompts.includes(b.question)) {
      try {
        const r = await run(s, (q) => search(q, b.question));
        answer = {
          route: r.route,
          source: r.source,
          engine:
            process.env.E5_ONNX_PATH || process.env.E5_PATH
              ? "E5"
              : "Concept vectors",
        };
      } catch {
        answer = { route: "offline" };
      }
    } else if (b.action === "save" && role === "student") {
      if (
        !goals.includes(b.goal) ||
        !notes.includes(b.note) ||
        !moods.includes(b.mood)
      )
        throw new BadRequestException();
      await run(s, (q) =>
        q("insert into entries(mood,note,goal) values($1,$2,$3)", [
          b.mood,
          b.note,
          b.goal,
        ]),
      );
    } else if (b.action === "erase" && role === "student") {
      await run(s, async (q) => {
        await q("delete from appointments");
        await q("delete from entries");
      });
    } else if (
      role === "admin" &&
      ["draft", "review", "publish", "conflict"].includes(b.action)
    ) {
      await run(s, (q) => edit(q, b.action));
    } else if (
      b.action === "race" &&
      role === "student" &&
      s.actor === "Anaya" &&
      s.campus === campuses[0]
    ) {
      await appointment(
        { ...s, actor: "Kabir" },
        { ...b, id: randomUUID(), action: "book", shared: null },
      );
    } else if (!["switch", "refresh"].includes(b.action))
      await appointment(s, b);
    return { ...(await state(s)), answer };
  }
}
@Module({ controllers: [Portal] })
class App {}
async function start() {
  await init();
  const app = await NestFactory.create(App, {
    logger: false,
    bodyParser: false,
  });
  app.use(express.json({ limit: "4kb" }));
  app.use(
    (
      req: express.Request,
      res: express.Response,
      next: express.NextFunction,
    ) => {
      res.set("Cache-Control", "no-store");
      res.set("X-Frame-Options", "DENY");
      next();
    },
  );
  app.use(express.static("out"));
  await app.listen(
    Number(process.env.PORT || 8031),
    process.env.HOST ?? "127.0.0.1",
  );
}
start();
