-- SERVIAM LEARN — 0007 (Phase 5): original Karya Ilmiah content support. Run after 0006, BEFORE 0008 (key data).

create or replace function public.is_student() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'student') $$;
grant execute on function public.is_student() to authenticated;

-- explanations of the original quiz live next to the key (server-only table; no client privilege)
alter table public.karya_quiz_key add column if not exists explanation text;

-- original reflection has 4 moods (index 0-3)
alter table public.reflections drop constraint if exists reflections_mood_range;
alter table public.reflections add constraint reflections_mood_range check (mood is null or mood between 0 and 3);

-- Section completion can only be recorded when the underlying activity really happened (also blocks direct REST inserts)
create or replace function public.learning_progress_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;                          -- service role / admin tasks
  if new.student_id <> auth.uid() then raise exception 'Tidak diizinkan'; end if;
  if new.section_key in ('kuis', 'pembahasan')
     and not exists (select 1 from karya_quiz_attempts where student_id = new.student_id and finished) then
    raise exception 'Selesaikan kuis terlebih dahulu';
  end if;
  if new.section_key = 'refleksi'
     and not exists (select 1 from reflections where student_id = new.student_id and saved_at is not null) then
    raise exception 'Simpan refleksi terlebih dahulu';
  end if;
  return new;
end $$;
drop trigger if exists learning_progress_guard on public.learning_progress;
create trigger learning_progress_guard before insert on public.learning_progress
  for each row execute function public.learning_progress_guard();

-- Original-quiz RPCs: students only; the answer key still never leaves the database except through get_karya_quiz_review().
create or replace function public.save_karya_answer(p_question_no int, p_choice int) returns void
language plpgsql security definer set search_path = public as $$
declare a karya_quiz_attempts;
begin
  if not is_student() then raise exception 'Tidak diizinkan'; end if;
  insert into karya_quiz_attempts (student_id) values (auth.uid()) on conflict (student_id) do nothing;
  select * into a from karya_quiz_attempts where student_id = auth.uid();
  if a.finished then raise exception 'Kuis sudah diselesaikan'; end if;
  insert into karya_quiz_answers (attempt_id, question_no, choice) values (a.id, p_question_no, p_choice)
  on conflict (attempt_id, question_no) do update set choice = excluded.choice, answered_at = now();
  update karya_quiz_attempts set updated_at = now() where id = a.id;
end $$;

-- Same rule as the original UI ("Soal nomor N belum dijawab"): all 15 must be answered. Idempotent if already finished.
create or replace function public.finish_karya_quiz() returns numeric
language plpgsql security definer set search_path = public as $$
declare a karya_quiz_attempts; sc numeric; answered int;
begin
  if not is_student() then raise exception 'Tidak diizinkan'; end if;
  select * into a from karya_quiz_attempts where student_id = auth.uid();
  if a.id is not null and a.finished then return a.score; end if;
  select count(*) into answered from karya_quiz_answers where attempt_id = a.id and choice is not null;
  if a.id is null or answered < 15 then raise exception 'Jawab semua soal terlebih dahulu'; end if;
  if (select count(*) from karya_quiz_key) <> 15 then raise exception 'Kunci jawaban belum dimuat'; end if;
  select round(100.0 * count(*) filter (where k.correct_option = x.choice) / 15, 2) into sc
  from karya_quiz_key k left join karya_quiz_answers x on x.attempt_id = a.id and x.question_no = k.question_no;
  update karya_quiz_attempts set finished = true, score = sc, finished_at = now(), updated_at = now() where id = a.id;
  return sc;
end $$;

-- latest attempt only: retry clears answers and the finished flag (same single row is reused)
create or replace function public.reset_karya_quiz() returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_student() then raise exception 'Tidak diizinkan'; end if;
  delete from karya_quiz_answers where attempt_id in (select id from karya_quiz_attempts where student_id = auth.uid());
  update karya_quiz_attempts set finished = false, score = null, finished_at = null, updated_at = now() where student_id = auth.uid();
end $$;

-- review now also returns the original explanation; still only for the caller's own FINISHED attempt
drop function if exists public.get_karya_quiz_review();
create function public.get_karya_quiz_review()
returns table (question_no smallint, correct_option smallint, chosen smallint, explanation text)
language plpgsql stable security definer set search_path = public as $$
declare a karya_quiz_attempts;
begin
  if not is_student() then raise exception 'Tidak diizinkan'; end if;
  select * into a from karya_quiz_attempts where student_id = auth.uid();
  if a.id is null or not a.finished then raise exception 'Selesaikan kuis terlebih dahulu'; end if;
  return query
    select k.question_no, k.correct_option, x.choice, k.explanation
    from karya_quiz_key k left join karya_quiz_answers x on x.attempt_id = a.id and x.question_no = k.question_no
    order by k.question_no;
end $$;
revoke execute on function public.get_karya_quiz_review() from public, anon;
grant execute on function public.get_karya_quiz_review() to authenticated;
