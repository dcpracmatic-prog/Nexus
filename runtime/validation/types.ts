export type ValidationOutcome = "ACCEPTED" | "REJECTED" | "INCOMPLETE";
export type ProofStatus = "PROVEN" | "REFUTED" | "UNRESOLVED" | "NOT_RUN";
export type ProofKind =
  | "STATIC"
  | "TEST"
  | "EXHAUSTIVE"
  | "SMT"
  | "BOUNDED_MODEL_CHECK"
  | "THEOREM"
  | "DIFFERENTIAL"
  | "REPRODUCIBILITY";
export type EvidenceOrigin = "LOCAL_RUNNER" | "REMOTE_RUNNER" | "CI" | "USER_DECLARED";

export interface ValidationArtifact {
  name: string;
  kind: "code" | "document" | "project" | "binary" | "dataset" | "other";
  sha256: string;
}

export interface ProofEvidence {
  proofId: string;
  /** SHA-256 of the exact artifact version that the proof checked. */
  artifactSha256: string;
  kind: ProofKind;
  status: ProofStatus;
  statement: string;
  scope: string;
  tool: string;
  toolVersion?: string;
  cases?: number;
  durationMs?: number;
  counterexample?: string;
  trustedAssumptions?: string[];
  origin: EvidenceOrigin;
  /** Set only after a trusted server-side verifier has checked the attestation. */
  attested: boolean;
  attestationRef?: string;
}

export interface ValidationInput {
  runId: string;
  artifact: ValidationArtifact;
  requiredProofIds: string[];
  proofs: ProofEvidence[];
  trustBase?: string[];
  limits?: string[];
}

export interface ValidationReport {
  schemaVersion: "nexus.validation/v1";
  runId: string;
  generatedAt: string;
  artifact: ValidationArtifact;
  outcome: ValidationOutcome;
  requiredProofIds: string[];
  proofs: ProofEvidence[];
  missingProofIds: string[];
  untrustedRequiredProofIds: string[];
  blockingReasons: string[];
  trustBase: string[];
  limits: string[];
  summary: string;
}
