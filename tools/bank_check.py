#!/usr/bin/env python3
"""Checks bank/questions.json against the Quest rules. Exit 1 on any error.

  python3 tools/bank_check.py            # check everything
  python3 tools/bank_check.py --ids 7/45 9/31   # only these
"""
import json, os, re, sys, unicodedata
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BANK = os.path.join(ROOT, "bank", "questions.json")
FIGWORDS = re.compile(r"\b(figure|diagram|shown|picture|drawing|shaded|grid|graph|chart|map|views?)\b", re.I)
EXAMS = {"olympiad", "edutest", "aas", "icas", "amc", "elms"}

def norm(s):
    s = unicodedata.normalize("NFKC", s or "").lower()
    return re.sub(r"[\s,.;:!?'\"()]+", "", s)

def main(argv):
    only = set(argv[argv.index("--ids") + 1:]) if "--ids" in argv else None
    bank = json.load(open(BANK))
    errors, warns, seen = [], [], {}
    ids = set()
    for q in bank:
        k = q["id"]
        if k in ids: errors.append(f"{k}: id used twice")
        ids.add(k)
        if k != f"{q['chapter']}/{q['idx']}": errors.append(f"{k}: id does not match chapter/idx")
        if q["exam"] not in EXAMS: errors.append(f"{k}: unknown exam '{q['exam']}'")
        if q["status"] not in ("ready", "hidden"): errors.append(f"{k}: status must be ready or hidden")
        for f in ("prompt", "answer", "method", "note"):
            if "$q$" in (q.get(f) or ""): errors.append(f"{k}: '$q$' is not allowed in {f}")
        if q["status"] != "ready" or (only and k not in only): continue
        p = q["prompt"] or ""
        if not p.strip(): errors.append(f"{k}: empty question")
        if re.search(r"\bAnswer:|\bHow:", p): errors.append(f"{k}: the answer is pasted into the question")
        if not (q.get("answer") or "").strip(): errors.append(f"{k}: no answer")
        if q["marked_by"] not in ("app", "parent"): errors.append(f"{k}: marked_by must be app or parent")
        if q["marked_by"] == "app" and not q.get("answer_key"): errors.append(f"{k}: marked by the app but has no answer_key")
        opts = q.get("options") or []
        if opts:
            if len(set(opts)) != len(opts): errors.append(f"{k}: repeated options")
            if q["marked_by"] == "app" and q["answer_key"] not in opts: errors.append(f"{k}: answer_key is not exactly one of the options")
        fig = q.get("figure")
        if fig and not os.path.exists(os.path.join(ROOT, fig)): errors.append(f"{k}: figure file missing: {fig}")
        if not fig and FIGWORDS.search(p): warns.append(f"{k}: mentions a figure/diagram but has none — check it reads clearly without one")
        n = norm(p)
        if n in seen: errors.append(f"{k}: same question as {seen[n]} (hide one of them)")
        seen[n] = k
    for w in warns: print("warning:", w)
    for e in errors: print("ERROR:", e)
    ready = sum(1 for q in bank if q["status"] == "ready")
    print(f"{len(bank)} questions, {ready} ready, {len(errors)} errors, {len(warns)} warnings")
    return 1 if errors else 0

if __name__ == "__main__":
    sys.exit(main(sys.argv))
