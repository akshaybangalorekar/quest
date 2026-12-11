"""Fails if a supabase-js query (sb.rpc / sb.from) is followed by .catch() without Promise.resolve around it.
supabase-js builders are thenables with no .catch, so `sb.rpc(...).catch(...)` throws a TypeError at runtime —
this broke start-up and every practice question in Dec 2026."""
import re, sys
bad = []
for f in ["assets/app.js", "assets/data.js"]:
    s = open(f).read()
    for m in re.finditer(r"sb\.(rpc|from)\(", s):
        seg = s[m.start():m.start() + 800].split(";")[0]
        if ".catch(" in seg and "Promise.resolve(" not in s[max(0, m.start() - 20):m.start()]:
            bad.append(f"{f}:{s.count(chr(10), 0, m.start()) + 1}")
if bad:
    print("FAILURES:\n  - .catch on a supabase builder (wrap in Promise.resolve): " + ", ".join(bad)); sys.exit(1)
print("ALL CHECKS PASS")
