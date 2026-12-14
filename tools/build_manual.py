#!/usr/bin/env python3
"""tools/build_manual.py — Ananya's manual has ONE source: docs/coach-manual.md.

    python3 tools/build_manual.py          write supabase/functions/_shared/ananya.ts from the manual
    python3 tools/build_manual.py --check  fail if ananya.ts is not exactly what the manual says (used by the checks)

The manual is plain Markdown a parent can read and edit. Each part that Ananya is given starts with a marker line:

    <!-- section: PERSONA_CHILD -->      who she is with Atharv
    <!-- section: PERSONA_PARENT -->     who she is with his parents
    <!-- section: RULES -->              the numbered rules (her flight rules)
    <!-- section: GUARDRAILS -->         safety, honesty, privacy — these win over everything
    <!-- section: CHECKLIST -->          go / no-go before every reply
    <!-- section: SHAPE -->              how to write for an eleven-year-old
    <!-- section: none -->               for people only (lessons learnt) — never sent to the model

The heading line straight after a marker is for people and is not sent. {{COACH}} is her name.
Every reply she writes — to him and to his parents — is built with PERSONA + MANUAL (= RULES + GUARDRAILS +
CHECKLIST), so the whole manual is in front of her on every turn; coach-work, doubt and make-questions get the
GUARDRAILS too. "Finish the move" runs this before deploying, so an edit to the manual is what goes live.
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MD = ROOT / "docs" / "coach-manual.md"
TS = ROOT / "supabase" / "functions" / "_shared" / "ananya.ts"
NEEDED = ["PERSONA_CHILD", "PERSONA_PARENT", "RULES", "GUARDRAILS", "CHECKLIST", "SHAPE"]


def sections(md: str) -> dict:
    out, name, buf = {}, None, []
    for line in md.splitlines():
        m = re.match(r"\s*<!--\s*section:\s*([A-Za-z_]+)\s*-->\s*$", line)
        if m:
            if name and name != "none": out[name] = buf
            name, buf = m.group(1), []
            continue
        if name is not None: buf.append(line)
    if name and name != "none": out[name] = buf
    clean = {}
    for k, lines in out.items():
        while lines and not lines[0].strip(): lines = lines[1:]
        if lines and lines[0].startswith("#"): lines = lines[1:]          # the heading is for people
        clean[k] = "\n".join(lines).strip()
    return clean


def ts_literal(text: str) -> str:
    text = text.replace("\\", "\\\\").replace("`", "\\`").replace("${", "\\${")
    return "`" + text.replace("{{COACH}}", "${COACH_NAME}") + "`"


def build() -> str:
    sec = sections(MD.read_text(encoding="utf-8"))
    missing = [k for k in NEEDED if not sec.get(k)]
    if missing: raise SystemExit(f"docs/coach-manual.md is missing: {', '.join(missing)}")
    parts = ["// GENERATED from docs/coach-manual.md by tools/build_manual.py — edit the manual, not this file.",
             "// The whole manual is sent with every reply she writes, so she cannot drift from it.", "",
             'export const COACH_NAME = "Ananya";', ""]
    for k in NEEDED: parts.append(f"export const {k} = {ts_literal(sec[k])};\n")
    parts.append("// what every reply is built with: the rules, the guard rails, and the go / no-go check")
    parts.append("export const MANUAL = [RULES, GUARDRAILS, CHECKLIST].join(\"\\n\\n\");\n")
    return "\n".join(parts)


def main() -> int:
    out = build()
    if "--check" in sys.argv:
        if not TS.exists() or TS.read_text(encoding="utf-8") != out:
            print("ananya.ts is not what docs/coach-manual.md says — run: python3 tools/build_manual.py")
            return 1
        print("the coach's manual and ananya.ts match")
        return 0
    TS.write_text(out, encoding="utf-8")
    print(f"wrote {TS.relative_to(ROOT)} from {MD.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
