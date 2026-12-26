"""Unit tests for framework tools (stdlib only, no Blender or network required)."""
from __future__ import annotations

import hashlib
import json
import struct
import subprocess
import sys
import tempfile
import unittest
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools"))

import budget  # noqa: E402
import check  # noqa: E402
import collab  # noqa: E402


def _make_glb(doc: dict, bin_chunk: bytes = b"") -> bytes:
    raw = json.dumps(doc).encode("utf-8")
    pad = (4 - len(raw) % 4) % 4
    raw += b" " * pad
    chunks = struct.pack("<II", len(raw), 0x4E4F534A) + raw
    if bin_chunk:
        bpad = (4 - len(bin_chunk) % 4) % 4
        bdata = bin_chunk + b"\x00" * bpad
        chunks += struct.pack("<II", len(bdata), 0x004E4942) + bdata
    total = 12 + len(chunks)
    return struct.pack("<4sII", b"glTF", 2, total) + chunks


def _png_chunk(ctype: bytes, data: bytes) -> bytes:
    crc = zlib.crc32(ctype + data) & 0xFFFFFFFF
    return struct.pack(">I4s", len(data), ctype) + data + struct.pack(">I", crc)


def _make_png(width: int = 2, height: int = 2) -> bytes:
    ihdr = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    raw = b"".join(b"\x00" + b"\x80\x80\x80" * width for _ in range(height))
    return b"\x89PNG\r\n\x1a\n" + _png_chunk(b"IHDR", ihdr) + _png_chunk(b"IDAT", zlib.compress(raw)) + _png_chunk(b"IEND", b"")


class BudgetTests(unittest.TestCase):
    def test_risk_healthy(self):
        info = {"free": 40 * budget.GIB, "available": 8 * budget.GIB, "pressure": 1, "ram": 16 * budget.GIB, "gpu_in_use": 1 * budget.GIB}
        probs, heads = budget.risk(info, 1500, 500, 500)
        self.assertEqual(probs, [])
        self.assertEqual(heads, [])

    def test_risk_blocks_low_disk_and_pressure(self):
        info = {"free": 4 * budget.GIB, "available": 1000 * budget.MIB, "pressure": 4, "ram": 16 * budget.GIB, "gpu_in_use": 0}
        probs, _ = budget.risk(info, 500, 600, 100)
        self.assertGreaterEqual(len(probs), 4)

    def test_risk_warns_pressure_level_2(self):
        info = {"free": 30 * budget.GIB, "available": 6 * budget.GIB, "pressure": 2, "ram": 16 * budget.GIB, "gpu_in_use": 2 * budget.GIB}
        probs, heads = budget.risk(info, 1000, 500, 200)
        self.assertEqual(probs, [])
        self.assertEqual(len(heads), 1)


class SlotTests(unittest.TestCase):
    def test_slot_runs_and_enforces_budget(self):
        slot = ROOT / "tools" / "slot"
        # Windows cannot execute shebang-only scripts directly (WinError 193).
        cmd = [sys.executable, str(slot)] if sys.platform == "win32" else [str(slot)]
        ok = subprocess.run(cmd + ["--budget", "64,0,8", sys.executable, "-c", "print('ok')"], capture_output=True, text=True)
        self.assertEqual(ok.returncode, 0, ok.stderr)
        self.assertIn("ok", ok.stdout)

        bad = subprocess.run(cmd + ["--budget", "9999999,0,8", sys.executable, "-c", "print('no')"], capture_output=True, text=True)
        self.assertNotEqual(bad.returncode, 0)


class CheckTests(unittest.TestCase):
    def test_glb_valid_and_nan_detection(self):
        with tempfile.TemporaryDirectory() as td:
            good = Path(td) / "good.glb"
            doc = {
                "asset": {"version": "2.0"},
                "buffers": [{"byteLength": 36}],
                "accessors": [{"count": 3, "min": [0.0, 0.0, 0.0], "max": [1.0, 1.0, 1.0]}],
                "meshes": [{"primitives": [{"attributes": {"POSITION": 0}, "mode": 4}]}],
                "nodes": [{"mesh": 0, "translation": [0, 0, 0]}],
            }
            good.write_bytes(_make_glb(doc))
            rep = check.inspect_glb(good)
            self.assertEqual(rep["errors"], [])
            self.assertEqual(rep["triangles"], 1)

            bad = Path(td) / "bad.glb"
            bad_doc = json.loads(json.dumps(doc))
            bad_doc["nodes"][0]["translation"] = [0, 1e999, 0]
            # Write raw JSON token NaN by patching string
            raw = json.dumps(bad_doc).replace("Infinity", "NaN").encode("utf-8")
            pad = (4 - len(raw) % 4) % 4
            raw += b" " * pad
            chunk = struct.pack("<II", len(raw), 0x4E4F534A) + raw
            bad.write_bytes(struct.pack("<4sII", b"glTF", 2, 12 + len(chunk)) + chunk)
            rep_bad = check.inspect_glb(bad)
            self.assertTrue(rep_bad["errors"])

    def test_forbidden_paths_and_privacy_scan(self):
        self.assertTrue(check.is_forbidden_path("art/NaiLong.blend"))
        self.assertTrue(check.is_forbidden_path("public/Jingxian.glb"))
        self.assertTrue(check.is_forbidden_path("tests/transport/.cache/deps/three.js"))
        self.assertTrue(check.is_forbidden_path("refs/front.png"))
        self.assertTrue(check.is_forbidden_path("refs/cast/mpfb.zip"))
        self.assertFalse(check.is_forbidden_path("refs/cast/LICENSE.ASSETS.md"))
        self.assertFalse(check.is_forbidden_path("refs/来源.md"))
        self.assertFalse(check.is_forbidden_path("public/Gate.glb"))

        sample_home = "/" + "Users" + "/alice/project/foo.py"
        sample_tok = "ghp_" + "A" * 24
        issues = check.scan_text_for_leaks(f'p = "{sample_home}"\nt = "{sample_tok}"\n', "sample.py")
        self.assertEqual(len(issues), 2)

    def test_compare_metric_warns_above_ratio(self):
        warns = []
        check.compare_metric("gate", 125, 100, 0.2, warns)
        self.assertEqual(len(warns), 1)
        check.compare_metric("gate", 115, 100, 0.2, warns)
        self.assertEqual(len(warns), 1)


class CollabTests(unittest.TestCase):
    def test_frame_checker_valid_corrupt_and_stale(self):
        with tempfile.TemporaryDirectory() as td:
            d = Path(td)
            (d / "001.png").write_bytes(_make_png())
            (d / "002.png").write_bytes(_make_png())
            res = collab.check_frames(d, expected_count=2)
            self.assertTrue(res["ok"])
            self.assertEqual(res["valid"], 2)

            state = d / "state.json"
            state.write_text(json.dumps({"001.png": "h1", "002.png": "old"}), encoding="utf-8")
            stale = collab.check_frames(d, expected_count=2, dep_hash="h1", state_path=state)
            self.assertFalse(stale["ok"])
            self.assertEqual(stale["stale"], ["002.png"])

            (d / "003.png").write_bytes(_make_png()[:-10])
            corrupt = collab.check_frames(d, expected_count=4)
            self.assertFalse(corrupt["ok"])
            self.assertIn("003.png", corrupt["corrupt"])
            self.assertTrue(any("missing frames" in e for e in corrupt["errors"]))

    def test_verify_submission_accepts_clean_and_rejects_bad(self):
        with tempfile.TemporaryDirectory() as td:
            sub = Path(td) / "glb-check" / "linux-node22"
            sub.mkdir(parents=True)
            out_file = sub / "check.json"
            out_file.write_text(json.dumps({"ok": True}), encoding="utf-8")
            digest = hashlib.sha256(out_file.read_bytes()).hexdigest()
            result = {
                "schemaVersion": 1,
                "taskId": "glb-check",
                "toolVersions": {"node": "22", "python": "3.12"},
                "platform": "linux-x86_64",
                "outputs": [{"path": "check.json", "sha256": digest}],
                "notes": "clean run",
            }
            (sub / "result.json").write_text(json.dumps(result), encoding="utf-8")
            ok = collab.verify_submission(sub)
            self.assertTrue(ok["ok"], ok["errors"])

            # Inject disallowed script and identity field
            (sub / "extra.sh").write_text("echo hi\n", encoding="utf-8")
            result["email"] = "nope@example.com"
            (sub / "result.json").write_text(json.dumps(result), encoding="utf-8")
            bad = collab.verify_submission(sub)
            self.assertFalse(bad["ok"])
            self.assertTrue(any("identity field" in e for e in bad["errors"]))
            self.assertTrue(any("disallowed file type" in e for e in bad["errors"]))


if __name__ == "__main__":
    unittest.main()
