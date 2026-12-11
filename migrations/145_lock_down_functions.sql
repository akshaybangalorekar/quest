-- ============================================================================
-- 145_lock_down_functions.sql  (applied live 2026-12-04)
-- Before this, every public function was callable with the page's public key,
-- even signed out: _wipe_questions (raw SQL), wipe_questions, drop_question,
-- print_rows (all answers), drain_token, move_question, claim_questions ...
-- Now:
--   * signed out: only login_email (the sign-in page needs it)
--   * background-only functions: server jobs only, never the browser
--   * drop_question, wipe_questions, wipe_history, print_rows: parent only
-- The drain token was rotated afterwards (it had been readable by anyone).
-- Undo record: table _grants_backup_20261204.
-- ============================================================================

create table if not exists public._grants_backup_20261204 as
select p.oid::regprocedure::text as fn,
       has_function_privilege('anon', p.oid, 'execute') as anon,
       has_function_privilege('authenticated', p.oid, 'execute') as authed
from pg_proc p
where p.pronamespace = 'public'::regnamespace and p.prokind in ('f','p');
alter table public._grants_backup_20261204 enable row level security;

do $$
declare r record; ro text;
begin
  for r in select p.oid, p.oid::regprocedure as f from pg_proc p
           where p.pronamespace = 'public'::regnamespace and p.prokind in ('f','p')
             and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  loop
    foreach ro in array array['authenticated','service_role','supabase_auth_admin','supabase_storage_admin','authenticator'] loop
      if exists (select 1 from pg_roles where rolname = ro) and has_function_privilege(ro, r.oid, 'execute') then
        execute format('grant execute on routine %s to %I', r.f, ro);
      end if;
    end loop;
  end loop;
end $$;

do $$
declare r record;
begin
  for r in select p.oid::regprocedure as f from pg_proc p
           where p.pronamespace = 'public'::regnamespace and p.prokind in ('f','p')
             and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  loop
    execute format('revoke execute on routine %s from public, anon', r.f);
  end loop;
end $$;
grant execute on function public.login_email(text) to anon;
alter default privileges in schema public revoke execute on routines from public;
alter default privileges in schema public revoke execute on routines from anon;

do $$
declare r record;
begin
  for r in select p.oid::regprocedure as f from pg_proc p
           where p.pronamespace = 'public'::regnamespace
             and p.proname in ('_wipe_questions','claim_questions','release_claims','move_question','drain_token',
               'record_usage','may_call_model','fold_upload_strands','next_question_idx','add_questions_trusted',
               'reap_stuck_jobs','prune_jobs','claim_job','finish_job','start_job','regate_exam',
               'provisional_to_check','username_email','students_with_queued','store_doc','store_doc_sections')
  loop
    execute format('revoke execute on routine %s from authenticated', r.f);
  end loop;
end $$;

do $$
declare r record; def text;
begin
  for r in select p.oid from pg_proc p
           where p.pronamespace = 'public'::regnamespace
             and p.proname in ('drop_question','wipe_questions','wipe_history')
  loop
    def := pg_get_functiondef(r.oid);
    if def !~* 'is_parent\(\)' then
      def := regexp_replace(def, '\mbegin\M',
        'begin if not public.is_parent() then raise exception ''only a parent can do this'' using errcode = ''42501''; end if;', 'i');
      execute def;
    end if;
  end loop;

  select pg_get_functiondef(p.oid) into def from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.proname = 'print_rows';
  if def !~* 'is_parent\(\)' then
    def := replace(def, 'where e.key = p_exam', 'where public.is_parent() and e.key = p_exam');
    execute def;
  end if;
end $$;
