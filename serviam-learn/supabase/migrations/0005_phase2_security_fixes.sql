-- SERVIAM LEARN — 0005: Phase 2 security corrections (IDEMPOTENT).
-- Fresh installs already get all of this from 0002/0003 (this file is then a harmless no-op).
-- Run it if you applied the ORIGINAL Phase 2 migrations before this fix.

-- 1) answer key: no client access
drop policy if exists kkey_select on public.karya_quiz_key;
revoke all on public.karya_quiz_key from authenticated, anon;

-- 2) answers revealed only after the quiz is finished
create or replace function public.get_karya_quiz_review()
returns table (question_no smallint, correct_option smallint, chosen smallint)
language plpgsql stable security definer set search_path = public as $$
declare a karya_quiz_attempts;
begin
  select * into a from karya_quiz_attempts where student_id = auth.uid();
  if a.id is null or not a.finished then raise exception 'Selesaikan kuis terlebih dahulu'; end if;
  return query
    select k.question_no, k.correct_option, x.choice
    from karya_quiz_key k
    left join karya_quiz_answers x on x.attempt_id = a.id and x.question_no = k.question_no
    order by k.question_no;
end $$;
revoke execute on function public.get_karya_quiz_review() from public, anon;
grant execute on function public.get_karya_quiz_review() to authenticated;

-- 3) reflections: student C/R/U own, teacher read-only for own classes, nobody deletes
revoke delete on public.reflections from authenticated;
drop policy if exists refl_own on public.reflections;
drop policy if exists refl_student_select on public.reflections;
drop policy if exists refl_teacher_select on public.reflections;
drop policy if exists refl_student_insert on public.reflections;
drop policy if exists refl_student_update on public.reflections;
create policy refl_student_select on public.reflections for select to authenticated
  using (student_id = auth.uid());
create policy refl_teacher_select on public.reflections for select to authenticated
  using (public.teacher_sees_student(student_id));
create policy refl_student_insert on public.reflections for insert to authenticated
  with check (student_id = auth.uid() and not public.is_teacher());
create policy refl_student_update on public.reflections for update to authenticated
  using (student_id = auth.uid() and not public.is_teacher())
  with check (student_id = auth.uid() and not public.is_teacher());
