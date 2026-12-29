"use client";
import { useState, useRef, useEffect } from "react";
import {
  CalendarClock,
  DoorOpen,
  Wallet,
  ChevronRight,
  LibraryBig,
  MessageCircleQuestion,
  HeartHandshake,
  CalendarDays,
  ArrowRight,
  NotebookPen,
  LockKeyhole,
  BookOpen,
  RotateCcw,
  Feather,
  Landmark,
  CheckCircle2,
} from "lucide-react";
import type { state } from "../sessions";
type Data = Awaited<ReturnType<typeof state>> & {
  answer?: { route: string; source: any; engine: string };
};
const help = [
  "India • Banyan Hall, room 2. Ask for the student coordinator.",
  "India • Cedar Hall, room 5. Ask for the duty coordinator.",
];
export default function Page() {
  const [d, set] = useState<Data>();
  const [tab, go] = useState("Guide"),
    [msg, tell] = useState(""),
    [busy, wait] = useState(false),
    [slot, pick] = useState(-1),
    [share, choose] = useState(false),
    [moving, move] = useState(""),
    [question, ask] = useState(0);
  const token = useRef(""),
    modal = useRef<HTMLDialogElement>(null),
    started = useRef(false),
    previous = useRef(-1),
    request = useRef("");
  const [directoryQuery, filter] = useState("");
  function navigate(name: string) {
    go(name);
    tell("");
    filter("");
    window.scrollTo(0, 0);
  }
  function clear() {
    pick(-1);
    move("");
    choose(false);
    request.current = "";
  }
  async function call(
    action: string,
    fields: Record<string, unknown> = {},
    success = "",
  ) {
    wait(true);
    tell("");
    try {
      const res = await fetch("/api", {
        method: "POST",
        headers: {
          Authorization: token.current,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action,
          campus: d?.campus,
          actor: d?.actor,
          ...fields,
        }),
      });
      if (res.status === 401) {
        location.reload();
        return;
      }
      if (res.status === 409) {
        pick(-1);
        await call(
          "refresh",
          {},
          "That slot was taken. Pick another time. Your sharing choice is unchanged.",
        );
        return;
      }
      if (!res.ok) throw Error();
      const result = await res.json();
      if (action === "reset") {
        location.reload();
        return;
      }
      if (result.token) token.current = result.token;
      if (
        ["switch", "save", "book", "move", "erase", "cancel"].includes(action)
      )
        clear();
      if (action === "switch") {
        navigate("Guide");
        ask(0);
      }
      set(result);
      tell(success);
      return true;
    } catch {
      tell("Couldn’t connect. Try again or open Human help.");
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    if (!started.current) {
      started.current = true;
      void call("start");
    }
  }, []);
  const student = d?.role === "student",
    staff = d?.role === "counsellor",
    admin = d?.role === "admin";
  const support = d?.resources.find((r) => r.topic === "support");
  const policy = d?.resources.find((r) => r.topic === "access");
  const goal = d?.entries[0]?.goal ?? d?.goals?.[0];
  const recipient = slot < 4 ? "Mira" : "Ravi";
  const preview = {
    slot,
    recipient,
    shared: share ? goal : null,
    id: moving || request.current,
  };
  const btn = (
    action: string,
    label: string,
    id?: string,
    student?: string,
  ) => (
    <button disabled={busy} onClick={() => call(action, { id, student })}>
      {label}
    </button>
  );
  const link = (name: string) => (
    <button
      aria-current={tab === name ? "page" : undefined}
      onClick={() => {
        navigate(name);
      }}
    >
      {name}
    </button>
  );
  const matches = (resource: { title: string; body: string }) =>
    (resource.title + " " + resource.body)
      .toLowerCase()
      .includes(directoryQuery.trim().toLowerCase());
  const source = d?.answer?.source;
  const bookingList = d?.appointments.map((a) => (
    <article key={a.student + ":" + a.id}>
      <h3>
        {d.times[a.slot]} IST · {a.student} with {a.recipient}
      </h3>
      <p>
        {a.cancelled ? "Cancelled" : "Confirmed"} · Simulated Meet {a.calendar}{" "}
        · {a.attempts} retries
      </p>
      {!a.cancelled && (
        <>
          <p>Shared goal • {a.shared ?? "None"}</p>
          <div className="row">
            {student ? (
              <>
                <button
                  onClick={() => {
                    clear();
                    move(a.id);
                    window.scrollTo(0, 0);
                  }}
                >
                  Reschedule
                </button>
                {btn("cancel", "Cancel", a.id)}
                {a.shared && btn("withdraw", "Withdraw goal", a.id)}
                {a.calendar === "pending" && (
                  <>
                    {btn("outage", "Simulate outage", a.id)}
                    {btn("retry", "Retry calendar", a.id)}
                  </>
                )}
              </>
            ) : (
              btn(
                "follow",
                a.followup ? "Complete follow-up" : "Add follow-up",
                a.id,
                a.student,
              )
            )}
          </div>
        </>
      )}
    </article>
  ));
  return (
    <>
      {d && (
        <div className="context">
          <div className="wrap row">
            <label>
              <Landmark size={18} />
              <select
                disabled={busy}
                aria-label="Campus"
                value={d.campus}
                onChange={(e) =>
                  call("switch", {
                    campus: e.target.value,
                    actor: d.actor === "Kabir" ? "Anaya" : d.actor,
                  })
                }
              >
                {d.campuses.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <span className="demo">Fictional demo</span>
            <select
              aria-label="Demo identity"
              disabled={busy}
              value={d.actor}
              onChange={(e) => call("switch", { actor: e.target.value })}
            >
              {d.profiles.map((x) => (
                <option key={x} value={x}>
                  {x} ·{" "}
                  {["Anaya", "Kabir"].includes(x)
                    ? "Student"
                    : x === "Noor"
                      ? "Admin"
                      : "Counsellor"}
                </option>
              ))}
            </select>
            <button
              title="Reset demo"
              onClick={() =>
                confirm("Erase this demo across both campuses?") &&
                call("reset")
              }
            >
              <RotateCcw size={17} />
            </button>
          </div>
        </div>
      )}
      <header>
        <div className="wrap row">
          <strong>
            <img alt="" width="44" height="44" src="/icon.svg" />
            MindSettler
          </strong>
          {d && (
            <nav className="row">
              {link("Guide")}
              {link("Appointments")}
              {student && link("Journal")}
              {admin && link("Services")}
              {link("Directory")}
            </nav>
          )}
          <button className="help" onClick={() => modal.current?.showModal()}>
            <HeartHandshake size={19} />
            Human help
          </button>
        </div>
      </header>
      <dialog ref={modal}>
        <h2>Talk to someone</h2>
        <p>
          {d?.campus ?? "Tamarind University"} · Fictional desk · v
          {support?.version ?? 1}
        </p>
        <p>{support?.body ?? help[0]}</p>
        {!d && <p>Juniper University • {help[1]}</p>}
        <p>This demo cannot contact anyone. No request has been sent.</p>
        <button onClick={() => modal.current?.close()}>Close</button>
      </dialog>
      <main className={tab === "Guide" ? "guide" : "wrap inner"}>
        <div className="feedback" role="status">
          {msg && <p className="notice">{msg}</p>}
        </div>
        {!d ? (
          <button onClick={() => call("start")}>
            {busy ? "Opening campus…" : "Retry"}
          </button>
        ) : (
          <>
            {tab === "Guide" && (
              <>
                <section className="hero">
                  <div className="wrap">
                    <h1>Welcome, {d.actor}.</h1>
                    <p>
                      {student
                        ? "Make time for a conversation or a quiet moment to yourself."
                        : "View appointments and campus services at " +
                          d.campus +
                          "."}
                    </p>
                    <div className="row actions">
                      <button
                        className="primary"
                        onClick={() => navigate("Appointments")}
                      >
                        <CalendarDays size={18} />
                        {student ? "Book a session" : "View availability"}
                      </button>
                      {student && (
                        <button onClick={() => navigate("Journal")}>
                          <Feather size={18} />
                          Open journal
                        </button>
                      )}
                    </div>
                  </div>
                </section>
                <div className="wrap grid">
                  <section>
                    <h2>
                      <MessageCircleQuestion />
                      Ask your campus
                    </h2>
                    <p>Choose a question to look up in the {d.campus} guide.</p>
                    <div className="row query">
                      <select
                        aria-label="Sample question"
                        value={question}
                        disabled={busy}
                        onChange={(e) => {
                          ask(Number(e.target.value));
                          set({ ...d, answer: undefined });
                        }}
                      >
                        {d.prompts.map((p, i) => (
                          <option value={i} key={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                      <button
                        className="primary"
                        disabled={busy}
                        onClick={() =>
                          call("ask", { question: d.prompts[question] })
                        }
                      >
                        Ask <ArrowRight size={18} />
                      </button>
                    </div>
                    {d.answer && (
                      <div role="status" className="quote">
                        {source ? (
                          <>
                            <small>
                              Extractive answer · {d.answer.engine} + keyword
                            </small>
                            <p>{source.body}</p>
                            <button
                              onClick={() => {
                                navigate("Directory");
                                setTimeout(
                                  () =>
                                    document
                                      .getElementById(
                                        source.topic + "-v" + source.version,
                                      )
                                      ?.focus(),
                                  50,
                                );
                              }}
                            >
                              <BookOpen size={16} />
                              {source.source} · v{source.version}
                            </button>
                          </>
                        ) : (
                          <p>
                            {
                              (
                                {
                                  conflict:
                                    "Current rules conflict. Ask the campus desk.",
                                  support:
                                    "Open Human help for the fictional desk.",
                                  offline: "Search is offline. Open Directory.",
                                  abstain:
                                    "No reliable match. Check the directory or ask the desk.",
                                } as Record<string, string>
                              )[d.answer.route]
                            }
                          </p>
                        )}
                      </div>
                    )}
                    {!d.answer && (
                      <div className="suggestions">
                        {[3, 4, 5].map((i) => (
                          <button
                            key={i}
                            disabled={busy}
                            onClick={() => {
                              ask(i);
                              call("ask", { question: d.prompts[i] });
                            }}
                          >
                            {d.prompts[i]}
                          </button>
                        ))}
                      </div>
                    )}
                  </section>
                  <aside>
                    <h2>
                      <LibraryBig />
                      Campus guide
                    </h2>
                    {d.resources
                      .filter((r) => r.stage === "published")
                      .slice(0, 3)
                      .map((r) => (
                        <button
                          key={r.topic + r.version}
                          onClick={() => {
                            navigate("Directory");
                            setTimeout(
                              () =>
                                document
                                  .getElementById(r.topic + "-v" + r.version)
                                  ?.focus(),
                              50,
                            );
                          }}
                        >
                          <span className={"topic " + r.topic}>
                            {r.topic === "access" ? (
                              <DoorOpen />
                            ) : r.topic === "change" ? (
                              <CalendarClock />
                            ) : r.topic === "fees" ? (
                              <Wallet />
                            ) : (
                              <BookOpen />
                            )}
                          </span>
                          {r.title}
                          <ChevronRight size={17} />
                        </button>
                      ))}
                    <button onClick={() => navigate("Directory")}>
                      All resources <ArrowRight size={16} />
                    </button>
                  </aside>
                </div>
              </>
            )}
            {tab === "Directory" && (
              <>
                <h1>Campus directory</h1>
                <label className="lookup">
                  Filter resources
                  <input
                    type="search"
                    value={directoryQuery}
                    placeholder="Search titles and text"
                    onChange={(e) => filter(e.target.value)}
                  />
                </label>
                {!d.resources.some(matches) && (
                  <p role="status">
                    No resources match. Try “desk” or “journal”.
                  </p>
                )}
                {d.resources.filter(matches).map((r) => (
                  <article
                    tabIndex={-1}
                    key={r.topic + r.version}
                    id={r.topic + "-v" + r.version}
                  >
                    <h2>
                      {r.title} · v{r.version}
                    </h2>
                    <p>{r.body}</p>
                    <small>
                      {r.source} · {r.stage} · {r.language} · {r.audience} ·{" "}
                      {r.effective.slice(0, 10)}
                    </small>
                  </article>
                ))}
              </>
            )}
            {tab === "Journal" && student && (
              <>
                <h1>Private journal</h1>
                <p>
                  <LockKeyhole size={16} /> Only visible to {d.actor} on this
                  campus. Anyone using this demo can switch profiles.
                </p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    call(
                      "save",
                      Object.fromEntries(new FormData(e.currentTarget)),
                      "Saved privately.",
                    );
                  }}
                >
                  {[
                    ["Mood", d.moods ?? []],
                    ["Goal", d.goals ?? []],
                    ["Note", d.notes ?? []],
                  ].map(([name, list]) => (
                    <label key={String(name)}>
                      {name}
                      <select name={String(name).toLowerCase()}>
                        {(list as string[]).map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                    </label>
                  ))}
                  <button className="primary">
                    <NotebookPen />
                    Save entry
                  </button>
                </form>
                {d.entries.map((e, i) => (
                  <article key={i}>
                    {e.mood} · {e.goal}
                    <p>{e.note}</p>
                  </article>
                ))}
                <div className="row">
                  <a
                    download="workspace.json"
                    href={
                      "data:application/json," +
                      encodeURIComponent(
                        JSON.stringify({
                          entries: d.entries,
                          appointments: d.appointments,
                        }),
                      )
                    }
                  >
                    Export my data
                  </a>
                  <button
                    onClick={() =>
                      confirm(
                        "Delete this student's journal and appointments here?",
                      ) && call("erase")
                    }
                  >
                    Delete my data
                  </button>
                </div>
              </>
            )}
            {tab === "Appointments" && (
              <>
                <h1>{moving ? "Reschedule" : "Appointments"}</h1>
                <p>
                  Choose a 30-minute session on the demo day. All times are in
                  IST.
                </p>
                {staff && (
                  <p>
                    Select a free time to block it or reopen a blocked time.
                  </p>
                )}
                <div className="slots">
                  {["Mira", "Ravi"].map((name, k) => (
                    <section key={name}>
                      <h2>{name}</h2>
                      <p>{k === 0 ? "Morning" : "Afternoon"} sessions</p>
                      <div>
                        {d.times.slice(k * 4, k * 4 + 4).map((time, offset) => {
                          const i = k * 4 + offset;
                          const blocked = d.blocked.includes(i);
                          return (
                            <button
                              key={i}
                              disabled={
                                busy ||
                                admin ||
                                (blocked && student) ||
                                (!blocked && d.busy.includes(i)) ||
                                (staff && d.actor !== (i < 4 ? "Mira" : "Ravi"))
                              }
                              aria-pressed={slot === i}
                              onClick={() => {
                                if (staff)
                                  return call(blocked ? "open" : "block", {
                                    slot: i,
                                  });
                                if (previous.current < 4 !== i < 4)
                                  choose(false);
                                previous.current = i;
                                pick(i);
                                request.current = crypto.randomUUID();
                              }}
                            >
                              {time}
                              {blocked
                                ? " • blocked"
                                : d.busy.includes(i)
                                  ? " • taken"
                                  : ""}
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  ))}
                </div>
                {slot >= 0 && student && (
                  <article>
                    <h2>Sharing preview</h2>
                    <label>
                      <input
                        type="checkbox"
                        checked={share}
                        onChange={(e) => choose(e.target.checked)}
                      />
                      Include goal • {goal}
                    </label>
                    <p>
                      {recipient} sees {d.actor}, {d.times[slot]} IST, booking
                      status and {share ? goal : "no goal"}. Journal notes and
                      questions stay private. Withdrawal hides future access.
                      Prior views cannot be recalled.
                    </p>
                    <div className="row">
                      <button
                        className="primary"
                        disabled={busy}
                        onClick={() =>
                          call(
                            moving ? "move" : "book",
                            { ...preview, id: moving || request.current },
                            "Confirmed. Your simulated Meet link is pending.",
                          )
                        }
                      >
                        <CheckCircle2 />
                        Confirm with {recipient}
                      </button>
                      {d.actor === "Anaya" && d.campus === d.campuses[0] && (
                        <button
                          onClick={async () => {
                            if (!(await call("race", preview))) return;
                            pick(-1);
                            tell(
                              "Kabir took that time. Pick another slot and review sharing again.",
                            );
                          }}
                        >
                          Simulate losing slot
                        </button>
                      )}
                      <button onClick={clear}>Back</button>
                    </div>
                  </article>
                )}
                {bookingList}
              </>
            )}
            {tab === "Services" && admin && (
              <>
                <h1>Service desk</h1>
                <p>
                  {8 - d.busy.length} of 8 times available. Booking and
                  cancellation totals hidden below five distinct students.
                </p>
                <article>
                  <h2>
                    {policy.title} · v{policy.version}
                  </h2>
                  <p>{policy.body}</p>
                  <div className="row">
                    {policy.stage === "published" ? (
                      btn("draft", "Draft opposite rule")
                    ) : policy.stage === "draft" ? (
                      btn("review", "Send for review")
                    ) : (
                      <>
                        {btn("publish", "Approve & replace")}
                        {btn("conflict", "Simulate conflicting rules")}
                      </>
                    )}
                  </div>
                </article>
              </>
            )}
            <footer className="wrap">
              Fictional campuses and appointments. Sessions end after 30
              minutes. No invitations are sent.
            </footer>
          </>
        )}
      </main>
    </>
  );
}
