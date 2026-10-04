# NEXUS — Reactive Compute Pipeline V1

NEXUS is the control plane; the worker is an execution plane.

~~~text
USER
  ↓
NEXUS INTENT / ACTION GATE
  ↓ explicit approval
REACTIVE WORKER
  ├── GPU 0: Qwen-7B 4-bit
  ├── CPU: MORPH graph heuristic
  └── CPU: HBAG CSR SpMM
          ↓
     optional GPU 1 critic/reranker
          ↓
NEXUS evidence → VERIFY / CONSTITUTION / PROMOTION
~~~

MORPH and HBAG remain external. MORPH is GPL-3.0, HBAG is Apache-2.0, while NEXUS is AGPL-3.0. V1 therefore uses process/API boundaries instead of vendoring their source.

The first stage is asynchronous and parallel: Qwen generation, MORPH graph analysis, and HBAG CSR processing start independently when their inputs are available. Their outputs are joined only after the three tasks finish.

Qwen defaults to Qwen/Qwen2.5-7B-Instruct with NF4 4-bit bitsandbytes on GPU 0. vLLM is intentionally not assumed: it can replace the adapter only after the selected model and quantization path are validated in the target environment.

For Kaggle/Linux, install the external components separately:

~~~bash
git clone https://github.com/dcpracmatic-prog/MORPH.git
make -C MORPH
export MORPH_BIN=$PWD/MORPH/morph_v15

git clone https://github.com/dcpracmatic-prog/hbag-spmm-benchmark.git
make -C hbag-spmm-benchmark hbag/libhbag.so
export HBAG_PYTHONPATH=$PWD/hbag-spmm-benchmark

pip install -r Nexus/workers/requirements.txt
uvicorn Nexus.workers.nexus_compute:app --host 0.0.0.0 --port 8001
~~~

On a two-GPU host, Qwen is pinned to GPU 0. GPU 1 is only reported as a reserved reranker/critic until a real model is configured and benchmarked.

Evidence must include model identifier, device, quantization, latency, MORPH objective/raw output, HBAG dimensions/schedule state, total latency and skipped/error states.

Worker output is candidate/evidence data. It never becomes VERIFIED, PROMOTABLE or READY by itself.

The measurable hypothesis is CPU/GPU overlap: if graph and CSR inputs are available independently of generation, sparse CPU work can overlap with GPU inference and reduce end-to-end critical-path latency.
