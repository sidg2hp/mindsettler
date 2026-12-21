"""Fetch the optional local E5 encoder. No prompts or documents leave the machine."""

import hashlib
from pathlib import Path
import argparse
import tempfile
from urllib.request import urlopen

BASE = "https://huggingface.co/Xenova/multilingual-e5-small/resolve/761b726dd34fb83930e26aab4e9ac3899aa1fa78/"
FILES = [
    (
        "onnx/model_quantized.onnx",
        "model_quantized.onnx",
        "f80102d3f2a1229f387d3c81909990d8945513e347b0eab049f7de3c6f98c193",
    ),
    (
        "sentencepiece.bpe.model",
        "vocab.model",
        "cfc8146abe2a0488e9e2a0c56de7952f7c11ab059eca145a0a727afce0db2865",
    ),
]


def fetch(directory):
    directory.mkdir(parents=True, exist_ok=True)
    for source, name, digest in FILES:
        path = directory / name
        if path.exists():
            if hashlib.file_digest(path.open("rb"), "sha256").hexdigest() != digest:
                raise ValueError(f"Unexpected file at {path}")
            continue
        with tempfile.TemporaryDirectory(dir=directory) as tmp:
            partial = Path(tmp) / name
            check = hashlib.sha256()
            with (
                urlopen(BASE + source, timeout=120) as remote,
                partial.open("wb") as out,
            ):
                while chunk := remote.read(1024 * 1024):
                    check.update(chunk)
                    out.write(chunk)
            if check.hexdigest() != digest:
                raise ValueError(f"Invalid {name}")
            partial.replace(path)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("directory", type=Path)
    fetch(parser.parse_args().directory)
