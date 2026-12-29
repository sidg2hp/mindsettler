# MindSettler

[Visit the campus](https://mindsettler-b1qb.onrender.com) · [Watch the 19-second tour](docs/walkthrough.mp4) · [Phone view](docs/mobile.png) · [Retrieval results](RESULTS.md) · [CI](https://github.com/sidg2hp/mindsettler/actions/workflows/check.yml)

**Can I walk in?** Tamarind University accepts walk-ins at the student desk. Juniper requires a booking. MindSettler lets a student check which rule applies, open the handbook revision behind it and book a conversation without sharing a journal entry.

![Anaya’s campus guide with question shortcuts, handbook links and journal access](docs/dashboard.png)

This is a university wellness **demonstration**. Both campuses, all identities and all support contacts are fictional. Use the supplied examples only. The portal provides no clinical advice or emergency response. The help panel cannot contact a person and bookings send no invitations. The free host can take about a minute to wake.

## Explore both campuses

The top bar switches campus and demo identity. Every visitor can switch roles inside their own sandbox. A session lasts 30 minutes. Reloading creates a fresh session. The reset icon clears the active sandbox across both campuses.

| Identity | Start here | Boundary to check |
| --- | --- | --- |
| Anaya, student | Ask **Can I walk in?** and open the source. Switch campuses and ask again. | Each answer should quote that campus’s current guide. |
| Kabir, student | Switch to Kabir at Tamarind. Open **Journal**. | Kabir is only available at Tamarind. Anaya’s entries stay outside this view. |
| Mira or Ravi, counsellor | Open **Appointments**, block a free time or mark a follow-up. | Mira manages the morning slots. Ravi manages the afternoon. Only the assigned counsellor sees an explicitly shared goal. |
| Noor, administrator | Open **Services**, draft the opposite walk-in rule, send it for review and approve it. | Capacity is visible. Journal entries are hidden. Booking counts stay suppressed below five students. |

In **Directory**, filter titles and text to find a rule. The directory lists the revisions the current role can access. **Ask** uses preset questions and retrieves only effective, published sources. Try a question about the library closing time to see what happens when the handbook has no answer.

## Test a booking race

1. Start a fresh session as Anaya at Tamarind. Open **Journal** and save one of the preset entries.
2. Open **Appointments**, pick 10:00 IST and include the goal. The preview names Mira and lists the fields she will see.
3. Choose **Simulate losing slot**. Kabir takes 10:00. Select 10:30 and check that the sharing choice remains selected for the same counsellor.
4. Confirm with Mira. Simulate an outage, then retry the calendar. Check the pending state and retry count.
5. Switch to Mira and inspect the shared goal. Switch to Ravi and compare. Return to Anaya to withdraw the goal or reschedule. Changing the recipient clears the sharing checkbox.

<details>
<summary>See the consent preview before confirmation</summary>

![Morning and afternoon availability with an explicit sharing choice for Mira](docs/consent.png)

</details>

A withdrawal hides the goal on future reads. It cannot undo a prior view. **Export my data** downloads the current student’s entries and appointments. **Delete my data** removes those records in the selected campus.

## Run locally

Use Node 22, npm, Python 3.11+ on PATH and at least 1 GiB of available memory. With no database URL the server starts embedded PostgreSQL through PGlite. The default path needs no credentials, model downloads or external services.

```sh
npm ci
npm run build
npm test
npx tsx evaluate.ts
npm start
```

Open [localhost:8031](http://localhost:8031). The server serves a static Next.js export. Rebuild after editing the portal. For the [browser regression](browser.py), use a second terminal.

```sh
python3 -m venv .venv
. .venv/bin/activate
pip install playwright
playwright install chromium
python browser.py
```

If Chromium is already installed, skip the download and set `BROWSER` to the executable. For the optional encoder test, use the Python dependencies below. CI also installs NumPy.

### PostgreSQL 16 with pgvector

Export distinct URL-safe alphanumeric values for `OWNER_PASSWORD` and `RUNTIME_PASSWORD`, then run `docker compose up --build` with port 8031 available. [Compose](compose.yaml) initialises a disposable database in memory. The app gets only the restricted login. Stop with `docker compose down`. Local data in this configuration does not persist across database restarts.

## Architecture and data boundaries

| Layer | How it works |
| --- | --- |
| [Next.js portal](app/page.tsx) | DM Sans and Fraunces load locally. The portal presents preset questions, a handbook filter, a journal and a consent preview. Human help remains available if the API fails after the page has loaded. |
| [NestJS server](server.ts) and [sessions](sessions.ts) | A random token identifies the sandbox. The server resolves the campus, actor and role before each operation. The role selector is a teaching tool, and real use would need institutional authentication. |
| [PostgreSQL policies](schema.sql) and [database access](db.ts) | Each transaction sets the restricted role and local context. Row policies separate campuses, students and assigned counsellors even on reused connections. |
| [Publishing](resources.ts) | The editable walk-in policy moves from draft through review to publication. Replacement retires the previous revision in the same transaction. Conflicting published rules cause the answer service to decline to choose. |
| [Retrieval](search.ts) and [Python scorer](retrieval.py) | Only permitted handbook rows and a preset question enter the scorer. Keyword overlap, an exact pgvector scan, reciprocal rank fusion and reranking select a passage. The portal quotes it with its source revision. |
| [Booking](appointments.ts) | An active-slot unique index, transaction locks and request IDs handle races and retries. Eight half-hour slots share one simulated day. Calendar retry transitions are manual. |

## What was measured

The [evaluation](evaluate.ts) uses six questions per language on each campus. English, Hindi and Hinglish each include three answerable questions, two with insufficient evidence and one support route per campus. All sources are in English. Rank metrics score the topic on answerable cases. Timing includes process startup and all rankers. The same vocabulary recurs across campuses, so the intervals in the reports are descriptive.

| Encoder | Correct extracts on 18 answerable cases | Use |
| --- | ---: | --- |
| [Hand-coded concept vectors](RESULTS.md) | 18 | Default for the public demo |
| [Quantized multilingual E5](RESULTS-E5.md) | 12 | Optional local experiment |

These are development fixtures that favour the rules written for them. They cannot establish clinical suitability or general multilingual accuracy. The [test suite](tests.ts) separately covers access boundaries and appointment behaviour. The [calendar adapter](calendar.ts) has mocked HTTP coverage for insert, poll, move and cancellation. Live Google Calendar and Meet verification remains pending.

### Reproduce the optional E5 run

To reproduce, activate a Python 3.12 virtual environment and run the following. The helper verifies the [multilingual E5 weights and vocabulary](https://huggingface.co/Xenova/multilingual-e5-small) before use. Keep the cache outside the checkout.

```sh
pip install -r requirements-e5.txt
python fetch_e5.py ../e5-cache
E5_ONNX_PATH="$PWD/../e5-cache" npx tsx evaluate.ts
```

Set E5_ONNX_PATH on the server only for a private test. Each eligible query starts a local inference process. Timeouts and model load failures show an unavailable state. The public demo has no model dependency.

## Deploy and verify

The [Render blueprint](render.yaml) uses one Singapore web service and a separate Neon Free database with pgvector. The embedded database exceeded the 512 MiB application budget. Automatic deployments are off.

1. Use a fresh disposable PostgreSQL database. As the owner, set `RUNTIME_PASSWORD` for the provisioning process and run `psql -v ON_ERROR_STOP=1 -f schema.sql -f runtime.sql` against that database. [Runtime setup](runtime.sql) creates a login named `demo` with membership in `portal`.
2. Store the restricted TLS connection string as `DATABASE_URL` on the server. Startup rejects a superuser or a runtime role that can bypass row policies. Keep the owner login out of the web service.
3. Check `/health` for database readiness. Repeat the isolation tests on a separate test database. Run `APP_URL=https://mindsettler-b1qb.onrender.com python browser.py` to check the public demo with disposable identities.
4. If an isolation check fails, stop traffic and restore a tested image against a clean demo database. [CI](.github/workflows/check.yml) exercises embedded and standalone PostgreSQL, a 512 MiB container and the browser journey.

The server keeps sessions in one process with a 150-session cap and a per-peer limit of 180 requests per minute. A shared proxy can group users. [Free hosting](https://render.com/docs/free) can sleep after idle periods. Restarts invalidate tokens and can leave orphaned rows. Reliable retention, independent editorial approval and verified support contacts would be required before real student use.
