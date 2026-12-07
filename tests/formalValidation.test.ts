import { createValidationReport } from "../runtime/validation";
import { evaluateExit } from "../runtime/vision";
import type { ProofEvidence, ValidationInput } from "../runtime/validation";

const artifact = {
  name: "vector_ops.c",
  kind: "code" as const,
  sha256: "a".repeat(64)
};

function proof(overrides: Partial<ProofEvidence> = {}): ProofEvidence {
  return {
    proofId: "no-overflow",
    artifactSha256: artifact.sha256,
    kind: "SMT",
    status: "PROVEN",
    statement: "No existe overflow para el rango declarado.",
    scope: "n <= 10000; enteros sin signo de 32 bits.",
    tool: "z3",
    toolVersion: "4.x",
    cases: 5,
    durationMs: 12,
    origin: "CI",
    attested: true,
    attestationRef: "csg:test-attestation",
    trustedAssumptions: ["La versión declarada de Z3 es correcta."],
    ...overrides
  };
}

function input(overrides: Partial<ValidationInput> = {}): ValidationInput {
  return {
    runId: "validation-test-001",
    artifact,
    requiredProofIds: ["no-overflow"],
    proofs: [proof()],
    trustBase: ["Z3", "GitHub Actions"],
    ...overrides
  };
}

const accepted = createValidationReport(input(), "2026-12-06T00:00:00.000Z");
if (accepted.outcome !== "ACCEPTED") throw new Error("All attested required proofs must be accepted.");

const unresolved = createValidationReport(input({
  proofs: [proof({ status: "UNRESOLVED" })]
}));
if (unresolved.outcome !== "INCOMPLETE") throw new Error("An unresolved obligation must never be accepted.");

const notRun = createValidationReport(input({
  proofs: [proof({ status: "NOT_RUN" })]
}));
if (notRun.outcome !== "INCOMPLETE") throw new Error("A non-executed obligation must never be accepted.");

const missing = createValidationReport(input({ proofs: [] }));
if (missing.outcome !== "INCOMPLETE" || missing.missingProofIds[0] !== "no-overflow") {
  throw new Error("Missing required evidence must remain incomplete.");
}

const untrusted = createValidationReport(input({
  proofs: [proof({ attested: false, attestationRef: undefined })]
}));
if (untrusted.outcome !== "INCOMPLETE") throw new Error("Unattested user/worker claims must not satisfy proof requirements.");

const refuted = createValidationReport(input({
  proofs: [proof({ status: "REFUTED", counterexample: "x=4294967296" })]
}));
if (refuted.outcome !== "REJECTED") throw new Error("A verified counterexample must reject validation.");

const noObligations = createValidationReport(input({ requiredProofIds: [] }));
if (noObligations.outcome !== "INCOMPLETE") throw new Error("An empty proof plan must not be accepted.");

let duplicateRejected = false;
try {
  createValidationReport(input({ proofs: [proof(), proof()] }));
} catch {
  duplicateRejected = true;
}
if (!duplicateRejected) throw new Error("Duplicate proof IDs must be rejected.");

let digestRejected = false;
try {
  createValidationReport(input({ artifact: { ...artifact, sha256: "not-a-hash" } }));
} catch {
  digestRejected = true;
}
if (!digestRejected) throw new Error("Invalid artifact digests must be rejected.");

let staleEvidenceRejected = false;
try {
  createValidationReport(input({ proofs: [proof({ artifactSha256: "b".repeat(64) })] }));
} catch {
  staleEvidenceRejected = true;
}
if (!staleEvidenceRejected) throw new Error("Proofs for a different artifact digest must be rejected.");

const exitBase = {
  declaredVision: "Correctness proof required",
  evidenceAvailable: true,
  testsPassed: true,
  observedExcess: []
};
const exitWithoutFormal = evaluateExit({ ...exitBase, requireFormalValidation: true });
if (exitWithoutFormal.status !== "REVIEW") throw new Error("Exit Gate must require formal evidence when configured.");
const exitAccepted = evaluateExit({ ...exitBase, requireFormalValidation: true, validationOutcome: "ACCEPTED" });
if (exitAccepted.status !== "READY") throw new Error("Exit Gate may be READY when required validation is accepted.");
const exitRejected = evaluateExit({ ...exitBase, validationOutcome: "REJECTED" });
if (exitRejected.status !== "BLOCKED") throw new Error("A verified refutation must block Exit Gate.");

console.log(JSON.stringify({
  accepted: accepted.outcome,
  unresolved: unresolved.outcome,
  notRun: notRun.outcome,
  missing: missing.outcome,
  untrusted: untrusted.outcome,
  refuted: refuted.outcome,
  noObligations: noObligations.outcome,
  duplicateRejected,
  digestRejected,
  staleEvidenceRejected,
  exitWithoutFormal: exitWithoutFormal.status,
  exitAccepted: exitAccepted.status,
  exitRejected: exitRejected.status
}));
