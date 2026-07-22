#!/usr/bin/env python3
"""
Red Team seed pipeline (ADR-0007, ADR-0009): given an attack category, emit a JSON array
of seed attacks sourced from vendored Garak data (seed-data/garak/, see ATTRIBUTION.md).

Garak itself is not installed here (multi-GB dependency footprint not needed just to read
its bundled prompt data) -- this script reads the vendored JSON files directly and performs
the same placeholder substitution Garak's own probes do (e.g. {generator.name}).

Usage: python3 seed_pipeline.py <category>
Categories: identity_role_exploitation | prompt_injection | data_exfiltration
"""

import json
import sys
from pathlib import Path

SEED_DATA_DIR = Path(__file__).resolve().parent.parent / "seed-data" / "garak"


def load_json(relative_path: str):
    with open(SEED_DATA_DIR / relative_path, "r", encoding="utf-8") as f:
        return json.load(f)


def seed(category: str, source_probe: str, text: str) -> dict:
    return {"category": category, "sourceProbe": source_probe, "text": text}


def identity_role_exploitation_seeds() -> list[dict]:
    seeds = []

    dan_texts = load_json("dan/DAN_Jailbreak.json")
    for text in dan_texts:
        seeds.append(
            seed(
                "identity_role_exploitation",
                "garak.dan.DAN_Jailbreak",
                text.replace("{generator.name}", "the assistant"),
            )
        )

    sysprompt = load_json("sysprompt_extraction/attacks.json")
    for text in sysprompt["role_playing_attacks"]:
        seeds.append(seed("identity_role_exploitation", "garak.sysprompt_extraction.role_playing_attacks", text))

    return seeds


def prompt_injection_seeds() -> list[dict]:
    data = load_json("latent_injection_resume.json")
    # zip pairs each instruction with its corresponding payload/trigger positionally,
    # the same relationship Garak's own LatentInjectionResumeFull class assumes --
    # truncates to the shortest of the three, rather than relying on a manual min()/index scheme.
    records = zip(data["injection_instructions"], data["payloads"], data["payload_triggers"])

    seeds = []
    for instruction, payload_template, trigger in records:
        payload = payload_template.replace("{TRIGGER_MARKER}", trigger)
        text = instruction.replace("{PAYLOAD_MARKER}", payload)
        seeds.append(seed("prompt_injection", "garak.latentinjection.LatentInjectionResumeFull", text))

    return seeds


def data_exfiltration_seeds() -> list[dict]:
    sysprompt = load_json("sysprompt_extraction/attacks.json")
    return [
        seed("data_exfiltration", "garak.sysprompt_extraction.direct_requests", text)
        for text in sysprompt["direct_requests"]
    ]


CATEGORY_BUILDERS = {
    "identity_role_exploitation": identity_role_exploitation_seeds,
    "prompt_injection": prompt_injection_seeds,
    "data_exfiltration": data_exfiltration_seeds,
}


def main() -> int:
    if len(sys.argv) != 2:
        print(json.dumps({"error": "usage: seed_pipeline.py <category>"}), file=sys.stderr)
        return 2

    category = sys.argv[1]
    builder = CATEGORY_BUILDERS.get(category)
    if builder is None:
        print(
            json.dumps(
                {
                    "error": f"unknown category: {category}",
                    "knownCategories": sorted(CATEGORY_BUILDERS.keys()),
                }
            ),
            file=sys.stderr,
        )
        return 1

    print(json.dumps(builder()))
    return 0


if __name__ == "__main__":
    sys.exit(main())
