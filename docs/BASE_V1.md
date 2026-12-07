# NEXUS BASE V1

**What this is:** the official product base for NEXUS as a competitive platform for governed computational engineering — not a monolithic agent, not a Gemini-dependent app and not a claim of universally verified software.

## In scope

- Product UI: Crear / Analizar / Experimentar / Recursos / Management / Render.
- Exit Gate: final vision, evidence, constitution and explicit release approval.
- Runtime: authority, evidence, promotion, sandbox helpers and LLaMA/Ollama interpreter with deterministic fallback.
- Validation Core V1: solver-independent evidence schema, required-obligation aggregation, tri-state proof status and optional Exit Gate enforcement.
- LLM provider and execution-provider separation: model output is a proposal; independent runners and validators provide evidence.
- Canonical docs: concept, fundamentals, vision, operative cut, sandbox and validation core.

## Out of scope in this milestone

- Public execution of arbitrary user code.
- A general-purpose terminal or Jupyter kernel exposed from the public web service.
- A production Local Runner or remote solver fleet.
- Automatic publication to GitHub, cloud providers or third-party accounts.
- Kernel/container isolation guarantees not yet implemented.
- CSG adapter and cryptographic attestation verification (interface to be integrated next).
- Legacy encrypted `.nexus.pkg` backup flow; its removal is a separate migration task.

## Product rule

`LLM proposes → NEXUS plans → runner executes → independent validators produce evidence → CSG attests provenance → Exit Gate evaluates → user authorizes promotion`.

A validation report's `ACCEPTED` outcome means only that every required obligation in that report was proven within its declared scope and the evidence was attested. It is not a universal correctness claim.

## How to run

```bash
npm install
npm run dev
```

Optional Ollama configuration: `OLLAMA_URL` and `LLAMA_MODEL` in `.env`.

## How to verify

```bash
npm run lint
npm run build
npm run test:runtime
npm run test:reactive
npm run test:validation
```

The Validation Core's execution and CSG verification adapters are not connected yet. The capabilities endpoint reports this explicitly. See [VALIDATION_CORE_V1.md](VALIDATION_CORE_V1.md).
