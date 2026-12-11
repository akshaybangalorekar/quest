# Quest — notes for Claude

- Questions live in `bank/questions.json`; figures in `bank/figures/`. Follow `bank/CHECKING.md` for any question work.
- Supabase holds sign-in, progress and a copy of the questions. Changes to questions reach Supabase only through a SQL file made by `tools/bank_to_sql.py`, which the parent runs once.
- Never invent a figure; cut it from the source page. Never put an answer inside a question.
- The child is 11. Keep wording short and exact.
