"""Allowlisted adapter for dcpracmatic-prog/Google-Q-cvcc.

The adapter is intended to run inside a trusted Local Runner, never as a public
web endpoint. It does not accept shell commands or arbitrary Python snippets.
The AUTO_MVP package remains a separate install and retains its Apache-2.0 license.
"""
from __future__ import annotations

import json
import os
import re
import sys
import uuid
from pathlib import Path
from typing import Any

PROTOCOL = "nexus.cvcc-adapter/v1"
MAX_REQUEST_BYTES = 2 * 1024 * 1024
MAX_OUTPUT_BYTES = 2 * 1024 * 1024
MAX_RUN_ID = 80

OPERATIONS = {
    "evaluate_candidate",
    "apply_morph_tunnel",
    "decode_json_config",
    "check_integrity",
    "promotion_gate",
    "run_orchestrator",
    "run_vqcc_chain",
    "validate_submission",
}


class AdapterError(ValueError):
    pass


def _workspace_root(workspace_root: str | Path | None = None) -> Path:
    raw = workspace_root or os.environ.get("NEXUS_WORKSPACE_ROOT")
    if not raw:
        raise AdapterError("NEXUS_WORKSPACE_ROOT is required in the Local Runner.")
    root = Path(raw).expanduser().resolve()
    if not root.is_dir():
        raise AdapterError("The configured NEXUS_WORKSPACE_ROOT does not exist.")
    return root


def _safe_workspace_path(value: Any, root: Path, field: str) -> str:
    if not isinstance(value, str) or not value.strip():
        raise AdapterError(f"{field} must be a non-empty workspace-relative path.")
    relative = Path(value)
    if relative.is_absolute() or "\\" in value or "\0" in value or any(part in {".", ".."} for part in relative.parts):
        raise AdapterError(f"{field} must be a clean relative path.")
    candidate = (root / relative).resolve()
    try:
        candidate.relative_to(root)
    except ValueError as exc:
        raise AdapterError(f"{field} escapes the NEXUS workspace.") from exc
    if not candidate.exists():
        raise AdapterError(f"{field} does not exist in the NEXUS workspace.")
    return str(candidate)


def _validate_request(request: Any) -> tuple[str, dict[str, Any]]:
    if not isinstance(request, dict):
        raise AdapterError("Request must be a JSON object.")
    if set(request) != {"operation", "payload"}:
        raise AdapterError("Request must contain exactly operation and payload.")
    operation = request.get("operation")
    payload = request.get("payload")
    if not isinstance(operation, str):
        raise AdapterError("operation must be a string.")
    if operation not in OPERATIONS and operation != "capabilities":
        raise AdapterError("Unsupported CVCC operation.")
    if not isinstance(payload, dict):
        raise AdapterError("payload must be a JSON object.")
    allowed_payload_fields = {
        "capabilities": set(),
        "evaluate_candidate": {"candidate", "meta_mvp", "margin", "best_S"},
        "apply_morph_tunnel": {"call_graph", "rules", "method"},
        "decode_json_config": {"config"},
        "check_integrity": {"evidence"},
        "promotion_gate": {"meta_mvp", "S"},
        "run_orchestrator": {"candidates", "config", "best_S", "run_id"},
        "run_vqcc_chain": {"candidates", "config", "best_S", "run_id"},
        "validate_submission": {"path", "task_statuses", "mode", "run_id"},
    }
    unknown_fields = set(payload) - allowed_payload_fields[operation]
    if unknown_fields:
        raise AdapterError("Unsupported payload fields: " + ", ".join(sorted(unknown_fields)))
    try:
        encoded = json.dumps(request, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode("utf-8")
    except (TypeError, ValueError) as exc:
        raise AdapterError("Request must contain JSON-compatible values.") from exc
    if len(encoded) > MAX_REQUEST_BYTES:
        raise AdapterError("Request exceeds the 2 MiB adapter limit.")
    return operation, payload


def _guard_candidate_paths(candidates: list[dict[str, Any]], root: Path) -> list[dict[str, Any]]:
    guarded: list[dict[str, Any]] = []
    path_fields = ("circuit_path", "kmb_path", "kmx_path", "factorization_path")
    for index, candidate in enumerate(candidates):
        if not isinstance(candidate, dict):
            raise AdapterError(f"candidates[{index}] must be an object.")
        item = dict(candidate)
        for field in path_fields:
            if item.get(field) is not None:
                item[field] = _safe_workspace_path(item[field], root, f"candidates[{index}].{field}")
        guarded.append(item)
    return guarded


def execute_request(
    request: Any,
    workspace_root: str | Path | None = None,
) -> dict[str, Any]:
    operation, payload = _validate_request(request)
    if operation == "capabilities":
        return {
            "protocol": PROTOCOL,
            "package": "auto-mvp",
            "packageRequiredSeparately": True,
            "executionContext": "LOCAL_RUNNER_ONLY",
            "operations": sorted(OPERATIONS),
            "arbitraryCodeExecution": False,
            "license": "Apache-2.0 (upstream package)",
        }

    root: Path | None = None
    runs_dir: Path | None = None
    guarded_candidates: list[dict[str, Any]] | None = None
    guarded_submission_path: str | None = None
    if operation in {"run_orchestrator", "run_vqcc_chain", "validate_submission"}:
        root = _workspace_root(workspace_root)
        if operation == "validate_submission":
            guarded_submission_path = _safe_workspace_path(payload.get("path"), root, "path")
        else:
            run_id = str(payload.get("run_id", uuid.uuid4().hex))
            if not re.fullmatch(r"[A-Za-z0-9_-]{1,80}", run_id):
                raise AdapterError("run_id contains unsupported characters.")
            runs_dir = root / ".nexus" / "cvcc-runs" / run_id
            runs_dir.mkdir(parents=True, exist_ok=True)
            candidates = payload.get("candidates", [])
            if not isinstance(candidates, list):
                raise AdapterError("candidates must be a list.")
            if operation == "run_vqcc_chain":
                guarded_candidates = _guard_candidate_paths(candidates, root)
            else:
                if any(not isinstance(candidate, dict) for candidate in candidates):
                    raise AdapterError("Every candidate must be a JSON object.")
                guarded_candidates = candidates

    configured_home = os.environ.get("NEXUS_CVCC_HOME")
    if configured_home:
        cvcc_root = Path(configured_home).expanduser().resolve()
        if not (cvcc_root / "auto_mvp" / "__init__.py").is_file():
            raise AdapterError("NEXUS_CVCC_HOME must point to the Google-Q-cvcc repository root.")
        if str(cvcc_root) not in sys.path:
            sys.path.insert(0, str(cvcc_root))

    try:
        from auto_mvp import operations as cvcc
    except ImportError as exc:
        raise AdapterError(
            "AUTO_MVP is not installed in this Local Runner. Install the Google-Q-cvcc package separately."
        ) from exc

    if operation == "evaluate_candidate":
        if "candidate" not in payload:
            raise AdapterError("candidate is required.")
        result = cvcc.evaluate_candidate(
            payload["candidate"],
            meta_mvp=float(payload.get("meta_mvp", 30.0)),
            margin=float(payload.get("margin", 0.10)),
            best_S=payload.get("best_S"),
        )
    elif operation == "apply_morph_tunnel":
        if "call_graph" not in payload:
            raise AdapterError("call_graph is required.")
        result = cvcc.apply_morph_tunnel(
            payload["call_graph"],
            rules=payload.get("rules"),
            method=str(payload.get("method", "greedy")),
        )
    elif operation == "decode_json_config":
        result = cvcc.decode_json_config(payload.get("config", {}))
    elif operation == "check_integrity":
        result = cvcc.check_integrity(payload.get("evidence", {}))
    elif operation == "promotion_gate":
        result = cvcc.promotion_gate(
            meta_mvp=float(payload.get("meta_mvp", 30.0)),
            S=payload.get("S"),
        )
    elif operation == "run_orchestrator":
        result = cvcc.run_orchestrator(
            candidates=guarded_candidates or [],
            config=payload.get("config"),
            runs_dir=runs_dir,
            best_S=payload.get("best_S"),
        )
    elif operation == "run_vqcc_chain":
        result = cvcc.run_vqcc_chain(
            config=payload.get("config"),
            candidates=guarded_candidates or [],
            runs_dir=runs_dir,
            best_S=payload.get("best_S"),
        )
    elif operation == "validate_submission":
        result = cvcc.validate_submission(
            guarded_submission_path,
            task_statuses=payload.get("task_statuses"),
            mode=str(payload.get("mode", "full")),
        )
    else:
        raise AdapterError("Unsupported CVCC operation.")

    try:
        encoded_result = json.dumps(result, ensure_ascii=False, allow_nan=False).encode("utf-8")
    except (TypeError, ValueError) as exc:
        raise AdapterError("AUTO_MVP returned a value outside the JSON protocol.") from exc
    if len(encoded_result) > MAX_OUTPUT_BYTES:
        raise AdapterError("AUTO_MVP result exceeds the 2 MiB adapter output limit.")
    return {"protocol": PROTOCOL, "operation": operation, "result": result}


def main() -> int:
    raw = sys.stdin.buffer.read(MAX_REQUEST_BYTES + 1)
    if len(raw) > MAX_REQUEST_BYTES:
        response = {"ok": False, "error": "Request exceeds the 2 MiB adapter limit."}
        print(json.dumps(response, ensure_ascii=False))
        return 2
    try:
        request = json.loads(raw.decode("utf-8"))
        result = execute_request(request)
        print(json.dumps({"ok": True, **result}, ensure_ascii=False, allow_nan=False))
        return 0
    except Exception as exc:  # CLI boundary: return structured failure, never success.
        print(json.dumps({"ok": False, "error": f"{type(exc).__name__}: {exc}"}, ensure_ascii=False))
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
