-- 161: file storage rules in the new project.
-- The move copied tables and functions but not the storage rules, so every page picture an upload
-- tried to store was refused ("new row violates row-level security policy").
-- This puts back the two folders (buckets) and who may use them, as they were in the old project:
--   papers  : page pictures. A person may use their own folder; a parent may use their child's folder.
--             Readable by link, so the cut-out figures can show on screen.
--   working : photos of his rough work. His own folder; a parent may look at their child's.
-- Safe to re-run.

insert into storage.buckets (id, name, public) values ('papers', 'papers', true)
on conflict (id) do update set public = true;
insert into storage.buckets (id, name, public) values ('working', 'working', false)
on conflict (id) do nothing;

drop policy if exists "papers guardian read"   on storage.objects;
drop policy if exists "papers guardian write"  on storage.objects;
drop policy if exists "papers guardian update" on storage.objects;
drop policy if exists "papers guardian delete" on storage.objects;
drop policy if exists "own working uploads"    on storage.objects;
drop policy if exists "own working reads"      on storage.objects;
drop policy if exists "guardian working reads" on storage.objects;

create policy "papers guardian read" on storage.objects for select to authenticated
  using (bucket_id = 'papers' and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or exists (select 1 from public.guardians g
                where g.parent_id = (select auth.uid()) and g.student_id::text = (storage.foldername(name))[1])));

create policy "papers guardian write" on storage.objects for insert to authenticated
  with check (bucket_id = 'papers' and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or exists (select 1 from public.guardians g
                where g.parent_id = (select auth.uid()) and g.student_id::text = (storage.foldername(name))[1])));

create policy "papers guardian update" on storage.objects for update to authenticated
  using (bucket_id = 'papers' and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or exists (select 1 from public.guardians g
                where g.parent_id = (select auth.uid()) and g.student_id::text = (storage.foldername(name))[1])));

create policy "papers guardian delete" on storage.objects for delete to authenticated
  using (bucket_id = 'papers' and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or exists (select 1 from public.guardians g
                where g.parent_id = (select auth.uid()) and g.student_id::text = (storage.foldername(name))[1])));

create policy "own working uploads" on storage.objects for insert to authenticated
  with check (bucket_id = 'working' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "own working reads" on storage.objects for select to authenticated
  using (bucket_id = 'working' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "guardian working reads" on storage.objects for select to authenticated
  using (bucket_id = 'working' and exists (select 1 from public.guardians g
                where g.parent_id = (select auth.uid()) and g.student_id::text = (storage.foldername(name))[1]));

-- what is in storage now (shows in the workflow log)
select b.id as bucket, b.public, count(o.id) as files
from storage.buckets b left join storage.objects o on o.bucket_id = b.id
group by b.id, b.public order by b.id;
