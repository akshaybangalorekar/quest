-- 154: Ananya's notebook — short notes on what works with him, written at the end of each session and read at
-- the start of the next, so her teaching improves from evidence rather than starting fresh every day.

create table if not exists public.coach_notebook (
  id          bigserial primary key,
  student_id  uuid not null,
  kind        text not null default 'works' check (kind in ('works', 'avoid', 'fact')),
  note        text not null check (length(note) between 3 and 300),
  created_at  timestamptz not null default now()
);
create index if not exists coach_notebook_student on public.coach_notebook (student_id, created_at desc);
alter table public.coach_notebook enable row level security;

drop policy if exists coach_notebook_read on public.coach_notebook;
create policy coach_notebook_read on public.coach_notebook for select to authenticated
  using (student_id = public.viewing_student());

-- the newest notes for the child being viewed (the child himself, or a parent's child)
create or replace function public.coach_notebook_recent(p_limit int default 12) returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('kind', kind, 'note', note, 'on', created_at::date) order by created_at desc), '[]'::json)
  from (select * from coach_notebook where student_id = viewing_student()
        order by created_at desc limit least(greatest(p_limit, 1), 30)) n;
$$;
grant execute on function public.coach_notebook_recent(int) to authenticated;

-- written only by the coach's server code (service role); keeps the newest 40 per child
create or replace function public.add_coach_notes(p_student uuid, p_notes jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare n int := 0; x jsonb;
begin
  for x in select * from jsonb_array_elements(coalesce(p_notes, '[]'::jsonb)) limit 3 loop
    if length(trim(coalesce(x->>'note', ''))) between 3 and 300 then
      insert into coach_notebook (student_id, kind, note)
      values (p_student,
              case when x->>'kind' in ('works','avoid','fact') then x->>'kind' else 'works' end,
              trim(x->>'note'));
      n := n + 1;
    end if;
  end loop;
  delete from coach_notebook where student_id = p_student and id not in
    (select id from coach_notebook where student_id = p_student order by created_at desc limit 40);
  return n;
end $$;
revoke execute on function public.add_coach_notes(uuid, jsonb) from public, anon, authenticated;
