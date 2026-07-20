# Target-agnostic architecture via a Target Adapter

AgentForge must attack platforms other than OpenEMR, not just the Clinical Co-Pilot, so no Agent may contain Target-specific assumptions — all Target-specific knowledge lives in a Target Adapter behind a generic contract. The adapter exposes a conversational, tool-visible interface (`sendMessage`/session control, response text) plus a required `Resource Access` signal describing what data the Target touched, with raw `Tool Call` traces as an optional field populated only when a Target exposes them directly.

## Considered Options

- Text-only adapter (`sendMessage(text) → text`): rejected because it can't support tool-misuse or upload-based injection testing without special-casing OpenEMR anyway, defeating the purpose.
- Full instrumentation (adapter reads the Target's internal logs/traces): rejected as the base contract because it forces deep per-Target integration work, undermining "app agnostic." Left as an optional adapter capability, not a requirement.
- Required raw `toolCalls[]` in the base contract: rejected after checking the real OpenEMR Co-Pilot API (`POST /copilot/v2/chat`), which exposes no tool-call trace at all — only `citations[]`. The contract needed a Target-agnostic proxy (`Resource Access`) as the required field, with raw tool traces demoted to optional.
