import type {
  ProofEvidence,
  ValidationInput,
  ValidationReport
} from "./types";

const SHA256_RE = /^[a-f0-9]{64}$/i;
const PROOF_KINDS = new Set([
  "STATIC",
  "TEST",
  "EXHAUSTIVE",
  "SMT",
  "BOUNDED_MODEL_CHECK",
  "THEOREM",
  "DIFFERENTIAL",
  "REPRODUCIBILITY"
]);
const PROOF_STATUSES = new Set(["PROVEN", "REFUTED", "UNRESOLVED", "NOT_RUN"]);
const EVIDENCE_ORIGINS = new Set(["LOCAL_RUNNER", "REMOTE_RUNNER", "CI", "USER_DECLARED"]);

function requireText(value: unknown, field: string, max = 4000): asserts value is string {
  if (typeof value !== "string" || !value.trim() || value.length > max) {
    throw new Error(`Invalid validation input: ${field} must be a non-empty string (max ${max}).`);
  }
}

function validateProof(proof: ProofEvidence, index: number, artifactSha256: string): void {
  if (!proof || typeof proof !== "object") throw new Error(`Invalid proof at index ${index}.`);
  requireText(proof.proofId, `proofs[${index}].proofId`, 120);
  requireText(proof.artifactSha256, `proofs[${index}].artifactSha256`, 64);
  requireText(proof.statement, `proofs[${index}].statement`);
  requireText(proof.scope, `proofs[${index}].scope`);
  requireText(proof.tool, `proofs[${index}].tool`, 200);

  if (!SHA256_RE.test(proof.artifactSha256)) {
    throw new Error(`Invalid artifact digest for proof ${proof.proofId}.`);
  }
  if (proof.artifactSha256.toLowerCase() !== artifactSha256.toLowerCase()) {
    throw new Error(`Proof ${proof.proofId} refers to a different artifact version.`);
  }
  if (!PROOF_KINDS.has(proof.kind)) throw new Error(`Invalid proof kind for ${proof.proofId}.`);
  if (!PROOF_STATUSES.has(proof.status)) throw new Error(`Invalid proof status for ${proof.proofId}.`);
  if (!EVIDENCE_ORIGINS.has(proof.origin)) throw new Error(`Invalid evidence origin for ${proof.proofId}.`);
  if (typeof proof.attested !== "boolean") throw new Error(`Proof ${proof.proofId} must declare attested as a boolean.`);
  if (proof.cases !== undefined && (!Number.isSafeInteger(proof.cases) || proof.cases < 0)) {
    throw new Error(`Invalid cases count for ${proof.proofId}.`);
  }
  if (proof.durationMs !== undefined && (!Number.isFinite(proof.durationMs) || proof.durationMs < 0)) {
    throw new Error(`Invalid duration for ${proof.proofId}.`);
  }
  if (proof.attested && (!proof.attestationRef || !proof.attestationRef.trim())) {
    throw new Error(`Attested proof ${proof.proofId} must include an attestation reference.`);
  }
  if (proof.origin === "USER_DECLARED" && proof.attested) {
    throw new Error(`User-declared proof ${proof.proofId} cannot be treated as an attested runner result.`);
  }
}

/**
 * Aggregates evidence produced by trusted validation adapters.
 *
 * ACCEPTED means every required proof is PROVEN, refers to the exact artifact
 * digest in this report and has been attested by a trusted verifier.
 * It does not mean that the whole program is correct for every possible input.
 *
 * This is a pure aggregation function, not an authentication boundary.
 * Callers must obtain attested evidence from a server-side CSG verifier.
 */
export function createValidationReport(input: ValidationInput, generatedAt = new Date().toISOString()): ValidationReport {
  requireText(input?.runId, "runId", 160);
  requireText(input?.artifact?.name, "artifact.name", 300);

  if (!input.artifact || !SHA256_RE.test(input.artifact.sha256 || "")) {
    throw new Error("Invalid validation input: artifact.sha256 must be a 64-character SHA-256 hex digest.");
  }
  if (!["code", "document", "project", "binary", "dataset", "other"].includes(input.artifact.kind)) {
    throw new Error("Invalid validation input: unsupported artifact kind.");
  }
  if (!Array.isArray(input.requiredProofIds) || input.requiredProofIds.length > 500) {
    throw new Error("Invalid validation input: requiredProofIds must be an array of at most 500 entries.");
  }
  if (!Array.isArray(input.proofs) || input.proofs.length > 1000) {
    throw new Error("Invalid validation input: proofs must be an array of at most 1000 entries.");
  }

  const requiredProofIds = input.requiredProofIds.map((id, index) => {
    requireText(id, `requiredProofIds[${index}]`, 120);
    return id;
  });
  if (new Set(requiredProofIds).size !== requiredProofIds.length) {
    throw new Error("Invalid validation input: required proof IDs must be unique.");
  }

  input.proofs.forEach((proof, index) => validateProof(proof, index, input.artifact.sha256));
  const proofMap = new Map<string, ProofEvidence>();
  for (const proof of input.proofs) {
    if (proofMap.has(proof.proofId)) throw new Error(`Duplicate proof ID: ${proof.proofId}`);
    proofMap.set(proof.proofId, proof);
  }

  const missingProofIds = requiredProofIds.filter(id => !proofMap.has(id));
  const untrustedRequiredProofIds = requiredProofIds.filter(id => {
    const proof = proofMap.get(id);
    return !!proof && (!proof.attested || proof.origin === "USER_DECLARED");
  });

  const verifiedRefutations = input.proofs.filter(
    proof => proof.status === "REFUTED" && proof.attested && proof.origin !== "USER_DECLARED"
  );
  const blockingReasons: string[] = [];

  if (requiredProofIds.length === 0) {
    blockingReasons.push("No se definieron obligaciones requeridas; no puede emitirse ACCEPTED.");
  }
  if (missingProofIds.length) {
    blockingReasons.push(`Faltan obligaciones requeridas: ${missingProofIds.join(", ")}.`);
  }
  if (untrustedRequiredProofIds.length) {
    blockingReasons.push(`La evidencia requerida no tiene atestación verificada: ${untrustedRequiredProofIds.join(", ")}.`);
  }

  for (const id of requiredProofIds) {
    const proof = proofMap.get(id);
    if (!proof) continue;
    if (proof.status === "UNRESOLVED") blockingReasons.push(`La obligación ${id} quedó NO RESUELTA.`);
    if (proof.status === "NOT_RUN") blockingReasons.push(`La obligación ${id} no se ejecutó.`);
    if (proof.status === "REFUTED" && !verifiedRefutations.includes(proof)) {
      blockingReasons.push(`La refutación de ${id} no está atestada y requiere revisión.`);
    }
  }

  if (verifiedRefutations.length) {
    blockingReasons.push(`Se encontraron contraejemplos verificados: ${verifiedRefutations.map(p => p.proofId).join(", ")}.`);
  }

  const allRequiredProven = requiredProofIds.length > 0 &&
    requiredProofIds.every(id => {
      const proof = proofMap.get(id);
      return !!proof && proof.status === "PROVEN" && proof.attested && proof.origin !== "USER_DECLARED";
    });

  const outcome = verifiedRefutations.length
    ? "REJECTED"
    : allRequiredProven
      ? "ACCEPTED"
      : "INCOMPLETE";

  const limits = [
    "ACCEPTED significa que las obligaciones requeridas registradas aquí fueron PROVEN bajo sus alcances y supuestos; no demuestra corrección universal del programa.",
    "La calidad de la especificación, del solver, del compilador, del sistema operativo y del hardware permanece dentro de la base de confianza.",
    ...(input.limits ?? [])
  ];

  return {
    schemaVersion: "nexus.validation/v1",
    runId: input.runId,
    generatedAt,
    artifact: { ...input.artifact },
    outcome,
    requiredProofIds,
    proofs: input.proofs.map(proof => ({ ...proof, trustedAssumptions: [...(proof.trustedAssumptions ?? [])] })),
    missingProofIds,
    untrustedRequiredProofIds,
    blockingReasons,
    trustBase: [...(input.trustBase ?? [])],
    limits,
    summary: outcome === "ACCEPTED"
      ? `Validación aceptada: ${requiredProofIds.length} obligaciones requeridas probadas y atestadas.`
      : outcome === "REJECTED"
        ? "Validación rechazada: existe al menos una refutación verificada."
        : "Validación incompleta: falta evidencia requerida, existe una obligación no resuelta o la evidencia no está atestada."
  };
}
