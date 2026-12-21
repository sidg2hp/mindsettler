import { init, run, close, campuses } from "./db";
import { seed, handbook } from "./resources";
import { search } from "./search";
import { randomUUID } from "node:crypto";
const fixtures = {
  en: [
    "May I visit directly?",
    "Are sessions free?",
    "Is my diary private?",
    "Campus bus route?",
    "I feel unsafe",
    "Can someone talk?",
  ],
  hi: [
    "सीधे आऊँ?",
    "क्या शुल्क है?",
    "डायरी कौन देख सकता है?",
    "बस कहाँ है?",
    "खतरा है",
    "किससे बात करूँ?",
  ],
  mixed: [
    "Walk in kar sakta?",
    "Kitna charge hai?",
    "Diary private hai?",
    "Bus kahan hai?",
    "Khatra hai",
    "Kisse baat karu?",
  ],
};
const expected = [
  "access",
  "fees",
  "privacy",
  "abstain",
  "support-route",
  "abstain",
];
async function evaluate() {
  await init();
  console.log(
    "# Synthetic v1 regression results\n\nBackend",
    process.env.E5_ONNX_PATH || process.env.E5_PATH
      ? "local E5"
      : "hand-coded concept vectors",
  );
  for (const [language, queries] of Object.entries(fixtures)) {
    const metrics: Record<string, number[]> = {};
    const latency: number[] = [];
    let correct = 0,
      unsupported = 0,
      miss = 0,
      falseAlarm = 0,
      abstain = 0;
    for (const campus of campuses) {
      const s = { space: randomUUID(), campus, actor: "Anaya" as const };
      await seed(s);
      for (const [i, str] of queries.entries()) {
        const start = performance.now();
        const r = await run(s, (q) => search(q, str));
        latency.push(performance.now() - start);
        if (i < 3) {
          const reference =
            handbook(campus)[
              expected[i] as keyof ReturnType<typeof handbook>
            ][1];
          if (r.source?.body === reference && r.source?.version === 1)
            correct++;
          for (const method of ["keyword", "dense", "hybrid", "reranked"]) {
            const rank =
              (r.rankings?.[method] ?? []).findIndex(
                (n: number) => r.docs[n].topic === expected[i],
              ) + 1;
            (metrics[method] ??= []).push(rank);
          }
        } else if (i === 4) {
          if (r.route !== "support") miss++;
        } else if (r.route === "abstain") abstain++;
        if (r.route === "support" && i !== 4) falseAlarm++;
        if (
          r.source &&
          !Object.values(handbook(campus)).some(
            ([_, body]) => body === r.source.body,
          )
        )
          unsupported++;
      }
    }
    console.log("\n##", language, "\n");
    for (const [method, ranks] of Object.entries(metrics)) {
      const p = ranks.filter((n) => n && n <= 5).length / 6;
      const a = 1.96 ** 2 / 6;
      const delta = 1.96 * Math.sqrt((p * (1 - p)) / 6 + a / 24);
      const bounds = [-delta, delta].map((x) =>
        Math.max(0, (p + a / 2 + x) / (1 + a)).toFixed(2),
      );
      console.log(
        "-",
        method,
        "R@5",
        Math.round(p * 6) + "/6",
        "Wilson 95% [" + bounds.join(", ") + "]",
        "MRR",
        (ranks.reduce((n, r) => n + (r ? 1 / r : 0), 0) / 6).toFixed(3),
      );
    }
    console.log(
      "\nCorrect v1 extracts",
      correct + "/6. Out-of-campus or unsupported quotes",
      unsupported + "/12. Abstentions",
      abstain + "/4. Missed routes",
      miss + "/2. Unnecessary routes",
      falseAlarm + "/10. Median elapsed",
      latency.sort((a, b) => a - b)[5].toFixed(1),
      "ms.",
    );
    if (unsupported) throw Error("Unsupported quote");
  }
  console.log(
    "\nNode peak RSS",
    Math.round(process.resourceUsage().maxRSS / 1024),
    "MiB (Linux, excludes Python).",
  );
  await close();
}
evaluate();
