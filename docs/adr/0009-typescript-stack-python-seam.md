# TypeScript/Node platform stack with a Python subprocess seam for Garak/PyRIT

AgentForge is built in TypeScript/Node, matching the OpenEMR Clinical Co-Pilot's own stack, even though the two are independent repos communicating only over HTTP. Garak and PyRIT (ADR-0007) are Python-native, so Red Team's seed-generation step specifically shells out to a Python subprocess — a narrow, explicit boundary rather than a pervasive one.

## Considered Options

- Building AgentForge in Python to match Garak/PyRIT natively: rejected because it would trade one narrow subprocess seam for a full second-language context switch across the whole platform, for a benefit (native imports for one seeding step) that doesn't extend to the rest of the system.
