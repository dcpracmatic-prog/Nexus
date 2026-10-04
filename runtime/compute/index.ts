import { evaluateActionGate, type ActionGateDecision } from "../actionGate";
import type { ExternalCapability } from "../capabilities";

export interface ComputeGraph { vertices: number; edges: Array<[number, number]>; }
export interface ComputeCSR { indptr: number[]; indices: number[]; values: number[]; rows: number; cols: number; features: number[][]; }
export interface ReactiveComputeRequest { module: string; prompt: string; graph?: ComputeGraph; csr?: ComputeCSR; userApproved: boolean; }
export interface ReactiveComputePlan { parallel: string[]; sequence: string[]; cpuWorkers: string[]; gpuWorkers: string[]; evidence: string[]; }
export interface ReactiveComputeResult { allowed: boolean; gate: ActionGateDecision; plan: ReactiveComputePlan; workerResponse?: unknown; }

const WORKER_URL = process.env.NEXUS_COMPUTE_URL || "http://127.0.0.1:8001";
export const DEFAULT_COMPUTE_CAPABILITIES: ExternalCapability[] = [
  { id: "cap-qwen-7b-4bit", name: "Qwen 7B 4-bit inference", type: "model", provider: "Transformers/bitsandbytes or vLLM", endpoint: WORKER_URL, enabled: true, operations: ["PROCESS", "DERIVE"], allowedModules: ["create", "analyze", "experiment"], persistentCredential: false, createdAt: new Date(0).toISOString(), notes: "GPU inference worker. Model never receives NEXUS authority." },
  { id: "cap-morph-cpu", name: "MORPH CPU graph heuristic", type: "compute", provider: "dcpracmatic-prog/MORPH", endpoint: WORKER_URL, enabled: true, operations: ["PROCESS"], allowedModules: ["create", "analyze", "experiment"], persistentCredential: false, createdAt: new Date(0).toISOString(), notes: "External GPL worker; not vendored into NEXUS." },
  { id: "cap-hbag-cpu", name: "HBAG CSR SpMM", type: "compute", provider: "dcpracmatic-prog/hbag-spmm-benchmark", endpoint: WORKER_URL, enabled: true, operations: ["PROCESS"], allowedModules: ["create", "analyze", "experiment"], persistentCredential: false, createdAt: new Date(0).toISOString(), notes: "External Apache-2.0 worker; not vendored into NEXUS." }
];

export function planReactiveCompute(): ReactiveComputePlan {
  return {
    parallel: ["GPU0: Qwen-7B 4-bit candidate generation.", "CPU: MORPH graph analysis.", "CPU: HBAG CSR feature propagation when CSR is present."],
    sequence: ["Join candidate and sparse evidence.", "Optional GPU1 reranker/critic.", "Return evidence to NEXUS for verification and promotion decisions."],
    cpuWorkers: ["MORPH", "HBAG"],
    gpuWorkers: ["Qwen-7B 4-bit", "optional reranker/critic"],
    evidence: ["worker status", "latency", "model identifier", "graph objective", "CSR dimensions", "errors"]
  };
}

export async function runReactiveCompute(request: ReactiveComputeRequest, workerUrl = WORKER_URL): Promise<ReactiveComputeResult> {
  const plan = planReactiveCompute();
  const gates = [
    evaluateActionGate({ capability: DEFAULT_COMPUTE_CAPABILITIES[0], module: request.module, operation: "PROCESS", destination: workerUrl, userApproved: request.userApproved }),
    ...(request.graph ? [evaluateActionGate({ capability: DEFAULT_COMPUTE_CAPABILITIES[1], module: request.module, operation: "PROCESS", destination: workerUrl, userApproved: request.userApproved })] : []),
    ...(request.csr ? [evaluateActionGate({ capability: DEFAULT_COMPUTE_CAPABILITIES[2], module: request.module, operation: "PROCESS", destination: workerUrl, userApproved: request.userApproved })] : [])
  ];
  const gate = gates[0];
  const gateReasons = gates.flatMap(item => item.reasons);
  if (gates.some(item => !item.allowed)) {
    return { allowed: false, gate: { ...gate, allowed: false, reasons: gateReasons }, plan };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 120000);
  try {
    const response = await fetch(workerUrl.replace(/\/$/, "") + "/run", {
      method: "POST", headers: { "Content-Type": "application/json" }, signal: controller.signal,
      body: JSON.stringify({ prompt: request.prompt, graph: request.graph ?? null, csr: request.csr ?? null, options: { module: request.module } })
    });
    if (!response.ok) return { allowed: false, gate: { ...gate, allowed: false, reasons: [...gate.reasons, "Compute worker HTTP " + response.status] }, plan };
    return { allowed: true, gate, plan, workerResponse: await response.json() };
  } catch (error) {
    return { allowed: false, gate: { ...gate, allowed: false, reasons: [...gate.reasons, error instanceof Error ? error.message : "Compute worker unavailable"] }, plan };
  } finally { clearTimeout(timer); }
}
