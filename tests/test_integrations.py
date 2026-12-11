from __future__ import annotations

import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from integrations.formal.runner import (
    FormalRunnerError,
    execute_request as execute_formal_request,
    parse_obligations,
    validate_request,
)
from integrations.google_q_cvcc.adapter import AdapterError, execute_request


class FormalRunnerContractTests(unittest.TestCase):
    def test_parses_three_valued_solver_output(self) -> None:
        result = parse_obligations(
            "PROBADO      obligations/smt2/a.smt2\n"
            "REFUTADO     obligations/cbmc/b.c\n"
            "NO RESUELTO  obligations/cbmc/c.c (tiempo agotado: 60s)\n"
        )
        self.assertEqual([x["status"] for x in result], ["PROVEN", "REFUTED", "UNRESOLVED"])
        self.assertEqual(result[0]["id"], "a.smt2")

    def test_rejects_unsupported_or_unbounded_requests(self) -> None:
        with self.assertRaises(FormalRunnerError):
            validate_request({"operation": "shell", "command": "whoami"})
        with self.assertRaises(FormalRunnerError):
            validate_request({"operation": "cbmc", "timeout_seconds": 999999})
        with self.assertRaises(FormalRunnerError):
            validate_request({"operation": "z3", "cbmc_only": "../../etc/passwd"})

    def test_valid_request_is_allowlisted(self) -> None:
        self.assertEqual(validate_request({"operation": "z3"}), ("z3", 1800, None))

    def test_fixed_z3_script_is_parsed_as_local_unattested_evidence(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            obligations = root / "obligations"
            obligations.mkdir()
            script = obligations / "run_z3.sh"
            script.write_text(
                "\n".join([
                    "#!/bin/sh",
                    "echo 'PROBADO obligations/smt2/example.smt2'",
                ]) + "\n",
                encoding="utf-8",
            )
            result = execute_formal_request({"operation": "z3"}, formal_home=root)
            self.assertEqual(result["status"], "PROVEN")
            self.assertEqual(result["obligations"][0]["id"], "example.smt2")
            self.assertEqual(result["origin"], "LOCAL_RUNNER")
            self.assertFalse(result["attested"])

    def test_formal_counterexample_is_a_refutation(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            obligations = root / "obligations"
            obligations.mkdir()
            script = obligations / "run_z3.sh"
            script.write_text(
                "\n".join([
                    "#!/bin/sh",
                    "echo 'REFUTADO obligations/smt2/broken.smt2'",
                    "exit 1",
                ]) + "\n",
                encoding="utf-8",
            )
            result = execute_formal_request({"operation": "z3"}, formal_home=root)
            self.assertEqual(result["status"], "REFUTED")
            self.assertFalse(result["attested"])


class GoogleQCVCCAdapterContractTests(unittest.TestCase):
    def test_capabilities_do_not_require_upstream_import(self) -> None:
        result = execute_request({"operation": "capabilities", "payload": {}})
        self.assertEqual(result["protocol"], "nexus.cvcc-adapter/v1")
        self.assertFalse(result["arbitraryCodeExecution"])
        self.assertIn("run_vqcc_chain", result["operations"])

    def test_rejects_arbitrary_operations_and_payload_fields(self) -> None:
        with self.assertRaises(AdapterError):
            execute_request({"operation": "shell", "payload": {"command": "id"}})
        with self.assertRaises(AdapterError):
            execute_request({"operation": "capabilities", "payload": {}, "extra": True})
        with self.assertRaises(AdapterError):
            execute_request({"operation": "capabilities", "payload": {"arbitrary": True}})

    def test_rejects_workspace_escape(self) -> None:
        from pathlib import Path
        import tempfile

        with tempfile.TemporaryDirectory() as td:
            with self.assertRaises(AdapterError):
                execute_request(
                    {"operation": "validate_submission", "payload": {"path": "../outside.zip"}},
                    workspace_root=Path(td),
                )


if __name__ == "__main__":
    unittest.main(verbosity=2)
