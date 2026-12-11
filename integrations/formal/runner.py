"""Fail-closed adapter for formal obligations from verificacion_formal.

This runs only in the trusted Local Runner. It invokes fixed upstream scripts;
request data never becomes a shell command or executable source. Results are
LOCAL_RUNNER observations and are deliberately never marked attested.
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import time
from pathlib import Path
from typing import Any

PROTOCOL = "nexus.formal-runner/v1"
MAX_TIMEOUT_SECONDS = 1800
MAX_OUTPUT_CHARS = 500_000
OBLIGATION_LINE = re.compile(r"^(PROBADO|REFUTADO|NO RESUELTO)\s+([^\s]+)(?:\s+\((.*)\))?$")
ALLOWED_OPERATIONS = {"z3", "cbmc"}


class FormalRunnerError(ValueError):
    pass


def validate_request(request: Any) -> tuple[str, int, str | None]:
    if not isinstance(request, dict):
        raise FormalRunnerError("Request must be a JSON object.")
    if set(request) - {"operation", "timeout_seconds", "cbmc_only"}:
        raise FormalRunnerError("Request contains unsupported fields.")
    operation = request.get("operation")
    if not isinstance(operation, str):
        raise FormalRunnerError("operation must be a string.")
    if operation not in ALLOWED_OPERATIONS:
        raise FormalRunnerError("operation must be z3 or cbmc.")
    timeout = request.get("timeout_seconds", 1800)
    if isinstance(timeout, bool) or not isinstance(timeout, int) or not 1 <= timeout <= MAX_TIMEOUT_SECONDS:
        raise FormalRunnerError(f"timeout_seconds must be an integer between 1 and {MAX_TIMEOUT_SECONDS}.")
    cbmc_only = request.get("cbmc_only")
    if cbmc_only is not None:
        if operation != "cbmc" or not isinstance(cbmc_only, str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,100}", cbmc_only):
            raise FormalRunnerError("cbmc_only is accepted only for CBMC and must be a simple identifier.")
    return operation, timeout, cbmc_only


def parse_obligations(output: str) -> list[dict[str, str]]:
    obligations: list[dict[str, str]] = []
    for line in output.splitlines():
        match = OBLIGATION_LINE.match(line.strip())
        if not match:
            continue
        label, name, detail = match.groups()
        status = {"PROBADO": "PROVEN", "REFUTADO": "REFUTED", "NO RESUELTO": "UNRESOLVED"}[label]
        obligations.append({
            "id": Path(name).name,
            "status": status,
            "detail": detail or "",
        })
    return obligations


def _formal_root(formal_home: str | Path | None = None) -> Path:
    raw = formal_home or os.environ.get("NEXUS_FORMAL_HOME")
    if not raw:
        raise FormalRunnerError("NEXUS_FORMAL_HOME is required in the Local Runner.")
    root = Path(raw).expanduser().resolve()
    if not root.is_dir():
        raise FormalRunnerError("The configured NEXUS_FORMAL_HOME does not exist.")
    return root


def execute_request(
    request: Any,
    formal_home: str | Path | None = None,
) -> dict[str, Any]:
    operation, timeout, cbmc_only = validate_request(request)
    root = _formal_root(formal_home)
    script = root / "obligations" / ("run_z3.sh" if operation == "z3" else "run_cbmc.sh")
    if not script.is_file() or not script.resolve().is_relative_to(root):
        raise FormalRunnerError(f"Required fixed runner script is missing: {script.name}")

    env = os.environ.copy()
    if operation == "cbmc":
        env["CBMC_TIMEOUT"] = str(max(1, min(600, timeout // 8)))
        if cbmc_only:
            env["CBMC_ONLY"] = cbmc_only
        else:
            env.pop("CBMC_ONLY", None)

    started = time.monotonic()
    try:
        completed = subprocess.run(
            ["sh", str(script)],
            cwd=str(root),
            env=env,
            capture_output=True,
            text=True,
            timeout=timeout,
            check=False,
        )
        stdout = completed.stdout[-MAX_OUTPUT_CHARS:]
        stderr = completed.stderr[-MAX_OUTPUT_CHARS:]
        obligations = parse_obligations(stdout)
        if any(item["status"] == "REFUTED" for item in obligations):
            status = "REFUTED"
        elif completed.returncode == 0 and obligations and all(item["status"] == "PROVEN" for item in obligations):
            status = "PROVEN"
        elif obligations or completed.returncode != 0:
            status = "UNRESOLVED"
        else:
            status = "NOT_RUN"
        exit_code: int | None = completed.returncode
    except subprocess.TimeoutExpired as exc:
        stdout = (exc.stdout or "")
        stderr = (exc.stderr or "")
        if isinstance(stdout, bytes):
            stdout = stdout.decode("utf-8", errors="replace")
        if isinstance(stderr, bytes):
            stderr = stderr.decode("utf-8", errors="replace")
        stdout = stdout[-MAX_OUTPUT_CHARS:]
        stderr = stderr[-MAX_OUTPUT_CHARS:]
        obligations = parse_obligations(stdout)
        status = "UNRESOLVED"
        exit_code = None

    return {
        "protocol": PROTOCOL,
        "operation": operation,
        "tool": "z3" if operation == "z3" else "cbmc",
        "status": status,
        "obligations": obligations,
        "exitCode": exit_code,
        "durationMs": round((time.monotonic() - started) * 1000, 3),
        "stdout": stdout,
        "stderr": stderr,
        "scope": "The obligations and source tree inside the configured verificacion_formal checkout; not automatically bound to a NEXUS workspace artifact.",
        "origin": "LOCAL_RUNNER",
        "attested": False,
        "limitations": [
            "A local solver result is not a CSG attestation.",
            "The result is not eligible for Validation Core ACCEPTED until the exact artifact SHA-256 and obligation manifest are bound and verified server-side.",
            "PROVEN applies only to the declared obligations and scope; it is not a universal correctness claim."
        ]
    }


def main() -> int:
    raw = __import__("sys").stdin.buffer.read(16_384)
    try:
        request = json.loads(raw.decode("utf-8"))
        result = execute_request(request)
        print(json.dumps({"ok": True, **result}, ensure_ascii=False))
        return 0 if result["status"] == "PROVEN" else 1
    except Exception as exc:
        print(json.dumps({"ok": False, "error": f"{type(exc).__name__}: {exc}"}, ensure_ascii=False))
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
