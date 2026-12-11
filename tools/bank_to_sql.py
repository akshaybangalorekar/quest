#!/usr/bin/env python3
"""Turns changes in bank/questions.json into one SQL script for Supabase.

  python3 tools/bank_to_sql.py OLD.json NEW.json migrations/NNN_bank_sync.sql

OLD is the bank before the change (e.g. `git show origin/main:bank/questions.json`),
NEW is the edited bank. Only questions that changed are written. The script runs in one
transaction, logs answer changes to content_changes, and is safe to run once.
"""
import json, sys, datetime

def Q(s):
    s = "" if s is None else str(s)
    if "$q$" in s: raise SystemExit("text contains $q$")
    return "$q$" + s + "$q$"

def img(path):
    return f'<img src="{path}" alt="figure for this question" style="max-width:100%;height:auto">'

FIELDS = ("prompt", "options", "status", "answer", "answer_key", "marked_by", "method", "figure")

def main(old_p, new_p, out_p):
    old = {q["id"]: q for q in json.load(open(old_p))}
    new = {q["id"]: q for q in json.load(open(new_p))}
    today = datetime.date.today().isoformat()
    sql = [f"-- {out_p.split('/')[-1]} — generated from bank/questions.json on {today}. Run once.", "begin;"]
    n = 0
    for k in sorted(new, key=lambda x: tuple(map(int, x.split("/")))):
        q = new[k]; o = old.get(k)
        if o and all(o.get(f) == q.get(f) for f in FIELDS): continue
        n += 1
        c, i = q["chapter"], q["idx"]; w = f"chapter = {c} and idx = {i}"
        note = "bank update " + today + (": " + q["note"] if q.get("note") else "")
        status = "'provisional'" if q["status"] == "ready" else "'failed'"
        opts = "null" if not q.get("options") else Q(json.dumps(q["options"], ensure_ascii=False)) + "::jsonb"
        fig = "null" if not q.get("figure") else Q(img(q["figure"]))
        sql.append(f"-- {k}: {'new' if not o else 'changed'}")
        if not o:
            sql.append(f"insert into problems (chapter, idx, prompt, status) values ({c}, {i}, {Q(q['prompt'])}, 'draft') on conflict (chapter, idx) do nothing;")
        sql.append(f"update problems set prompt = {Q(q['prompt'])}, options = {opts}, status = {status}, status_note = {Q(note)}, "
                   f"diagram_svg = {fig}, diagram_box = null, diagram_url = null, check_tries = 0, check_after = null where {w};")
        if q["status"] == "ready":
            manual = q.get("marked_by") == "parent"
            key = "null" if manual else Q(q.get("answer_key"))
            mm = "'manual'" if manual else f"coalesce(nullif((select x.mark_mode from problem_answers x where x.chapter = {c} and x.idx = {i}), 'manual'), 'auto')"
            disp = (q.get("answer") or "") + (" — " + q["method"] if q.get("method") else "")
            if not o or o.get("answer") != q.get("answer") or o.get("answer_key") != q.get("answer_key"):
                sql.append(f"insert into content_changes (chapter, idx, before_answer, after_answer, reason, source, changed_at) "
                           f"select {c}, {i}, a.answer, {Q(disp)}, {Q(q.get('note') or 'bank update')}, 'bank {today}', now() "
                           f"from (select 1) z left join problem_answers a on a.chapter = {c} and a.idx = {i};")
            sql.append(f"insert into problem_answers (chapter, idx, answer, method, answer_key, mark_mode, mark_note, solved_by, verified) "
                       f"values ({c}, {i}, {Q(disp)}, {Q(q.get('method'))}, {key}, {mm}, 'from the GitHub question bank', 'bank', true) "
                       f"on conflict (chapter, idx) do update set answer = excluded.answer, method = excluded.method, answer_key = excluded.answer_key, "
                       f"mark_mode = excluded.mark_mode, mark_note = excluded.mark_note, solved_by = excluded.solved_by, verified = true;")
    sql.append("commit;")
    if n == 0:
        print("no question changed: no SQL file written"); return
    open(out_p, "w").write("\n".join(sql) + "\n")
    print(f"{n} questions written to {out_p}")

if __name__ == "__main__":
    main(*sys.argv[1:4])
