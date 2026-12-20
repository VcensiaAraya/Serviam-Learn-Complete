-- SERVIAM LEARN — Phase 2 / 0003: grants + Row Level Security
-- Teacher = owner of the class. Student = ACTIVE member. Archived classes reject all writes.

-- ---------- grants ----------
revoke all on all tables in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon;
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;

-- classes: students must not be able to read class_code. Column-level privileges + the
-- my_taught_classes view (teachers) + join_class()/create_class() RPCs.
revoke select, insert, update, delete on public.classes from authenticated;
grant select (id, teacher_id, name, subject, description, archived, created_at) on public.classes to authenticated;
grant update (name, subject, description, archived) on public.classes to authenticated;
grant select on public.my_taught_classes to authenticated;

-- reference/private tables are written only through RPCs
revoke insert, update, delete on public.quiz_results, public.quiz_answers,
  public.karya_quiz_attempts, public.karya_quiz_answers, public.class_members,
  public.attendance_records from authenticated;
grant update on public.class_members to authenticated;                         -- teacher: kick / reactivate
grant insert, update, delete on public.attendance_records to authenticated;     -- teacher: manual status (RLS-limited)
-- ANSWER KEY: no client privilege at all (RLS stays enabled with zero policies as a second lock).
revoke all on public.karya_quiz_key from authenticated, anon;
revoke select on public.questions from authenticated;                            -- students use get_quiz_questions()
revoke delete on public.reflections from authenticated;                         -- nobody deletes reflections (original "hapus" = blank update)
grant select on public.questions to authenticated;                               -- RLS below limits it to teachers

-- RPCs callable by signed-in users
grant execute on function
  public.create_class(text,text,text), public.regenerate_class_code(uuid), public.join_class(text),
  public.get_quiz_questions(uuid), public.submit_quiz(uuid,jsonb),
  public.check_in_attendance(uuid), public.close_attendance_session(uuid),
  public.save_karya_answer(int,int), public.finish_karya_quiz(), public.reset_karya_quiz(),
  public.get_karya_quiz_review()
  to authenticated;
-- helper functions used inside policies must be executable by the invoking role
grant execute on function
  public.is_teacher(), public.is_class_teacher(uuid), public.is_class_member(uuid), public.class_writable(uuid),
  public.teacher_sees_student(uuid), public.shares_class(uuid), public.class_of_announcement(uuid),
  public.class_of_topic(uuid), public.class_of_assignment(uuid), public.class_of_quiz(uuid),
  public.class_of_attendance_session(uuid), public.quiz_is_visible(uuid)
  to authenticated;

-- ---------- enable RLS everywhere ----------
alter table public.profiles            enable row level security;
alter table public.classes             enable row level security;
alter table public.class_members       enable row level security;
alter table public.announcements       enable row level security;
alter table public.comments            enable row level security;
alter table public.topics              enable row level security;
alter table public.materials           enable row level security;
alter table public.assignments         enable row level security;
alter table public.submissions         enable row level security;
alter table public.quizzes             enable row level security;
alter table public.questions           enable row level security;
alter table public.quiz_results        enable row level security;
alter table public.quiz_answers        enable row level security;
alter table public.attendance_sessions enable row level security;
alter table public.attendance_records  enable row level security;
alter table public.learning_progress   enable row level security;
alter table public.karya_quiz_key      enable row level security;
alter table public.karya_quiz_attempts enable row level security;
alter table public.karya_quiz_answers  enable row level security;
alter table public.reflections         enable row level security;

-- ---------- profiles ----------
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_class(id));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- ---------- classes ----------
create policy classes_select on public.classes for select to authenticated
  using (teacher_id = auth.uid() or public.is_class_member(id));
create policy classes_update_teacher on public.classes for update to authenticated
  using (teacher_id = auth.uid()) with check (teacher_id = auth.uid());

-- ---------- class_members ----------
create policy members_select on public.class_members for select to authenticated
  using (public.is_class_teacher(class_id) or (active and public.is_class_member(class_id)));
create policy members_update_teacher on public.class_members for update to authenticated
  using (public.is_class_teacher(class_id) and public.class_writable(class_id))
  with check (public.is_class_teacher(class_id) and public.class_writable(class_id));

-- ---------- forum ----------
create policy ann_select on public.announcements for select to authenticated
  using (public.is_class_teacher(class_id) or public.is_class_member(class_id));
create policy ann_insert on public.announcements for insert to authenticated
  with check (public.is_class_teacher(class_id) and public.class_writable(class_id) and author_id = auth.uid());
create policy ann_delete on public.announcements for delete to authenticated
  using (public.is_class_teacher(class_id) and public.class_writable(class_id));

create policy com_select on public.comments for select to authenticated
  using (public.is_class_teacher(public.class_of_announcement(announcement_id))
      or public.is_class_member(public.class_of_announcement(announcement_id)));
create policy com_insert on public.comments for insert to authenticated
  with check (author_id = auth.uid()
      and (public.is_class_teacher(public.class_of_announcement(announcement_id))
           or public.is_class_member(public.class_of_announcement(announcement_id)))
      and public.class_writable(public.class_of_announcement(announcement_id)));
create policy com_delete on public.comments for delete to authenticated
  using (public.class_writable(public.class_of_announcement(announcement_id))
      and (author_id = auth.uid() or public.is_class_teacher(public.class_of_announcement(announcement_id))));

-- ---------- topics & materials ----------
create policy topics_select on public.topics for select to authenticated
  using (public.is_class_teacher(class_id) or public.is_class_member(class_id));
create policy topics_write on public.topics for all to authenticated
  using (public.is_class_teacher(class_id) and public.class_writable(class_id))
  with check (public.is_class_teacher(class_id) and public.class_writable(class_id));

create policy mat_select on public.materials for select to authenticated
  using (public.is_class_teacher(public.class_of_topic(topic_id)) or public.is_class_member(public.class_of_topic(topic_id)));
create policy mat_write on public.materials for all to authenticated
  using (public.is_class_teacher(public.class_of_topic(topic_id)) and public.class_writable(public.class_of_topic(topic_id)))
  with check (public.is_class_teacher(public.class_of_topic(topic_id)) and public.class_writable(public.class_of_topic(topic_id)));

-- ---------- assignments & submissions ----------
create policy asg_select on public.assignments for select to authenticated
  using (public.is_class_teacher(class_id) or public.is_class_member(class_id));
create policy asg_write on public.assignments for all to authenticated
  using (public.is_class_teacher(class_id) and public.class_writable(class_id))
  with check (public.is_class_teacher(class_id) and public.class_writable(class_id));

create policy sub_select on public.submissions for select to authenticated
  using (student_id = auth.uid() or public.is_class_teacher(public.class_of_assignment(assignment_id)));
create policy sub_insert_student on public.submissions for insert to authenticated
  with check (student_id = auth.uid() and public.is_class_member(public.class_of_assignment(assignment_id))
              and public.class_writable(public.class_of_assignment(assignment_id)));
create policy sub_update on public.submissions for update to authenticated
  using (student_id = auth.uid() or public.is_class_teacher(public.class_of_assignment(assignment_id)))
  with check (student_id = auth.uid() or public.is_class_teacher(public.class_of_assignment(assignment_id)));
-- (field-level rules — grading, locking, late flag, max points — are enforced by submissions_guard)

-- ---------- quizzes ----------
create policy quiz_select_teacher on public.quizzes for select to authenticated
  using (public.is_class_teacher(class_id));
create policy quiz_select_student on public.quizzes for select to authenticated
  using (public.is_class_member(class_id) and public.quiz_is_visible(id));
create policy quiz_write on public.quizzes for all to authenticated
  using (public.is_class_teacher(class_id) and public.class_writable(class_id))
  with check (public.is_class_teacher(class_id) and public.class_writable(class_id));

create policy questions_teacher on public.questions for all to authenticated
  using (public.is_class_teacher(public.class_of_quiz(quiz_id)) and public.class_writable(public.class_of_quiz(quiz_id)))
  with check (public.is_class_teacher(public.class_of_quiz(quiz_id)) and public.class_writable(public.class_of_quiz(quiz_id)));
create policy questions_teacher_read on public.questions for select to authenticated
  using (public.is_class_teacher(public.class_of_quiz(quiz_id)));

create policy qres_select on public.quiz_results for select to authenticated
  using (student_id = auth.uid() or public.is_class_teacher(public.class_of_quiz(quiz_id)));
create policy qans_select on public.quiz_answers for select to authenticated
  using (exists (select 1 from public.quiz_results r where r.id = quiz_result_id
        and (r.student_id = auth.uid() or public.is_class_teacher(public.class_of_quiz(r.quiz_id)))));

-- ---------- attendance ----------
create policy att_s_select on public.attendance_sessions for select to authenticated
  using (public.is_class_teacher(class_id) or public.is_class_member(class_id));
create policy att_s_write on public.attendance_sessions for all to authenticated
  using (public.is_class_teacher(class_id) and public.class_writable(class_id))
  with check (public.is_class_teacher(class_id) and public.class_writable(class_id));

create policy att_r_select on public.attendance_records for select to authenticated
  using (student_id = auth.uid() or public.is_class_teacher(public.class_of_attendance_session(session_id)));
create policy att_r_teacher_write on public.attendance_records for all to authenticated
  using (public.is_class_teacher(public.class_of_attendance_session(session_id))
         and public.class_writable(public.class_of_attendance_session(session_id)))
  with check (public.is_class_teacher(public.class_of_attendance_session(session_id))
         and public.class_writable(public.class_of_attendance_session(session_id))
         and exists (select 1 from public.class_members m where m.class_id = public.class_of_attendance_session(session_id)
                     and m.student_id = attendance_records.student_id));

-- ---------- original-site state (ex-localStorage) ----------
create policy lp_select on public.learning_progress for select to authenticated
  using (student_id = auth.uid() or public.teacher_sees_student(student_id));
create policy lp_insert on public.learning_progress for insert to authenticated
  with check (student_id = auth.uid() and public.is_teacher() is false);
-- no update/delete policy: completion is permanent, like the original `done` map

-- karya_quiz_key: intentionally NO policies and NO grants. Only SECURITY DEFINER functions read it.

create policy katt_select on public.karya_quiz_attempts for select to authenticated
  using (student_id = auth.uid() or public.teacher_sees_student(student_id));
create policy kans_select on public.karya_quiz_answers for select to authenticated
  using (exists (select 1 from public.karya_quiz_attempts a where a.id = attempt_id
        and (a.student_id = auth.uid() or public.teacher_sees_student(a.student_id))));

-- reflections: student creates/reads/updates own; teacher READ-ONLY for active students in own classes.
-- No delete for anyone (privilege revoked above); no teacher insert/update policy exists.
create policy refl_student_select on public.reflections for select to authenticated
  using (student_id = auth.uid());
create policy refl_teacher_select on public.reflections for select to authenticated
  using (public.teacher_sees_student(student_id));
create policy refl_student_insert on public.reflections for insert to authenticated
  with check (student_id = auth.uid() and not public.is_teacher());
create policy refl_student_update on public.reflections for update to authenticated
  using (student_id = auth.uid() and not public.is_teacher())
  with check (student_id = auth.uid() and not public.is_teacher());
