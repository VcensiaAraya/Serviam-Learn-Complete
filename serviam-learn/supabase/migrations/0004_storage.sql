-- SERVIAM LEARN — Phase 2 / 0004: private storage bucket + policies (10 MB cap)
-- Path convention: <class_id>/<kind>/...   kind = forum | materials | assignments | submissions/<student_id>/...
insert into storage.buckets (id, name, public, file_size_limit)
values ('class-files', 'class-files', false, 10485760)
on conflict (id) do update set public = false, file_size_limit = 10485760;

create or replace function public.storage_class_id(p_name text) returns uuid
language plpgsql immutable as $$
begin return (string_to_array(p_name, '/'))[1]::uuid; exception when others then return null; end $$;
grant execute on function public.storage_class_id(text) to authenticated;

create policy class_files_read on storage.objects for select to authenticated
  using (bucket_id = 'class-files' and (public.is_class_teacher(public.storage_class_id(name))
         or public.is_class_member(public.storage_class_id(name))));

create policy class_files_teacher_write on storage.objects for insert to authenticated
  with check (bucket_id = 'class-files' and public.is_class_teacher(public.storage_class_id(name))
              and public.class_writable(public.storage_class_id(name)));
create policy class_files_teacher_modify on storage.objects for update to authenticated
  using (bucket_id = 'class-files' and public.is_class_teacher(public.storage_class_id(name))
         and public.class_writable(public.storage_class_id(name)));
create policy class_files_teacher_delete on storage.objects for delete to authenticated
  using (bucket_id = 'class-files' and public.is_class_teacher(public.storage_class_id(name))
         and public.class_writable(public.storage_class_id(name)));

-- students may upload/replace/remove only their own submission files
create policy class_files_student_submit on storage.objects for insert to authenticated
  with check (bucket_id = 'class-files' and public.is_class_member(public.storage_class_id(name))
              and public.class_writable(public.storage_class_id(name))
              and (string_to_array(name,'/'))[2] = 'submissions'
              and (string_to_array(name,'/'))[3] = auth.uid()::text);
create policy class_files_student_replace on storage.objects for update to authenticated
  using (bucket_id = 'class-files' and public.is_class_member(public.storage_class_id(name))
         and (string_to_array(name,'/'))[2] = 'submissions' and (string_to_array(name,'/'))[3] = auth.uid()::text);
create policy class_files_student_delete on storage.objects for delete to authenticated
  using (bucket_id = 'class-files' and public.is_class_member(public.storage_class_id(name))
         and (string_to_array(name,'/'))[2] = 'submissions' and (string_to_array(name,'/'))[3] = auth.uid()::text);
