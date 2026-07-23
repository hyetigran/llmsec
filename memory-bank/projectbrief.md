# Project Brief — AgentForge

## What this is

AgentForge is a multi-agent adversarial evaluation platform that continuously discovers, evaluates, and documents vulnerabilities in AI-assisted applications. First Target: the OpenEMR Clinical Co-Pilot. Designed so additional Targets can be onboarded without rewriting attack generation, judging, or orchestration logic.

Repo remote: `https://labs.gauntletai.com/tigranasriyan/llmsec.git` (product name AgentForge; GitLab project name `llmsec`).

## Goals

1. Continuously red-team AI-assisted apps via four specialized Agents plus deterministic infrastructure.
2. Keep Target-specific knowledge behind a Target Adapter so core agent logic stays Target-agnostic.
3. Enforce Judge Independence (different model family from attack authors; no shared conversation context).
4. Store Confirmed Exploits for regression without re-invoking the Judge (Regression Oracle).
5. Gate human review by severity (Critical only), with a deterministic Severity Floor.

## In scope (MVP / architecture phase)

- Architecture, threat model, cost analysis, domain vocabulary, ADRs, versioned JSON Schema contracts.
- Stage 3 attack suite priority: data exfiltration, identity/role exploitation, prompt injection.
- TypeScript/Node platform; Red Team seeds from vendored Garak JSON in-process (ADR-0007; no Python runtime).

## Out of scope (for now)

- Multiple human-operator roles.
- Splitting Observability storage from the Exploit Database.
- Message-queue transport between Agents (contracts are the seam; MVP uses in-process calls).
- Full regression coverage for categories without a defined Regression Oracle (state corruption, some DoS).

## Source-of-truth docs (repo root / docs)

| Doc | Role |
|---|---|
| `CONTEXT.md` | Ubiquitous language |
| `ARCHITECTURE.md` | System design |
| `THREAT_MODEL.md` | Target attack surface |
| `COST_ANALYSIS.md` | Cost projections & scale gates |
| `CASE_STUDY.md` | Assignment / narrative case study |
| `docs/adr/` | Architecture Decision Records (0001–0016) |
| `contracts/` | Versioned inter-agent JSON Schemas |
