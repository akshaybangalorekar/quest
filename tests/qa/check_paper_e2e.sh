#!/usr/bin/env bash
# tests/qa/check_paper_e2e.sh — the real check-paper, end to end, against a fake database and a fake AI (no AI calls, no cost)
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
t=$(mktemp -d)
cp "$root/supabase/functions/check-paper/index.ts" "$t/index.ts"
cp -r "$root/supabase/functions/_shared" "$t/_shared"
cp "$root/tests/qa/check_paper_e2e.ts" "$t/test.ts"
cd "$t" && deno run -A test.ts
