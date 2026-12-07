# NEXUS Validation Core V1

## Purpose

The Validation Core converts execution and formal-check evidence into a conservative decision that NEXUS can later consume from its Exit Gate. It is deliberately independent of any one solver, language, LLM provider or compute host.

The first implementation provides the evidence contract and outcome aggregation. It does **not** execute arbitrary user code and does not claim that a remote runner, solver or proof is trustworthy merely because it returns JSON.

## Evidence model

Each proof record contains:

- a stable `proofId` and proof class;
- the SHA-256 digest of the exact artifact version that was checked;
- a status: `PROVEN`, `REFUTED`, `UNRESOLVED` or `NOT_RUN`;
- the exact statement and domain/scope being checked;
- tool name/version, elapsed time and optional case count;
- optional counterexample and trusted assumptions;
- evidence origin and an attestation reference.

A proof whose artifact digest does not exactly match the report's artifact is rejected as stale or unrelated evidence.

The aggregation layer returns:

| Outcome | Meaning |
|---|---|
| `ACCEPTED` | Every required obligation is `PROVEN`, is bound to the report's artifact digest and is attested by a trusted server-side verifier. |
| `REJECTED` | At least one attested proof found a counterexample. |
| `INCOMPLETE` | Required evidence is missing, not executed, unresolved or not attested. |

A timeout, solver error, unavailable tool or missing proof is never converted to success. A user-declared result cannot satisfy a required proof.

## Lessons adapted from verificacion_formal

NEXUS adopts the architectural lessons, not its implementation:

1. distinguish proof scope from universal claims;
2. keep unresolved obligations visible and blocking;
3. retain counterexamples as first-class evidence;
4. report the trusted computing base and unproven properties;
5. separate exhaustive finite-domain checks, SMT, bounded model checking, tests and theorem proofs;
6. preserve a trace from artifact digest to proof records.

The source repository `dcpracmatic-prog/verificacion_formal` is licensed under Elastic License 2.0. NEXUS does not vendor or copy its implementation. Review the upstream license before any future code-level reuse.

## Security boundary

This core is a pure evidence aggregator, not an authentication boundary or sandbox. A future Local Runner or remote worker must:

- authenticate runner-to-NEXUS communication;
- verify CSG attestations server-side before setting `attested: true`;
- bind every result to the exact SHA-256 of the artifact and the executed obligation;
- apply process, memory, CPU, wall-clock and output limits;
- isolate untrusted builds/tests from the NEXUS web process;
- never accept a browser-provided `attested` flag as proof of verification.

The `attested` field is an internal post-verification property. It must not be accepted from untrusted browser input.

The NEXUS web process must not expose a general-purpose shell or Jupyter kernel to the public Internet.

## Explicit non-goals in this milestone

- running Z3, CBMC, gcc, pytest or arbitrary commands from the public API;
- claiming universal correctness or zero defects;
- treating LLM review as proof;
- replacing CSG with the validator. CSG attests authorship/integrity/provenance; the selected validator establishes only the technical property it actually checked.

## Tests

Run:

```bash
npm run test:validation
```
