import { DEFAULT_COMPUTE_CAPABILITIES, planReactiveCompute, runReactiveCompute } from "../runtime/compute";

const plan = planReactiveCompute();
if (plan.cpuWorkers.length !== 2 || plan.gpuWorkers.length !== 2) throw new Error("Reactive compute plan must expose CPU and GPU lanes.");
if (DEFAULT_COMPUTE_CAPABILITIES.length !== 3) throw new Error("Expected Qwen, MORPH and HBAG capabilities.");

const denied = await runReactiveCompute({ module: "create", prompt: "test", userApproved: false }, "http://127.0.0.1:65535");
if (denied.allowed) throw new Error("Reactive compute must reject execution without explicit user approval.");

console.log(JSON.stringify({ planParallel: plan.parallel.length, cpuWorkers: plan.cpuWorkers, gpuWorkers: plan.gpuWorkers, approvalGate: !denied.allowed }));
