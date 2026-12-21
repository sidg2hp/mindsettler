"""One JSON request over stdin per search. No user records or network calls."""

import json
import os
import re
import sys

concepts = [
    "walk appointment visiting bina directly बिना सीधे अपॉइंटमेंट",
    "hours opens closes open timing kab बजे खुलता",
    "fees cost free charge kitna paise शुल्क पैसे",
    "journal private privacy diary देख डायरी",
    "reschedule change बदल बदलना badlu",
    "circles समूह group",
    "coordinator support human contact help मदद इंसान",
]


def tokens(s):
    return set(re.findall(r"[a-z0-9\u0900-\u097f]+", s.lower())) - set(
        "what are the to at a my can i is do for and from in".split()
    )


def encode(s):
    t = tokens(s)
    return [int(bool(t & set(c.split()))) for c in concepts] + [0.1]


def retrieve(question, docs):
    if re.search(r"unsafe|urgent|danger|खतरा|khatra", question.lower()):
        return {"route": "support"}
    words = tokens(question)
    texts = [d["title"] + " " + d["body"] for d in docs]
    vectors = [encode(s) for s in [question] + texts]
    if sum(vectors[0]) < 1:
        return {"route": "abstain"}
    if os.getenv("E5_PATH"):
        from sentence_transformers import SentenceTransformer

        model = SentenceTransformer(os.environ["E5_PATH"], local_files_only=True)
        vectors = model.encode(
            ["query: " + question] + ["passage: " + s for s in texts],
            normalize_embeddings=True,
        ).tolist()
    return {"vectors": vectors, "keywords": [len(words & tokens(s)) for s in texts]}


if __name__ == "__main__":
    print(json.dumps(retrieve(**json.load(sys.stdin))))
