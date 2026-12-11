#!/usr/bin/env bash
# Moves the Quest database (tables, functions, sign-ins, progress) from the old Supabase
# project to the new one. Run it on your Mac, from the quest folder:
#     bash tools/move_project.sh
# It asks for the two database connection strings; nothing is saved or printed.
set -euo pipefail

for t in supabase psql; do
  if ! command -v $t >/dev/null; then
    echo "Missing '$t'. Install with:  brew install supabase/tap/supabase libpq && brew link --force libpq"; exit 1
  fi
done

echo "Old project (qjynqcbhyctisptciblp): Dashboard → Connect → Session pooler → copy the URI, put the database password in it."
read -r -s -p "Old connection string: " OLD; echo
echo "New project (xvfiakmsspnkxhsvctbm): same place, same steps."
read -r -s -p "New connection string: " NEW; echo

dir="$HOME/quest-move-$(date +%Y%m%d-%H%M)"; mkdir -p "$dir"; cd "$dir"
echo "1/4 copying roles";   supabase db dump --db-url "$OLD" -f roles.sql --role-only
echo "2/4 copying tables and functions"; supabase db dump --db-url "$OLD" -f schema.sql
echo "3/4 copying data (questions, sign-ins, progress)"
supabase db dump --db-url "$OLD" -f data.sql --use-copy --data-only -x "storage.buckets_vectors" -x "storage.vector_indexes"
echo "4/4 loading into the new project"
psql --single-transaction --variable ON_ERROR_STOP=1 \
  --file roles.sql --file schema.sql \
  --command 'SET session_replication_role = replica' \
  --file data.sql --dbname "$NEW"
echo
echo "Done. The copy is in $dir (keep it as a backup)."
echo "Next: run migrations 149, 150, 151 and 152 in the NEW project's SQL Editor, in that order."
