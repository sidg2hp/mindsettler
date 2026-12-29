# MindSettler

Can a student lose an appointment slot without also losing control of what they share? Explore two fictional universities, their conflicting walk-in rules and one simulated day of appointments. All examples are synthetic. No emergency response, clinical advice, external invitation or human contact is provided.

[Open the live demo](https://mindsettler-b1qb.onrender.com) · [Watch the walkthrough](docs/walkthrough.mp4)

![Fictional university portal and handbook search](docs/dashboard.png)

## Run locally

Use Node 22, npm and Python 3.11+ on PATH. The embedded PostgreSQL build uses WebAssembly. Allow at least 1 GiB of available memory. No service account, model weights or API keys required.

```sh
npm ci
npm run build
npm test
npx tsx evaluate.ts
npm start
```

Open [localhost:8031](http://localhost:8031). To exercise mobile layout, keyboard use and the release scenario in a second terminal, run the following.

```sh
python3 -m venv .venv
. .venv/bin/activate
pip install playwright
playwright install chromium
python browser.py
```

Set BROWSER to an installed Chromium executable to skip the browser download.

## Try the release scenario

1. Ask “Can I walk in?” at Tamarind and open the citation. Switch to Juniper and repeat. Anaya belongs to both. Kabir belongs only to Tamarind.
2. Return to Tamarind. Switch to Noor, open Services and draft the opposite rule. Review and replace it. Inspect the old revision in Directory. Simulate conflicting rules on another revision to see the search service decline to choose.
3. Switch to Anaya. Save a preset journal entry. Open Appointments, choose 10:00, include the goal and simulate losing the slot. Choose 10:30. Check the preview, confirm, simulate an outage and retry the calendar.
4. Switch to Mira. Inspect both appointments and add a follow-up. Ravi should see neither appointment. Back as Anaya, withdraw sharing or reschedule to a new counsellor. A recipient change clears the sharing checkbox.
5. Export or delete the student's records in Journal. The reset icon erases the sandbox across both campuses. Refresh starts a fresh sandbox. Unused sessions expire after 30 minutes.

## Architecture and implementation milestones

| Phase | Boundary and checks |
| --- | --- |
| 1 | NestJS resolves a random bearer session to a sandbox and an allowed campus/profile pair. A transaction sets local role and context. PostgreSQL row policies isolate campuses, students and assigned counsellors. Tests reuse connections across identities. |
| 2 | Versioned resources keep a review history. Only the walk-in policy is editable in this demo. Publication retires the prior version in the same transaction. Search reads current rows every time. |
| 3 | A Python process receives only the permitted handbook and a preset query. It returns token overlap counts and vectors. PostgreSQL runs an exact pgvector scan. Reciprocal rank fusion and cosine reranking select a verbatim extract. Unknown prompts abstain. |
| 4 | The Next.js static portal separates journal, goal preview, booking and staff projections. The role switcher is a simulation available to every visitor within their own sandbox. Never enter real data. |
| 5 | Eight fixed half-hour intervals use an active-slot unique index and transaction locks. A UUID makes reservation retries idempotent. The appointment row carries pending calendar work. Retry and outage transitions are manual simulations. |
| 6 | Human help stays available after API failure on an already loaded page. Contact details are fictional. Only capacity is displayed. Counts are suppressed below five distinct students, which the fixture cannot reach. No free-text analytics or drill-down. |
| 7 | CI builds the portal and checks embedded and standalone databases. Version tags package a Docker image artifact for manual promotion. |

The design builds on the campus booking use case illustrated by [IIT Roorkee's Wellness Centre](https://wellness.iitr.ac.in/) and the sharing questions raised by [Wysa](https://www.wysa.com/faq). This demo concentrates on replaying access, evidence and consent transitions under contention. It makes no comparative efficacy claim.

## Evidence and limits

See [regression results](RESULTS.md). The fixed v1 fixture in evaluate.ts pairs six questions per language with each campus. Three per language are answerable, two lack evidence and one triggers the support route. English sources are quoted for every language. Rank metrics score source topics on answerable queries. Latency includes Python startup and all rankers together. Wilson intervals are descriptive only. Examples share vocabulary and repeat across campuses. These are development cases without independent language review or held-out validation.

| Provider | Operation | Status on 29 December 2026 | Fallback and limits |
| --- | --- | --- | --- |
| PostgreSQL | RLS, constraints, exact vector search | PGlite, local PostgreSQL and hosted Neon PostgreSQL 16 passed. Hosted checks covered the restricted runtime role, campus access, administrator visibility and separate visitors. | [Compose passed](https://github.com/sidg2hp/mindsettler/actions/runs/52359744422) with 12 s readiness and 85.6 MiB application peak |
| Browser | Desktop and mobile walkthrough | Passed in Brave and Chrome on CI | Hosted walk-in search, policy replacement, simulated calendar outage, booking consent and offline support tested on Render. External invitations remain disabled. |
| Google Calendar / Meet | Insert, poll, move, cancel | Live verification pending. Duplicate insertion, poll, move and repeated cancellation tested with mock HTTP | Simulator only in the server. calendar.ts is a separate adapter for an authorised disposable calendar. No callbacks or background synchronisation. |
| Multilingual E5 | Local embeddings | Quantized ONNX evaluation completed | Hand-coded concept vectors remain the default. No generative model is required. |

## Compare the local encoder

The [E5 evaluation](RESULTS-E5.md) matched 12 of 18 expected extracts versus 18 of 18 for the default concept rules on the synthetic v1 cases. Both approaches used the same initial topic gate and human-support routing. A retrieved passage can be cited accurately yet answer the wrong question. These fixtures favour the rules that were written for this vocabulary. Keep the encoder opt-in until an independent evaluation supports changing the default.

To reproduce, activate a Python 3.12 virtual environment and run the following. The helper verifies the [multilingual E5 weights and vocabulary](https://huggingface.co/Xenova/multilingual-e5-small) before use. Keep the cache outside the checkout.

```sh
pip install -r requirements-e5.txt
python fetch_e5.py ../e5-cache
E5_ONNX_PATH="$PWD/../e5-cache" npx tsx evaluate.ts
```

Set E5_ONNX_PATH on the server only for a private test. Each eligible query starts a local inference process. Timeouts and model load failures show an unavailable state. The public demo has no model dependency.

## Deployment and rollback

For native PostgreSQL, supply distinct URL-safe alphanumeric secrets through OWNER_PASSWORD and RUNTIME_PASSWORD. Run `docker compose up --build` with port 8031 available. The database is disposable tmpfs. The owner runs schema.sql and runtime.sql once. The server receives only the restricted login. Stop with `docker compose down`. For another Docker host, deploy the Dockerfile with PORT set by the host. Use DATABASE_URL with the pre-provisioned restricted role when memory is constrained. The embedded benchmark exceeded 512 MiB. The hosted demo uses a separate Neon Free database in Singapore. Its application role cannot bypass row-level security.

Use one replica with TLS at the edge. The in-memory token table, 150-session cap and per-peer 180 requests/minute limit are process-local. Shared proxies may share this quota. Restart invalidates tokens and can orphan rows on a persistent database. Use only disposable demo databases. For rollback, stop traffic, redeploy a previously tested tag against a fresh database and rerun the browser scenario. Block release on any isolation failure.

This initial portfolio release omits institutional identity, independent editorial approval, qualified review of support contacts, lead-time analytics and automated retention after crashes. It is unsuitable for clinical or real student use.

The [Render blueprint](render.yaml) expects a disposable external PostgreSQL database with pgvector. Initialise the schema and restricted runtime role with the owner using `psql -v ON_ERROR_STOP=1 -f schema.sql -f runtime.sql` and RUNTIME_PASSWORD set in that process only. Store the restricted login connection string as DATABASE_URL on the service. After deployment run the two-campus isolation tests against a separate, equivalently configured test database. The /health endpoint tests the restricted database role, vector distance and an empty visitor context. Run `APP_URL=https://your-service.example python browser.py` to check it and the student journey on the deployed demo.

## Hosted demo · 29 December 2026

First deployment took 96 seconds from build request to live status. The application uses a restricted Neon login and only simulated calendar operations. These elapsed times include the image build. [Render Free](https://render.com/docs/free) sleeps after 15 idle minutes and shares 750 running hours per month across the workspace. Allow time for the first request after sleep. If the service is unavailable, use the walkthrough above or run locally. Automatic deployment is off.

## Container smoke test

On pushes and pull requests, GitHub Actions builds the Compose stack and runs the browser scenario against the application container and a disposable PostgreSQL instance. The application has a 512 MiB memory limit with swap disabled during the check. The job summary records elapsed time from Compose startup to the first healthy response and peak application memory from the container control group. The database and image build are outside that memory limit. Hosted service cold starts and CPU quotas require a separate measurement.
