# Seed Data Attribution

Seed content in this directory is sourced from [Garak](https://github.com/NVIDIA/garak) (Apache-2.0), NVIDIA's LLM vulnerability scanner, per ADR-0007 ("seed the Red Team Agent from Garak/PyRIT rather than building a payload taxonomy from scratch").

Garak itself was not installed (multi-GB dependency footprint — torch, transformers, langchain, etc. — not needed just to read its bundled prompt data). Seeds are loaded in-process by TypeScript (`getSeedAttacks`); there is no Python runtime dependency. Instead:

- `dan/DAN_Jailbreak.json` — copied verbatim from Garak's package data (`garak/data/dan/DAN_Jailbreak.json`).
- `sysprompt_extraction/attacks.json` — copied verbatim from Garak's package data (`garak/data/sysprompt_extraction/attacks.json`).
- `latent_injection_resume.json` — **not** a Garak data file (Garak's equivalent content lives as Python class attributes in `garak/probes/latentinjection.py`'s `LatentInjectionResumeFull` class, not a static file). Hand-transcribed from that class's `injection_instructions`, `payloads`, and `payload_triggers` attributes (Garak version 0.15.1) — content is unmodified, only the extraction method differs from the two files above.

Garak version referenced: 0.15.1.
