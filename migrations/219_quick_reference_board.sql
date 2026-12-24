-- ============================================================================
-- 219 · His board: a quick-reference sheet of what he has been taught (24 Dec). The old "formula board" listed the
-- Olympiad book's techniques for him to tick, and was never used. Pooja wants it to hold the fast calculation tricks,
-- conversion tables and formulas he has been taught, for quick reference. It now fills itself:
--   * conversions and formulas appear once he has met them in the daily warm-up (formula_log), each with its label
--     (strong after 8 of his last 10 right, otherwise still learning). A conversion and its reverse are one fact.
--   * fast tricks are saved by Ananya when she has taught one in his chat, or added by a parent (taught at school or
--     tuition) — in quick_ref.
-- my_board() is the one read for him, a parent and Ananya. Only a parent adds or removes by hand. Safe to re-run.
-- ============================================================================
create table if not exists public.quick_ref (
  id         bigserial primary key,
  student_id uuid not null references auth.users(id) on delete cascade,
  kind       text not null check (kind in ('trick', 'formula', 'conversion')),
  title      text not null,
  how        text not null,
  example    text not null default '',
  source     text not null default 'parent' check (source in ('parent', 'ananya')),
  added_at   timestamptz not null default now(),
  unique (student_id, title)
);
alter table public.quick_ref enable row level security;
drop policy if exists "read own or child" on public.quick_ref;
create policy "read own or child" on public.quick_ref for select to authenticated
  using (student_id = auth.uid() or is_guardian(student_id));

create or replace function public.my_board() returns json
language sql stable security definer set search_path = public as $$
  with who as (select coalesce(viewing_student(), auth.uid()) as v),
  met as (
    select fo.id, fo.topic, fo.name, fo.formula, fo.ord,
           (select count(*) filter (where ok) from (select l.ok from formula_log l where l.student_id = who.v
              and l.formula_id = fo.id order by l.at desc limit 10) z)::int as rgt,
           (select count(*) from (select 1 from formula_log l where l.student_id = who.v
              and l.formula_id = fo.id order by l.at desc limit 10) z)::int as tried
      from formulas fo, who
     where exists (select 1 from formula_log l where l.student_id = who.v and l.formula_id = fo.id)
  ),
  conv as (
    select case when name ~* 'square' then 'Area' when name ~* 'gram|tonne' then 'Mass'
                when name ~* 'litre' then 'Capacity' when name ~* 'metre' then 'Length'
                when name ~* 'hour|minute|second' then 'Time' else 'Other' end as grp,
           case when btrim(split_part(formula, '=', 1)) ~ '^1 ' then formula
                else btrim(split_part(formula, '=', 2)) || ' = ' || btrim(split_part(formula, '=', 1)) end as fact,
           rgt, tried, ord
      from met where topic = 'Conversions'
  ),
  facts as (
    select grp, fact, max(rgt) as rgt, max(tried) as tried, min(ord) as ord from conv group by grp, fact
  )
  select json_build_object(
    'tricks', (select coalesce(json_agg(json_build_object('id', q.id, 'title', q.title, 'how', q.how, 'example', q.example,
                 'source', q.source, 'at', to_char(q.added_at at time zone 'Australia/Melbourne', 'DD Mon')) order by q.added_at), '[]'::json)
                 from quick_ref q, who where q.student_id = who.v and q.kind = 'trick'),
    'conversions', (select coalesce(json_agg(json_build_object('group', grp, 'facts', facts) order by o), '[]'::json) from (
                      select grp, min(ord) as o, json_agg(json_build_object('fact', fact,
                               'label', case when topic_label(rgt, tried) = 'strong' then 'strong' else 'learning' end) order by ord) as facts
                        from facts group by grp) g),
    'formulas', (select coalesce(json_agg(json_build_object('topic', topic, 'name', name, 'formula', formula,
                   'label', case when topic_label(rgt, tried) = 'strong' then 'strong' else 'learning' end) order by ord), '[]'::json)
                   from met where topic <> 'Conversions'),
    'added', (select coalesce(json_agg(json_build_object('id', q.id, 'kind', q.kind, 'title', q.title, 'how', q.how,
                'example', q.example, 'source', q.source) order by q.added_at), '[]'::json)
                from quick_ref q, who where q.student_id = who.v and q.kind <> 'trick'),
    'can_edit', is_parent()
  );
$$;
grant execute on function public.my_board() to authenticated;

-- a parent adds what he was taught at school or tuition
create or replace function public.board_add(p_kind text, p_title text, p_how text, p_example text default '') returns bigint
language plpgsql security definer set search_path = public as $$
declare v uuid := viewing_student(); r bigint;
begin
  if not is_parent() or v is null then raise exception 'only a parent can add to his board' using errcode = '42501'; end if;
  if p_kind not in ('trick', 'formula', 'conversion') then raise exception 'choose a trick, a formula or a conversion' using errcode = '22023'; end if;
  if coalesce(btrim(p_title), '') = '' or coalesce(btrim(p_how), '') = '' then
    raise exception 'give it a name and say how it works' using errcode = '22023'; end if;
  insert into quick_ref (student_id, kind, title, how, example, source)
  values (v, p_kind, left(btrim(p_title), 80), left(btrim(p_how), 300), left(btrim(coalesce(p_example, '')), 200), 'parent')
  on conflict (student_id, title) do update set kind = excluded.kind, how = excluded.how, example = excluded.example
  returning id into r;
  return r;
end $$;
grant execute on function public.board_add(text, text, text, text) to authenticated;

create or replace function public.board_remove(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_parent() then raise exception 'only a parent can remove from his board' using errcode = '42501'; end if;
  delete from quick_ref where id = p_id and student_id = viewing_student();
end $$;
grant execute on function public.board_remove(bigint) to authenticated;
