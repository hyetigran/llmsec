# Contract-first Agent communication, in-process for MVP

The four Agents communicate through typed, versioned message contracts (JSON Schema), but for the MVP timeline they are wired together via direct in-process calls rather than a message queue or separate services. The contract is the seam; the transport is not. Splitting an Agent into its own service later is a transport swap against an unchanged contract, not a redesign.

## Considered Options

- Pure in-process calls with no formal contract: rejected because the assignment's later integration exercise requires a peer to build one Agent independently and integrate through the published contract alone, with no shared source access — retrofitting a contract after the fact would be a costly rewrite.
- Real message-queue/service infrastructure now: rejected as more setup time than the 2.5-hour Architecture Defense / Tuesday MVP window justifies, given the contract-first approach gets the same future-proofing without the infrastructure cost this week.
