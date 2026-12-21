import { execFile } from "node:child_process";
import { Query } from "./db";
export const prompts = [
  "Can I walk in?",
  "क्या मैं बिना अपॉइंटमेंट आ सकती हूँ?",
  "Bina appointment aa sakta hoon?",
  "What are the fees?",
  "Who can see my journal?",
  "How do I reschedule?",
  "When does the library close?",
  "I need urgent help",
];
export async function search(q: Query, question: string) {
  // Reviewers can see archived revisions in the directory, never in answers.
  const docs = await q(
    "select topic,title,body,version,stage,source,effective,expires,language,audience from resources where stage='published' and effective<=current_date and (expires is null or expires>current_date) order by topic,version desc",
  );
  const result = await new Promise<any>((resolve, reject) => {
    const child = execFile(
      "python3",
      ["retrieval.py"],
      {
        timeout: process.env.E5_ONNX_PATH || process.env.E5_PATH ? 90000 : 3000,
      },
      (err, out) => {
        try {
          if (err) reject(err);
          else resolve(JSON.parse(out));
        } catch (e) {
          reject(e);
        }
      },
    );
    child.stdin?.on("error", reject);
    child.stdin?.end(JSON.stringify({ question, docs }));
  });
  if (result.route) return result;
  const [query, ...vectors] = result.vectors;
  const scores = await q(
    "select ord-1 as id,1-(value::text::vector <=> $1::vector) as score from json_array_elements($2::json) with ordinality as t(value,ord)",
    [JSON.stringify(query), JSON.stringify(vectors)],
  );
  const order = (fn: (i: number) => number) =>
    docs
      .map((_, i) => i)
      .filter((i) => fn(i) > 0)
      .sort((a, b) => fn(b) - fn(a));
  const kw: number[] = result.keywords;
  const similarity = (i: number) =>
    scores.find((x) => Number(x.id) === i).score;
  const keyword = order((i) => kw[i]);
  const dense = order(similarity);
  const fusion = (i: number) =>
    [keyword, dense].reduce(
      (n, list) => n + (list.includes(i) ? 1 / (61 + list.indexOf(i)) : 0),
      0,
    );
  const hybrid = order(fusion);
  const reranked = order((i) => fusion(i) + similarity(i));
  const source = docs[reranked[0]];
  if (!source || similarity(reranked[0]) < 0.4) return { route: "abstain" };
  if (docs.filter((d) => d.topic === source.topic).length > 1)
    return { route: "conflict" };
  return {
    route: "answer",
    source,
    rankings: { keyword, dense, hybrid, reranked },
    docs,
  };
}
