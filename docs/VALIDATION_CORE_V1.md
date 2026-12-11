# NEXUS Validation Core V1

## Purpose

The Validation Core converts execution and formal-check evidence into a conservative decision that NEXUS can later consume from its Exit Gate. It remains independent of a specific solver, programming language, LLM provider or compute host.

The TypeScript core aggregates proof evidence. Local adapter contracts now exist for the formal repository and Google-Q-CVCC, but their output is not automatically trusted and is not yet connected to a production Local Runner.

## Evidence model

Each proof record contains:

- a stable proofId and proof class;
- the SHA-256 digest of the exact artifact version that was checked;
- a status: PROVEN, REFUTED, UNRESOLVED or NOT_RUN;
- the exact statement and domain/scope being checked;
- tool name/version, elapsed time and optional case count;
- optional counterexample and trusted assumptions;
- evidence origin and an attestation reference.

A proof whose artifact digest does not exactly match the report's artifact is rejected as stale or unrelated evidence.

| Outcome | Meaning |
|---|---|
| ACCEPTED | Every required obligation is PROVEN, refers to the exact artifact digest and has been attested by a trusted server-side verifier. |
| REJECTED | At least one attested proof found a counterexample. |
| INCOMPLETE | Required evidence is missing, not executed, unresolved or not attested. |

A timeout, solver error, unavailable tool or missing proof is never converted to success. A user-declared result cannot satisfy a required proof.

## Lessons adapted from verificacion_formal

NEXUS adopts the methodological lessons: exact proof scopes, first-class counterexamples, unresolved obligations, explicit trust assumptions, distinction among exhaustive/SMT/BMC/tests and traceability from artifact digest to proof records.

The current upstream verificacion_formal repository declares AGPL-3.0 in its LICENSE file. Its README contains an older ELv2 statement; the license notices and provenance of each upstream component must be considered before distribution. NEXUS currently integrates by an explicit local adapter rather than copying the implementation.

## Local adapter boundaries

- integrations/formal/runner.py invokes fixed Z3/CBMC scripts from a separately configured checkout. Its responses are LOCAL_RUNNER observations with attested=false.
- integrations/google_q_cvcc/adapter.py invokes a fixed allowlist of AUTO_MVP operations from a separately installed Apache-2.0 package. It is a computational/domain adapter, not a proof authority.
- Neither adapter is exposed as a public execution endpoint.
- Running formal obligations over the formal repository's own source does not automatically prove a different NEXUS workspace artifact.

## Security boundary

The Validation Core is a pure aggregation function, not an authentication boundary or sandbox. A future Local Runner or remote worker must:

- authenticate runner-to-NEXUS communication;
- verify CSG attestations server-side before setting attested=true;
- bind every result to the exact SHA-256 of the artifact and the executed obligation;
- apply process, memory, CPU, wall-clock and output limits;
- isolate untrusted builds/tests from the NEXUS web process;
- never accept a browser-provided attested flag as proof of verification.

The web process exposes capability metadata only. It must not expose a general-purpose shell or Jupyter kernel to the public Internet.

## Explicit non-goals in this milestone

- running Z3, CBMC, gcc, pytest or arbitrary commands from the public API;
- claiming universal correctness or zero defects;
- treating LLM review as proof;
- using CVCC performance scores or proxy estimates as formal proof;
- using CSG as a mathematical or behavioral validator;
- setting ACCEPTED until trusted attestation and exact artifact binding are implemented.

## References

- Google-Q-CVCC adapter architecture: INTEGRATION_ARCHITECTURE_V1.md
- Operational limits: OPERATIVE_V1.md
