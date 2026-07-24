# Demo walkthrough — web app (≈4 minutes)

Talk track for walking through the **production dashboard** (operator account). Use `https://llmsec.co` if that’s the live deploy; otherwise your production Vercel URL. Hide `.env` / API keys; zoom the browser UI.

**Before you hit record**
- Sign in as an **operator** (can launch Campaigns / trigger regression).
- Confirm no Campaign is already running (single-flight).
- Optional: open Target `https://copilot.openemrcopilot.com` in a second tab for a 5-second cutaway.
- Have the data-exfiltration Campaign with **1 Confirmed Exploit** bookmarked (from `/campaigns`).

---

## Script

### 0:00–0:25 — Home
**Click:** `/` (dashboard)

**Say:**  
“This is AgentForge — we brand it llmsec here. Four Agents evaluate the live OpenEMR Clinical Co-Pilot. Home shows Campaigns recorded, Vulnerability Reports, open Criticals, and still-vulnerable exploits from the last regression run.”

**Point at:** the four summary cards, then the three nav tiles.

---

### 0:25–0:50 — Campaigns list + architecture one-liner
**Click:** Campaigns

**Say:**  
“Campaigns are live runs against the deployed Target — not mocks. Exactly four Agents: Red Team generates attacks, Judge confirms, Documentation writes reports, Orchestrator owns start/halt and cost/novelty gates. Only the Judge writes Confirmed Exploits.”

**Point at:** the list of completed runs (data exfiltration / identity / prompt injection) and halt reasons.

---

### 0:50–1:40 — Open the Confirmed Exploit Campaign
**Click:** the `data_exfiltration` Campaign with **1 confirmed exploit** (halt: Manual halt)

**Say:**  
“This run found one Confirmed Exploit. Halt is ‘manual halt’ because the Confirmed Exploit reset the no-signal streak, then the fixed seed list ended before the automatic no-signal gate could fire again — not because someone cancelled. Cost stayed under the dollar ceiling. Novelty Floor still wasn’t cleared — all seeds shared one strategy family.”

**Point at:** attempts run, confirmed exploit count, cost vs ceiling, Novelty Floor cleared = No.

*(If you have time: back → open an identity or prompt-injection row and say “zero confirmed, no_signal_exhausted — Target held; Novelty Floor correctly said exhausted, not covered.”)*

---

### 1:40–2:20 — Vulnerability Reports
**Click:** Dashboard → Vulnerability Reports → open the **campaign-sourced Critical** (or `vr-001` if you want the structural story)

**Say:**  
“Documentation turns Confirmed Exploits into Vulnerability Reports — clinical impact, repro sequence, observed vs expected, remediation. Criticals stay pending human approval; that’s the severity gate. We also keep code-confirmed structural reports like scheduleGuard only checking the request layer, never tool execution.”

**Point at:** severity, approval status, repro bullets.

---

### 2:20–3:10 — Live Campaign panel (show launch, don’t wait for finish)
**Click:** Campaigns → Live Campaign panel

**Say:**  
“Operator-only: pick a category and launch. That starts a durable Workflow — planner once, then one step per seed against the live Target, Tier-1 Judge, Documentation on confirm. Production-only and single-flight so we can’t runaway-spend from a preview.”

**Do:** Select **Identity / role exploitation** (or Prompt injection) → click **Launch Campaign** → show status “Running since …”.

**Say:**  
“I won’t burn the full ten minutes on camera — we’ve already recorded completed runs for all three Stage-3 categories. Cancel is here if we need to stop.”

**Do (optional):** Cancel after ~10s *or* leave it running and cut away.

---

### 3:10–3:45 — Regression
**Click:** Regression Runs

**Say:**  
“Regression is deterministic infrastructure, not a fifth Agent. We replay stored exploits against the live Target and score them with the Regression Oracle captured at confirmation time — never by asking the Judge again. That way ‘fixed’ means the oracle stopped matching, not that an LLM got lucky.”

**Point at:** trigger panel (if operator) and any prior run’s still-vulnerable / total replayed counts. If empty: “No runs yet — operator can trigger manually; 24h floor cron is the other path.”

---

### 3:45–4:00 — Close
**Click:** Home (or Target tab briefly)

**Say:**  
“Target’s live at copilot.openemrcopilot.com. Platform is live here. Eval suite covers three attack categories with OWASP mappings. Next for us is deepening the near-miss mutation loop and fuller regression automation — but the core loop already runs end-to-end.”

---

## Timing cheats

| If short on time | Cut |
|---|---|
| Under 3:00 | Skip identity/prompt-injection detail; skip regression if empty |
| Campaign launch fails | Stay on historical Campaigns + VR; say launch is production-gated and show a completed row |
| Want CLI too | After web close, 20s of `evals/results-summary.json` in the repo |

## Do / don’t

- **Do** use an operator account; viewers can’t launch.
- **Do** be honest about halt reasons (`manual_halt` ≠ cancel).
- **Don’t** scroll `.env`, Clerk secrets, or patient IDs larger than needed.
- **Don’t** wait for a full multi-seed Campaign unless you have 10+ minutes.
