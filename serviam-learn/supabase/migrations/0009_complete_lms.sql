-- SERVIAM LEARN — 0009 (Phases 6–8 Complete LMS):
--   1. Forum: teacher announcements + student/teacher discussion posts (preserves announcement teacher-only rule)
--   2. Materials & Submissions: optional display filename + server/DB input length checks
--   3. Assignments: open/closed status management + submission file_name protection
--   4. Quizzes: optional deadline, review access for completed attempts even if hidden/past deadline
--   5. Analytics: teacher-only individual student original-quiz answer review RPC (karya_quiz_key remains locked)
--   6. Storage RLS hardening: isolate student submission files per student + enforce class_writable on student update/delete
-- Safe and idempotent to run after 0001..0008.

-- ---------- 1. Forum: announcements + student discussion posts ----------
alter table public.announcements
  add column if not exists post_type text not null default 'announcement'
  check (post_type in ('announcement', 'discussion'));

drop policy if exists ann_insert on public.announcements;
create policy ann_insert on public.announcements for insert to authenticated
  with check (
    author_id = auth.uid()
    and public.class_writable(class_id)
    and (
      public.is_class_teacher(class_id)
      or (post_type = 'discussion' and public.is_class_member(class_id))
    )
  );

drop policy if exists ann_delete on public.announcements;
create policy ann_delete on public.announcements for delete to authenticated
  using (
    public.class_writable(class_id)
    and (
      public.is_class_teacher(class_id)
      or (post_type = 'discussion' and author_id = auth.uid() and public.is_class_member(class_id))
    )
  );

-- ---------- 2. Materials & Submissions metadata + input length limits ----------
alter table public.materials add column if not exists file_name text;
alter table public.submissions add column if not exists file_name text;

alter table public.announcements drop constraint if exists announcements_text_len;
alter table public.announcements add constraint announcements_text_len
  check (char_length(body) <= 5000 and char_length(coalesce(attachment_name, '')) <= 255);

alter table public.comments drop constraint if exists comments_text_len;
alter table public.comments add constraint comments_text_len
  check (char_length(body) <= 2000);

alter table public.topics drop constraint if exists topics_text_len;
alter table public.topics add constraint topics_text_len
  check (char_length(name) <= 120);

alter table public.materials drop constraint if exists materials_text_len;
alter table public.materials add constraint materials_text_len
  check (char_length(title) <= 150 and char_length(coalesce(description, '')) <= 1000 and char_length(coalesce(file_name, '')) <= 255);

alter table public.assignments drop constraint if exists assignments_text_len;
alter table public.assignments add constraint assignments_text_len
  check (char_length(title) <= 150 and char_length(instructions) <= 5000 and char_length(coalesce(attachment_name, '')) <= 255);

alter table public.submissions drop constraint if exists submissions_text_len;
alter table public.submissions add constraint submissions_text_len
  check (char_length(coalesce(teacher_comment, '')) <= 2000 and char_length(coalesce(file_name, '')) <= 255);

alter table public.quizzes drop constraint if exists quizzes_text_len;
alter table public.quizzes add constraint quizzes_text_len
  check (char_length(title) <= 150 and char_length(coalesce(description, '')) <= 1000);

alter table public.questions drop constraint if exists questions_text_len;
alter table public.questions add constraint questions_text_len
  check (
    char_length(question_text) <= 2000
    and char_length(option_a) <= 500 and char_length(option_b) <= 500
    and char_length(option_c) <= 500 and char_length(option_d) <= 500
  );

-- ---------- 3. Assignments status + hardened submissions_guard ----------
alter table public.assignments
  add column if not exists status text not null default 'open'
  check (status in ('open', 'closed'));

create or replace function public.submissions_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare a assignments; teacher boolean;
begin
  if auth.uid() is null then return new; end if;     -- service role / admin tasks
  select * into a from assignments where id = new.assignment_id;
  if a.id is null then raise exception 'Tugas tidak ditemukan'; end if;
  teacher := is_class_teacher(a.class_id);
  if not class_writable(a.class_id) then raise exception 'Kelas diarsipkan dan hanya-baca'; end if;

  if teacher then                                    -- teachers may only grade / unlock grading
    if tg_op = 'INSERT' then raise exception 'Guru tidak dapat mengumpulkan tugas'; end if;
    new.assignment_id := old.assignment_id; new.student_id := old.student_id;
    new.content_kind := old.content_kind; new.content := old.content;
    new.file_name := old.file_name;
    new.file_size_bytes := old.file_size_bytes;
    new.submitted_at := old.submitted_at; new.is_late := old.is_late;
    if new.score is not null then
      if new.score < 0 then raise exception 'Nilai tidak valid'; end if;
      if new.score > a.max_points then raise exception 'Nilai tidak boleh melebihi poin maksimal (%)', a.max_points; end if;
      new.graded_at := now();
    else
      new.graded_at := null;
    end if;
  else                                               -- students: content only, active member, open assignment, unlocked
    if new.student_id <> auth.uid() or not is_class_member(a.class_id) then
      raise exception 'Tidak diizinkan';
    end if;
    if tg_op = 'UPDATE' and old.graded_at is not null then
      raise exception 'Pengumpulan sudah dinilai dan terkunci';
    end if;
    if a.status = 'closed' then
      raise exception 'Tugas sudah ditutup oleh guru';
    end if;
    new.score := null; new.teacher_comment := null; new.graded_at := null;
    new.submitted_at := now();
    new.is_late := now() > a.deadline;               -- automatic late flag
  end if;
  return new;
end $$;

-- ---------- 4. Quizzes: optional deadline + review for finished students ----------
alter table public.quizzes add column if not exists deadline timestamptz;

-- Students can still see a quiz they already submitted (to review their score & answers) even if hidden later.
drop policy if exists quiz_select_student on public.quizzes;
create policy quiz_select_student on public.quizzes for select to authenticated
  using (
    public.is_class_member(class_id)
    and (
      public.quiz_is_visible(id)
      or exists (select 1 from public.quiz_results r where r.quiz_id = quizzes.id and r.student_id = auth.uid())
    )
  );

create or replace function public.get_quiz_questions(p_quiz_id uuid)
returns table (id uuid, q_position int, question_text text, option_a text, option_b text,
               option_c text, option_d text, weight numeric, correct_option text)
language plpgsql stable security definer set search_path = public as $$
declare cid uuid := class_of_quiz(p_quiz_id); done boolean;
begin
  if is_class_teacher(cid) then
    return query select q.id, q.position, q.question_text, q.option_a, q.option_b, q.option_c,
                        q.option_d, q.weight, q.correct_option
                 from questions q where q.quiz_id = p_quiz_id order by q.position;
  elsif is_class_member(cid) then
    done := exists (select 1 from quiz_results r where r.quiz_id = p_quiz_id and r.student_id = auth.uid());
    if not done and not quiz_is_visible(p_quiz_id) then
      raise exception 'Tidak diizinkan';
    end if;
    return query select q.id, q.position, q.question_text, q.option_a, q.option_b, q.option_c,
                        q.option_d, q.weight, case when done then q.correct_option end
                 from questions q where q.quiz_id = p_quiz_id order by q.position;
  else
    raise exception 'Tidak diizinkan';
  end if;
end $$;

create or replace function public.submit_quiz(p_quiz_id uuid, p_answers jsonb) returns table (result_id uuid, score numeric)
language plpgsql security definer set search_path = public as $$
declare qz quizzes; total numeric; got numeric; rid uuid; sc numeric;
begin
  select * into qz from quizzes where id = p_quiz_id;
  if qz.id is null or not is_class_member(qz.class_id) then raise exception 'Tidak diizinkan'; end if;
  if not class_writable(qz.class_id) then raise exception 'Kelas diarsipkan dan hanya-baca'; end if;
  if not quiz_is_visible(p_quiz_id) then raise exception 'Kuis belum tersedia'; end if;
  if qz.deadline is not null and now() > qz.deadline then raise exception 'Batas waktu kuis telah berakhir'; end if;
  if exists (select 1 from quiz_results where quiz_id = p_quiz_id and student_id = auth.uid()) then
    raise exception 'Kuis hanya bisa dikerjakan sekali';
  end if;
  select coalesce(sum(weight),0) into total from questions where quiz_id = p_quiz_id;
  if total = 0 then raise exception 'Kuis belum memiliki soal'; end if;
  select coalesce(sum(q.weight),0) into got from questions q
    where q.quiz_id = p_quiz_id and p_answers->>(q.id::text) = q.correct_option;
  sc := round(got / total * 100, 2);
  insert into quiz_results (quiz_id, student_id, score) values (p_quiz_id, auth.uid(), sc) returning id into rid;
  insert into quiz_answers (quiz_result_id, question_id, choice)
    select rid, q.id, case when p_answers->>(q.id::text) in ('A','B','C','D') then p_answers->>(q.id::text) end
    from questions q where q.quiz_id = p_quiz_id;
  return query select rid, sc;
end $$;

-- ---------- 5. Teacher individual student original-quiz answer review RPC ----------
-- karya_quiz_key remains strictly server-only (zero grants, zero policies).
-- Only a teacher who actively teaches p_student_id can review that student's FINISHED attempt.
create or replace function public.get_student_karya_quiz_review(p_student_id uuid)
returns table (question_no smallint, correct_option smallint, chosen smallint, explanation text)
language plpgsql stable security definer set search_path = public as $$
declare a karya_quiz_attempts;
begin
  if not is_teacher() or not teacher_sees_student(p_student_id) then
    raise exception 'Tidak diizinkan';
  end if;
  select * into a from karya_quiz_attempts where student_id = p_student_id;
  if a.id is null or not a.finished then
    return;
  end if;
  return query
    select k.question_no, k.correct_option, x.choice, k.explanation
    from karya_quiz_key k
    left join karya_quiz_answers x on x.attempt_id = a.id and x.question_no = k.question_no
    order by k.question_no;
end $$;
revoke execute on function public.get_student_karya_quiz_review(uuid) from public, anon;
grant execute on function public.get_student_karya_quiz_review(uuid) to authenticated;

-- ---------- 6. Storage RLS hardening ----------
-- Fix: students must NEVER read another student's submission files under <class_id>/submissions/<other_uid>/...
-- Fix: archived classes must also block student storage replace/delete.
drop policy if exists class_files_read on storage.objects;
create policy class_files_read on storage.objects for select to authenticated
  using (
    bucket_id = 'class-files' and (
      public.is_class_teacher(public.storage_class_id(name))
      or (
        public.is_class_member(public.storage_class_id(name))
        and (
          (string_to_array(name, '/'))[2] <> 'submissions'
          or (string_to_array(name, '/'))[3] = auth.uid()::text
        )
      )
    )
  );

drop policy if exists class_files_student_replace on storage.objects;
create policy class_files_student_replace on storage.objects for update to authenticated
  using (
    bucket_id = 'class-files'
    and public.is_class_member(public.storage_class_id(name))
    and public.class_writable(public.storage_class_id(name))
    and (string_to_array(name, '/'))[2] = 'submissions'
    and (string_to_array(name, '/'))[3] = auth.uid()::text
  );

drop policy if exists class_files_student_delete on storage.objects;
create policy class_files_student_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'class-files'
    and public.is_class_member(public.storage_class_id(name))
    and public.class_writable(public.storage_class_id(name))
    and (string_to_array(name, '/'))[2] = 'submissions'
    and (string_to_array(name, '/'))[3] = auth.uid()::text
  );
