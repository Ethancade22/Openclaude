from __future__ import annotations

import hashlib
import re
from dataclasses import dataclass, field
from typing import Any


def compute_simhash(text: str) -> str:
    tokens = tokenize(text)
    vector = [0] * 64
    for token in tokens:
        digest = int(hashlib.sha256(token.encode("utf-8")).hexdigest()[:16], 16)
        for bit in range(64):
            if digest & (1 << bit):
                vector[bit] += 1
            else:
                vector[bit] -= 1
    fingerprint = 0
    for bit, weight in enumerate(vector):
        if weight >= 0:
            fingerprint |= 1 << bit
    return f"{fingerprint:016x}"


def hamming_similarity(left: str, right: str) -> float:
    left_value = int(left, 16)
    right_value = int(right, 16)
    distance = (left_value ^ right_value).bit_count()
    return 1 - (distance / 64)


@dataclass
class DedupIndex:
    seen_urls: set[str] = field(default_factory=set)
    seen_simhashes: set[str] = field(default_factory=set)

    def check_duplicate(self, url: str, simhash: str, threshold: float = 0.9) -> dict[str, Any]:
        normalized = normalize_url(url)
        if normalized in self.seen_urls:
            return {"is_duplicate": True, "matchedLevel": "url", "similarity": 1.0}

        for existing in self.seen_simhashes:
            similarity = hamming_similarity(existing, simhash)
            if similarity >= threshold:
                self.seen_urls.add(normalized)
                self.seen_simhashes.add(simhash)
                return {
                    "is_duplicate": True,
                    "matchedLevel": "simhash",
                    "similarity": similarity,
                }

        self.seen_urls.add(normalized)
        self.seen_simhashes.add(simhash)
        return {"is_duplicate": False, "matchedLevel": None, "similarity": 0.0}


def tokenize(text: str) -> list[str]:
    return re.findall(r"[\w\u4e00-\u9fff]+", text.lower())


def normalize_url(url: str) -> str:
    return url.rstrip("/").lower()


DEFAULT_INDEX = DedupIndex()


def check_duplicate(url: str, simhash: str, threshold: float = 0.9) -> dict[str, Any]:
    return DEFAULT_INDEX.check_duplicate(url, simhash, threshold=threshold)
