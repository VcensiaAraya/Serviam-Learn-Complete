-- SERVIAM LEARN — Phase 2 / 0002: helper functions, triggers, RPCs (business rules live in the DB)

-- ---------- generic ----------
create function public.set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

create trigger profiles_updated  before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger reflections_updated before update on public.reflections
  for each row execute function public.set_updated_at();

-- ---------- auth -> profile ----------
-- Role comes from raw_app_meta_data (only settable with the service role / admin API),
-- never from user-editable metadata. Also: disable public sign-ups in Supabase settings.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, email, role)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'), ''), split_part(new.email, '@', 1)),
    new.email,
    case when new.raw_app_meta_data->>'role' = 'teacher' then 'teacher'::public.user_role
         else 'student'::public.user_role end
  );
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- users may edit their own name only; role/email are immutable from the client
create function public.profiles_guard() returns trigger language plpgsql as $$
begin
  if auth.uid() is not null then
    if new.role is distinct from old.role or new.email is distinct from old.email
       or new.id is distinct from old.id then
      raise exception 'Peran dan email tidak dapat diubah';
    end if;
  end if;
  return new;
end $$;
create trigger profiles_guard before update on public.profiles
  for each row execute function public.profiles_guard();

-- ---------- access helpers (SECURITY DEFINER so policies never recurse) ----------
create function public.is_teacher() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'teacher') $$;

create function public.is_class_teacher(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from classes where id = cid and teacher_id = auth.uid()) $$;

create function public.is_class_member(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from class_members
                 where class_id = cid and student_id = auth.uid() and active) $$;

create function public.class_writable(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from classes where id = cid and not archived) $$;

-- may the current teacher see this student's learning data? (active student in one of their classes)
create function public.teacher_sees_student(sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from class_members cm join classes c on c.id = cm.class_id
                 where cm.student_id = sid and cm.active and c.teacher_id = auth.uid()) $$;

create function public.shares_class(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from classes c
    left join class_members m on m.class_id = c.id and m.active
    where (c.teacher_id = auth.uid() and (m.student_id = pid or c.teacher_id = pid))
       or (m.student_id = auth.uid() and (c.teacher_id = pid or exists
            (select 1 from class_members m2 where m2.class_id = c.id and m2.active and m2.student_id = pid)))
  ) $$;

create function public.class_of_announcement(aid uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select class_id from announcements where id = aid $$;
create function public.class_of_topic(tid uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select class_id from topics where id = tid $$;
create function public.class_of_assignment(aid uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select class_id from assignments where id = aid $$;
create function public.class_of_quiz(qid uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select class_id from quizzes where id = qid $$;
create function public.class_of_attendance_session(sid uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select class_id from attendance_sessions where id = sid $$;

-- quiz visibility rule: not hidden AND (visible_from empty OR already passed). Evaluated at read time.
create function public.quiz_is_visible(qid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from quizzes where id = qid and not hidden
                 and (visible_from is null or visible_from <= now())) $$;

-- ---------- classes ----------
create function public.generate_class_code() returns text
language plpgsql volatile as $$
declare alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; code text; i int;
begin
  loop
    code := '';
    for i in 1..6 loop
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.classes where class_code = code);
  end loop;
  return code;
end $$;

create function public.classes_before_write() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' and new.class_code is null then new.class_code := public.generate_class_code(); end if;
  -- archived classes are read-only (except un-archiving)
  if tg_op = 'UPDATE' and old.archived and new.archived and auth.uid() is not null then
    raise exception 'Kelas diarsipkan dan hanya-baca';
  end if;
  return new;
end $$;
-- class_code is NOT NULL, so give it a default placeholder that the trigger replaces
alter table public.classes alter column class_code set default 'AAAAAA';
create function public.classes_set_code() returns trigger language plpgsql as $$
begin new.class_code := public.generate_class_code(); return new; end $$;
create trigger classes_code_ins before insert on public.classes
  for each row execute function public.classes_set_code();
create trigger classes_guard before update on public.classes
  for each row execute function public.classes_before_write();

-- teacher creates a class; code is generated server-side and returned
create function public.create_class(p_name text, p_subject text, p_description text default null)
returns table (id uuid, class_code text)
language plpgsql security definer set search_path = public as $$
declare v classes;
begin
  if not is_teacher() then raise exception 'Hanya guru yang dapat membuat kelas'; end if;
  insert into classes (teacher_id, name, subject, description)
  values (auth.uid(), trim(p_name), trim(p_subject), nullif(trim(coalesce(p_description,'')), ''))
  returning * into v;
  return query select v.id, v.class_code;
end $$;

create function public.regenerate_class_code(cid uuid) returns text
language plpgsql security definer set search_path = public as $$
declare c text;
begin
  if not is_class_teacher(cid) then raise exception 'Tidak diizinkan'; end if;
  if not class_writable(cid) then raise exception 'Kelas diarsipkan dan hanya-baca'; end if;
  c := generate_class_code();
  update classes set class_code = c where id = cid;
  return c;
end $$;

create function public.join_class(p_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare cid uuid; arch boolean; m class_members;
begin
  if not exists (select 1 from profiles where id = auth.uid() and role = 'student') then
    raise exception 'Hanya siswa yang dapat bergabung ke kelas';
  end if;
  select id, archived into cid, arch from classes where class_code = upper(trim(p_code));
  if cid is null then raise exception 'Kode tidak ditemukan'; end if;
  if arch then raise exception 'Kelas diarsipkan dan hanya-baca'; end if;
  select * into m from class_members where class_id = cid and student_id = auth.uid();
  if found and m.active then raise exception 'Kamu sudah tergabung di kelas ini'; end if;
  if found then update class_members set active = true, joined_at = now() where id = m.id;
  else insert into class_members (class_id, student_id) values (cid, auth.uid()); end if;
  return cid;
end $$;

-- teacher-only read of the class code (students cannot SELECT the column, see 0003)
create view public.my_taught_classes with (security_barrier = true) as
  select * from public.classes where teacher_id = auth.uid();

-- ---------- submissions ----------
create function public.submissions_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare a assignments; teacher boolean;
begin
  if auth.uid() is null then return new; end if;     -- service role / admin tasks
  select * into a from assignments where id = new.assignment_id;
  teacher := is_class_teacher(a.class_id);
  if not class_writable(a.class_id) then raise exception 'Kelas diarsipkan dan hanya-baca'; end if;

  if teacher then                                    -- teachers may only grade
    if tg_op = 'INSERT' then raise exception 'Guru tidak dapat mengumpulkan tugas'; end if;
    new.assignment_id := old.assignment_id; new.student_id := old.student_id;
    new.content_kind := old.content_kind; new.content := old.content;
    new.file_size_bytes := old.file_size_bytes;
    new.submitted_at := old.submitted_at; new.is_late := old.is_late;
    if new.score is not null then
      if new.score > a.max_points then raise exception 'Nilai tidak boleh melebihi poin maksimal (%)', a.max_points; end if;
      new.graded_at := now();
    else new.graded_at := null; end if;
  else                                               -- students: content only
    if new.student_id <> auth.uid() then raise exception 'Tidak diizinkan'; end if;
    if tg_op = 'UPDATE' and old.graded_at is not null then
      raise exception 'Pengumpulan sudah dinilai dan terkunci';
    end if;
    new.score := null; new.teacher_comment := null; new.graded_at := null;
    new.submitted_at := now();
    new.is_late := now() > a.deadline;               -- automatic late flag
  end if;
  return new;
end $$;
create trigger submissions_guard before insert or update on public.submissions
  for each row execute function public.submissions_guard();

-- ---------- quizzes ----------
-- questions are locked once any result exists
create function public.questions_lock() returns trigger
language plpgsql security definer set search_path = public as $$
declare qid uuid := coalesce(new.quiz_id, old.quiz_id);
begin
  if exists (select 1 from quiz_results where quiz_id = qid) then
    raise exception 'Soal terkunci karena sudah ada siswa yang mengerjakan';
  end if;
  return coalesce(new, old);
end $$;
create trigger questions_lock before insert or update or delete on public.questions
  for each row execute function public.questions_lock();

-- students never SELECT questions directly (it would leak correct_option);
-- they call this. Correct answers are returned only to the owner teacher or after submitting.
create function public.get_quiz_questions(p_quiz_id uuid)
returns table (id uuid, q_position int, question_text text, option_a text, option_b text,
               option_c text, option_d text, weight numeric, correct_option text)
language plpgsql stable security definer set search_path = public as $$
declare cid uuid := class_of_quiz(p_quiz_id); done boolean;
begin
  if is_class_teacher(cid) then
    return query select q.id, q.position, q.question_text, q.option_a, q.option_b, q.option_c,
                        q.option_d, q.weight, q.correct_option
                 from questions q where q.quiz_id = p_quiz_id order by q.position;
  elsif is_class_member(cid) and quiz_is_visible(p_quiz_id) then
    done := exists (select 1 from quiz_results r where r.quiz_id = p_quiz_id and r.student_id = auth.uid());
    return query select q.id, q.position, q.question_text, q.option_a, q.option_b, q.option_c,
                        q.option_d, q.weight, case when done then q.correct_option end
                 from questions q where q.quiz_id = p_quiz_id order by q.position;
  else
    raise exception 'Tidak diizinkan';
  end if;
end $$;

-- p_answers: {"<question_id>": "A"|"B"|"C"|"D"}; score = weight of correct / total weight * 100,
-- unanswered counts as wrong. Computed server-side; one submission per student.
create function public.submit_quiz(p_quiz_id uuid, p_answers jsonb) returns table (result_id uuid, score numeric)
language plpgsql security definer set search_path = public as $$
declare cid uuid := class_of_quiz(p_quiz_id); total numeric; got numeric; rid uuid; sc numeric;
begin
  if not is_class_member(cid) then raise exception 'Tidak diizinkan'; end if;
  if not class_writable(cid) then raise exception 'Kelas diarsipkan dan hanya-baca'; end if;
  if not quiz_is_visible(p_quiz_id) then raise exception 'Kuis belum tersedia'; end if;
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

-- ---------- attendance ----------
create function public.attendance_sessions_guard() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then new.created_by := coalesce(auth.uid(), new.created_by); end if;
  if new.is_open and (tg_op = 'INSERT' or not old.is_open) then new.opened_at := now(); new.closed_at := null; end if;
  if tg_op = 'UPDATE' and old.is_open and not new.is_open then new.closed_at := now(); end if;
  return new;
end $$;
create trigger attendance_sessions_guard before insert or update on public.attendance_sessions
  for each row execute function public.attendance_sessions_guard();

create function public.attendance_records_guard() returns trigger language plpgsql as $$
begin
  if auth.uid() is not null then new.updated_by := auth.uid(); end if;
  new.updated_at := now();
  return new;
end $$;
create trigger attendance_records_guard before insert or update on public.attendance_records
  for each row execute function public.attendance_records_guard();

-- student check-in: only for own account, only while the session is open, never twice
create function public.check_in_attendance(p_session_id uuid) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare s attendance_sessions; r attendance_records; ts timestamptz := now();
begin
  select * into s from attendance_sessions where id = p_session_id;
  if s.id is null or not is_class_member(s.class_id) then raise exception 'Tidak diizinkan'; end if;
  if not class_writable(s.class_id) then raise exception 'Kelas diarsipkan dan hanya-baca'; end if;
  if not s.is_open then raise exception 'Presensi belum dibuka atau sudah ditutup'; end if;
  select * into r from attendance_records where session_id = p_session_id and student_id = auth.uid();
  if found then raise exception 'Kamu sudah melakukan presensi untuk sesi ini'; end if;
  insert into attendance_records (session_id, student_id, status, checked_in_at)
  values (p_session_id, auth.uid(), 'hadir', ts);
  return ts;
end $$;

-- closing a session marks every active member who did not check in (and has no record) as 'alpa'
create function public.close_attendance_session(p_session_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare s attendance_sessions;
begin
  select * into s from attendance_sessions where id = p_session_id;
  if s.id is null or not is_class_teacher(s.class_id) then raise exception 'Tidak diizinkan'; end if;
  if not class_writable(s.class_id) then raise exception 'Kelas diarsipkan dan hanya-baca'; end if;
  update attendance_sessions set is_open = false where id = p_session_id;
  insert into attendance_records (session_id, student_id, status)
    select p_session_id, m.student_id, 'alpa' from class_members m
    where m.class_id = s.class_id and m.active
    on conflict (session_id, student_id) do nothing;
end $$;

-- ---------- original Karya Ilmiah quiz (replaces localStorage 'ans' / 'fin') ----------
create function public.save_karya_answer(p_question_no int, p_choice int) returns void
language plpgsql security definer set search_path = public as $$
declare a karya_quiz_attempts;
begin
  if auth.uid() is null then raise exception 'Tidak diizinkan'; end if;
  insert into karya_quiz_attempts (student_id) values (auth.uid()) on conflict (student_id) do nothing;
  select * into a from karya_quiz_attempts where student_id = auth.uid();
  if a.finished then raise exception 'Kuis sudah diselesaikan'; end if;
  insert into karya_quiz_answers (attempt_id, question_no, choice) values (a.id, p_question_no, p_choice)
  on conflict (attempt_id, question_no) do update set choice = excluded.choice, answered_at = now();
  update karya_quiz_attempts set updated_at = now() where id = a.id;
end $$;

create function public.finish_karya_quiz() returns numeric
language plpgsql security definer set search_path = public as $$
declare a karya_quiz_attempts; sc numeric := null;
begin
  select * into a from karya_quiz_attempts where student_id = auth.uid();
  if a.id is null then raise exception 'Belum ada jawaban'; end if;
  if (select count(*) from karya_quiz_key) = 15 then      -- score only once the key is loaded (Phase 5)
    select round(100.0 * count(*) filter (where k.correct_option = x.choice) / 15, 2) into sc
    from karya_quiz_key k left join karya_quiz_answers x on x.attempt_id = a.id and x.question_no = k.question_no;
  end if;
  update karya_quiz_attempts set finished = true, score = sc, finished_at = coalesce(finished_at, now()),
         updated_at = now() where id = a.id;
  return sc;
end $$;

-- Correct answers + the student's own choices, available ONLY after the student has finished the quiz.
-- This is the only path by which the answer key ever reaches a client.
create function public.get_karya_quiz_review()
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

-- original site's "ulangi" behaviour: clears answers and the finished flag (practice quiz, not official)
create function public.reset_karya_quiz() returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from karya_quiz_answers where attempt_id in (select id from karya_quiz_attempts where student_id = auth.uid());
  update karya_quiz_attempts set finished = false, score = null, finished_at = null, updated_at = now()
    where student_id = auth.uid();
end $$;
