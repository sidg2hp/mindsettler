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


def pool_embeddings(hidden, attention):
    import numpy as np

    mask = attention[:, :, None]
    pooled = (hidden * mask).sum(1) / np.maximum(1, mask.sum(1))
    return pooled / np.maximum(1e-10, np.linalg.norm(pooled, axis=1, keepdims=True))


def onnx_vectors(folder, texts):
    from pathlib import Path
    import numpy as np
    import onnxruntime as ort
    import sentencepiece as sp

    tokenizer = sp.SentencePieceProcessor(model_file=str(Path(folder) / "vocab.model"))
    # XLM-R reserves 0, 1, 2, 3 for start, pad, end and unknown.
    rows = [
        [0]
        + [3 if token == 0 else token + 1 for token in tokenizer.encode(text)[:510]]
        + [2]
        for text in texts
    ]
    padded = np.full((len(rows), max(map(len, rows))), 1, dtype=np.int64)
    for i, row in enumerate(rows):
        padded[i, : len(row)] = row
    options = ort.SessionOptions()
    options.intra_op_num_threads = 2
    model = ort.InferenceSession(
        str(Path(folder) / "model_quantized.onnx"),
        options,
        providers=["CPUExecutionProvider"],
    )
    inputs = {
        "input_ids": padded,
        "attention_mask": (padded != 1).astype(np.int64),
        "token_type_ids": np.zeros_like(padded),
    }
    hidden = model.run(["last_hidden_state"], inputs)[0]
    return pool_embeddings(hidden, inputs["attention_mask"]).tolist()


def retrieve(question, docs):
    if re.search(r"unsafe|urgent|danger|खतरा|khatra", question.lower()):
        return {"route": "support"}
    words = tokens(question)
    texts = [d["title"] + " " + d["body"] for d in docs]
    vectors = [encode(s) for s in [question] + texts]
    if sum(vectors[0]) < 1:
        return {"route": "abstain"}
    if os.getenv("E5_ONNX_PATH"):
        vectors = onnx_vectors(
            os.environ["E5_ONNX_PATH"],
            ["query: " + question] + ["passage: " + s for s in texts],
        )
    elif os.getenv("E5_PATH"):
        from sentence_transformers import SentenceTransformer

        model = SentenceTransformer(os.environ["E5_PATH"], local_files_only=True)
        vectors = model.encode(
            ["query: " + question] + ["passage: " + s for s in texts],
            normalize_embeddings=True,
        ).tolist()
    return {"vectors": vectors, "keywords": [len(words & tokens(s)) for s in texts]}


if __name__ == "__main__":
    print(json.dumps(retrieve(**json.load(sys.stdin))))
