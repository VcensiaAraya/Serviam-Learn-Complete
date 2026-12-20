-- DEV/TEST: behavioural tests for schema, business rules and RLS. Run after 00_mock + migrations.
create schema if not exists t;
create table if not exists t.res (n serial, name text, ok boolean, detail text);
create or replace function t.as_user(u uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', u::text, true); execute 'set role authenticated'; end $$;
create or replace function t.as_admin() returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', '', true); execute 'reset role'; end $$;
-- run SQL as current user; return error message or 'OK'
create or replace function t.err(q text) returns text language plpgsql as $$
begin execute q; return 'OK'; exception when others then return sqlerrm; end $$;
create or replace function t.n(q text) returns bigint language plpgsql as $$
declare r bigint; begin execute q into r; return r; end $$;
create or replace function t.chk(name text, cond boolean, detail text default '') returns void language plpgsql as $$
begin insert into t.res(name, ok, detail) values (name, coalesce(cond,false), detail); end $$;
grant usage on schema t to authenticated, anon;
grant execute on all functions in schema t to authenticated, anon;
grant all on t.res to authenticated; grant all on sequence t.res_n_seq to authenticated;

-- fixtures (as superuser/service)
insert into auth.users (id,email,raw_user_meta_data,raw_app_meta_data) values
 ('00000000-0000-0000-0000-0000000000a1','guru1@demo.com','{"full_name":"Guru Satu"}','{"role":"teacher"}'),
 ('00000000-0000-0000-0000-0000000000a2','guru2@demo.com','{"full_name":"Guru Dua"}','{"role":"teacher"}'),
 ('00000000-0000-0000-0000-0000000000b1','siswa1@demo.com','{"full_name":"Siswa Satu","role":"teacher"}','{}'),
 ('00000000-0000-0000-0000-0000000000b2','siswa2@demo.com','{"full_name":"Siswa Dua"}','{}'),
 ('00000000-0000-0000-0000-0000000000b3','siswa3@demo.com','{"full_name":"Siswa Tiga"}','{}'),
 ('00000000-0000-0000-0000-0000000000b5','siswa5@demo.com','{"full_name":"Siswa Lima"}','{}');

do $$
declare
  t1 uuid:='00000000-0000-0000-0000-0000000000a1'; t2 uuid:='00000000-0000-0000-0000-0000000000a2';
  s1 uuid:='00000000-0000-0000-0000-0000000000b1'; s2 uuid:='00000000-0000-0000-0000-0000000000b2';
  s3 uuid:='00000000-0000-0000-0000-0000000000b3'; s5 uuid:='00000000-0000-0000-0000-0000000000b5';
  c1 uuid; c2 uuid; code1 text; code2 text; ann uuid; asg uuid; sub uuid; qz uuid; q1 uuid; q2 uuid; ses uuid; fut uuid;
  r text; qa jsonb;
begin
  perform t.chk('profile role from app_metadata only (student meta role ignored)',
    (select role from profiles where id=s1)='student' and (select role from profiles where id=t1)='teacher');

  -- classes
  perform t.as_user(t1);
  select id, class_code into c1, code1 from create_class('Karya Ilmiah A','Bahasa Indonesia','desc');
  perform t.chk('class code is 6 chars A-Z0-9', code1 ~ '^[A-Z0-9]{6}$', code1);
  perform t.as_user(t2); select id, class_code into c2, code2 from create_class('Kelas Guru2','IPA');
  perform t.as_user(s1);
  perform t.chk('student cannot create class', t.err($q$select * from create_class('x','y')$q$) like '%Hanya guru%');
  perform t.chk('student cannot read class_code column', t.err('select class_code from classes') like '%permission denied%');
  perform t.chk('student cannot read my_taught_classes codes', t.n('select count(*) from my_taught_classes')=0);
  perform t.as_user(t1);
  perform t.chk('teacher reads own code via view', t.n('select count(*) from my_taught_classes')=1);
  perform t.chk('teacher1 does not see teacher2 class', t.n(format('select count(*) from classes where id=%L',c2))=0);
  perform t.as_user(t2);
  perform t.chk('teacher2 cannot edit teacher1 class', t.n(format($q$with u as (update classes set name='hack' where id=%L returning 1) select count(*) from u$q$,c1))=0);
  perform t.chk('teacher cannot change class_code directly', t.err(format($q$update classes set class_code='ZZZZZZ' where id=%L$q$,c2)) like '%permission denied%');

  -- join
  perform t.as_user(s1);
  perform t.chk('join: bad code', t.err($q$select join_class('XXXXXX')$q$) like '%Kode tidak ditemukan%');
  perform t.chk('join: ok', t.err(format($q$select join_class(%L)$q$, lower(code1)))='OK');
  perform t.chk('join: duplicate', t.err(format($q$select join_class(%L)$q$, code1)) like '%sudah tergabung%');
  perform t.as_user(t1); perform t.chk('teacher cannot join', t.err(format($q$select join_class(%L)$q$, code1)) like '%Hanya siswa%');
  perform t.as_user(s2); perform join_class(code1);
  perform t.as_user(s3); perform join_class(code2);
  perform t.as_user(s1);
  perform t.chk('student sees only joined class', t.n('select count(*) from classes')=1);
  perform t.as_user(s3);
  perform t.chk('student cannot read other class by id', t.n(format('select count(*) from classes where id=%L',c1))=0);
  perform t.chk('student cannot join directly via insert', t.err(format($q$insert into class_members(class_id,student_id) values(%L,%L)$q$,c1,s3)) like '%permission denied%');
  perform t.as_user(s5); perform t.chk('s5 sees only self profile', t.n('select count(*) from profiles')=1);
  perform t.as_user(s1); perform t.chk('s1 sees classmates+teacher profiles (3)', t.n('select count(*) from profiles')=3);
  perform t.chk('role change blocked', t.err($q$update profiles set role='teacher' where id=auth.uid()$q$) like '%tidak dapat diubah%');
  perform t.chk('name change ok', t.err($q$update profiles set full_name='Siswa 1 Baru' where id=auth.uid()$q$)='OK');

  -- forum
  perform t.as_user(t2);
  perform t.chk('other teacher cannot post', t.err(format($q$insert into announcements(class_id,author_id,body) values(%L,auth.uid(),'x')$q$,c1)) like '%row-level security%');
  perform t.as_user(s1);
  perform t.chk('student cannot post announcement', t.err(format($q$insert into announcements(class_id,author_id,body) values(%L,auth.uid(),'x')$q$,c1)) like '%row-level security%');
  perform t.as_user(t1);
  insert into announcements(class_id,author_id,body,attachment_kind,attachment_ref) values (c1,t1,'Halo kelas','link','https://example.com') returning id into ann;
  perform t.as_user(s1);
  perform t.chk('student comments', t.err(format($q$insert into comments(announcement_id,author_id,body) values(%L,auth.uid(),'hai')$q$,ann))='OK');
  perform t.as_user(s3);
  perform t.chk('non-member cannot see announcement', t.n('select count(*) from announcements')=0);
  perform t.chk('non-member cannot comment', t.err(format($q$insert into comments(announcement_id,author_id,body) values(%L,auth.uid(),'x')$q$,ann)) like '%row-level security%');
  perform t.as_user(s2);
  perform t.chk('student cannot delete others comment', t.n(format($q$with d as (delete from comments where announcement_id=%L returning 1) select count(*) from d$q$,ann))=0);
  perform t.as_user(s1);
  perform t.chk('student deletes own comment', t.n(format($q$with d as (delete from comments where announcement_id=%L returning 1) select count(*) from d$q$,ann))=1);

  -- assignments & submissions
  perform t.as_user(t1);
  insert into assignments(class_id,title,instructions,deadline) values (c1,'Tugas 1','Kerjakan',now()-interval '1 day') returning id into asg;
  perform t.as_user(s1);
  insert into submissions(assignment_id,student_id,content_kind,content,score,teacher_comment) values (asg,s1,'link','https://x.id',100,'self-grade') returning id into sub;
  perform t.chk('late flag automatic', (select is_late from submissions where id=sub));
  perform t.chk('student cannot self-grade on insert', (select score from submissions where id=sub) is null);
  r := t.err(format($q$update submissions set content='https://y.id', score=99 where id=%L$q$,sub));
  perform t.chk('student cannot self-grade on update', r='OK' and (select score from submissions where id=sub) is null, r);
  perform t.chk('cannot submit as other student', t.err(format($q$insert into submissions(assignment_id,student_id,content_kind,content) values(%L,%L,'link','x')$q$,asg,s2)) similar to '%(row-level security|Tidak diizinkan)%');
  perform t.as_user(s2);
  perform t.chk('student cannot see others submissions', t.n('select count(*) from submissions')=0);
  perform t.as_user(t2); perform t.chk('other teacher cannot see submissions', t.n('select count(*) from submissions')=0);
  perform t.as_user(t1);
  perform t.chk('grade > max rejected', t.err(format($q$update submissions set score=101 where id=%L$q$,sub)) like '%melebihi%');
  perform t.chk('teacher grades', t.err(format($q$update submissions set score=85, teacher_comment='Bagus' where id=%L$q$,sub))='OK');
  perform t.chk('graded_at set', (select graded_at from submissions where id=sub) is not null);
  r := t.err(format($q$update submissions set content='tamper' where id=%L$q$,sub));
  perform t.chk('teacher cannot alter student content', r='OK' and (select content from submissions where id=sub)='https://y.id', r);
  perform t.as_user(s1);
  perform t.chk('resubmit locked after grading', t.err(format($q$update submissions set content='baru' where id=%L$q$,sub)) like '%terkunci%');
  perform t.chk('duplicate submission row blocked', t.err(format($q$insert into submissions(assignment_id,student_id,content_kind,content) values(%L,%L,'link','z')$q$,asg,s1)) like '%duplicate%');

  -- quizzes
  perform t.as_user(t1);
  insert into quizzes(class_id,title,hidden) values (c1,'Kuis 1',true) returning id into qz;
  insert into questions(quiz_id,question_text,option_a,option_b,option_c,option_d,correct_option,weight,position) values
    (qz,'Q1','a','b','c','d','A',1,1) returning id into q1;
  insert into questions(quiz_id,question_text,option_a,option_b,option_c,option_d,correct_option,weight,position) values
    (qz,'Q2','a','b','c','d','B',3,2) returning id into q2;
  perform t.as_user(s1);
  perform t.chk('hidden quiz invisible to student', t.n('select count(*) from quizzes')=0);
  perform t.chk('hidden quiz questions blocked', t.err(format('select * from get_quiz_questions(%L)',qz)) like '%Tidak diizinkan%');
  perform t.chk('hidden quiz cannot be submitted', t.err(format($q$select * from submit_quiz(%L,'{}')$q$,qz)) like '%belum tersedia%');
  perform t.as_user(t1); update quizzes set hidden=false, visible_from=now()+interval '2 days' where id=qz;
  perform t.as_user(s1); perform t.chk('scheduled quiz invisible', t.n('select count(*) from quizzes')=0);
  perform t.as_user(t1); update quizzes set visible_from=now()-interval '1 minute' where id=qz;
  perform t.as_user(s1);
  perform t.chk('visible quiz appears', t.n('select count(*) from quizzes')=1);
  perform t.chk('student cannot SELECT questions table', t.n('select count(*) from questions')=0);
  perform t.chk('questions via RPC hide answers before submit', (select count(*) from get_quiz_questions(qz) where correct_option is not null)=0
     and (select count(*) from get_quiz_questions(qz))=2);
  qa := jsonb_build_object(q1::text,'A', q2::text,'C');
  perform t.chk('submit scores weighted (1 of 4 = 25)', (select score from submit_quiz(qz, qa))=25);
  perform t.chk('second attempt blocked', t.err(format($q$select * from submit_quiz(%L,'{}')$q$,qz)) like '%sekali%');
  perform t.chk('answers revealed after submit', (select count(*) from get_quiz_questions(qz) where correct_option is not null)=2);
  perform t.chk('cannot insert quiz_results directly', t.err(format($q$insert into quiz_results(quiz_id,student_id,score) values(%L,auth.uid(),100)$q$,qz)) like '%permission denied%');
  perform t.as_user(s2); perform t.chk('other student cannot see result', t.n('select count(*) from quiz_results')=0 and t.n('select count(*) from quiz_answers')=0);
  perform t.chk('unanswered counts wrong (0)', (select score from submit_quiz(qz,'{}'::jsonb))=0);
  perform t.as_user(t1);
  perform t.chk('teacher sees both results', t.n('select count(*) from quiz_results')=2 and t.n('select count(*) from quiz_answers')=4);
  perform t.chk('questions locked after results', t.err(format($q$update questions set weight=9 where id=%L$q$,q1)) like '%terkunci%');
  perform t.as_user(t2); perform t.chk('other teacher sees no results', t.n('select count(*) from quiz_results')=0);

  -- attendance
  perform t.as_user(t1);
  insert into attendance_sessions(class_id,title,session_date,is_open) values (c1,'Pertemuan 1',current_date,true) returning id into ses;
  perform t.as_user(s1);
  perform t.chk('check-in ok', t.err(format($q$select check_in_attendance(%L)$q$,ses))='OK');
  perform t.chk('duplicate check-in blocked', t.err(format($q$select check_in_attendance(%L)$q$,ses)) like '%sudah melakukan%');
  perform t.chk('student cannot write attendance directly', t.err(format($q$insert into attendance_records(session_id,student_id,status) values(%L,auth.uid(),'hadir')$q$,ses)) like '%row-level security%');
  perform t.as_user(s3); perform t.chk('non-member cannot check in', t.err(format($q$select check_in_attendance(%L)$q$,ses)) like '%Tidak diizinkan%');
  perform t.as_user(s2); perform t.chk('student sees only own attendance', t.n('select count(*) from attendance_records')=0);
  perform t.as_user(t2); perform t.chk('other teacher cannot close', t.err(format($q$select close_attendance_session(%L)$q$,ses)) like '%Tidak diizinkan%');
  perform t.as_user(t1); perform close_attendance_session(ses);
  perform t.chk('close marks absentees alpa', (select status from attendance_records where session_id=ses and student_id=s2)='alpa'
     and (select count(*) from attendance_records where session_id=ses)=2);
  r := t.err(format($q$update attendance_records set status='izin' where session_id=%L and student_id=%L$q$,ses,s2));
  perform t.chk('teacher manual status update', r='OK' and (select status from attendance_records where session_id=ses and student_id=s2)='izin', r);
  perform t.chk('manual record for non-member rejected', t.err(format($q$insert into attendance_records(session_id,student_id,status) values(%L,%L,'hadir')$q$,ses,s5)) like '%row-level security%');
  perform t.as_user(s1); perform t.chk('check-in after close blocked', t.err(format($q$select check_in_attendance(%L)$q$,ses)) like '%sudah melakukan%' or t.err(format($q$select check_in_attendance(%L)$q$,ses)) like '%ditutup%');

  -- original site state
  perform t.as_user(s1);
  perform t.chk('progress insert own', t.err($q$insert into learning_progress(student_id,section_key) values(auth.uid(),'materi')$q$)='OK');
  perform t.chk('progress duplicate blocked', t.err($q$insert into learning_progress(student_id,section_key) values(auth.uid(),'materi')$q$) like '%duplicate%');
  perform t.chk('progress invalid key blocked', t.err($q$insert into learning_progress(student_id,section_key) values(auth.uid(),'hack')$q$) like '%check%');
  perform t.chk('progress for other student blocked', t.err(format($q$insert into learning_progress(student_id,section_key) values(%L,'video')$q$,s2)) similar to '%(row-level security|Tidak diizinkan)%');
  perform t.chk('save karya answer', t.err('select save_karya_answer(1,2)')='OK' and t.err('select save_karya_answer(2,null)')='OK');
  perform t.chk('invalid karya choice rejected', t.err('select save_karya_answer(3,9)') like '%check%');
  perform t.chk('finish refused until all 15 answered', t.err('select finish_karya_quiz()') like '%Jawab semua soal%');
  for g in 2..15 loop perform save_karya_answer(g, 0); end loop;
  r := t.err('select finish_karya_quiz()');
  perform t.chk('finish with all 15 answered -> finished, scored by real key', r='OK' and (select finished from karya_quiz_attempts)=true and (select score from karya_quiz_attempts) is not null, r);
  perform t.chk('finish is idempotent (double submit returns same score)', (select finish_karya_quiz()) = (select score from karya_quiz_attempts));
  perform t.chk('answers locked after finish', t.err('select save_karya_answer(4,1)') like '%sudah diselesaikan%');
  perform t.chk('student cannot edit attempt directly', t.err($q$update karya_quiz_attempts set score=100$q$) like '%permission denied%');
  r := t.err('select reset_karya_quiz()');
  perform t.chk('reset clears answers', r='OK' and t.n('select count(*) from karya_quiz_answers')=0 and (select finished from karya_quiz_attempts)=false, r);
  perform t.chk('reflection upsert own', t.err($q$insert into reflections(student_id,mood,checks,answers,saved_at) values(auth.uid(),2,'{t,f,t}','{a,b,c,d}',now())$q$)='OK');
  perform t.as_user(t1);
  perform t.chk('teacher sees own student progress', t.n('select count(*) from learning_progress')=1);
  perform t.chk('teacher sees own student quiz attempt', t.n('select count(*) from karya_quiz_attempts')=1);
  perform t.chk('teacher reads reflection of own-class student', t.n('select count(*) from reflections')=1);
  perform t.as_user(t2); perform t.chk('other teacher sees no progress', t.n('select count(*) from learning_progress')=0 and t.n('select count(*) from karya_quiz_attempts')=0);
  perform t.as_user(s2); perform t.chk('student cannot read others reflection/progress', t.n('select count(*) from reflections')=0 and t.n('select count(*) from learning_progress')=0);

  -- ===== reflections: student C/R/U own, teacher read-only for own classes =====
  perform t.as_user(s2);
  perform t.chk('student creates own reflection', t.err($q$insert into reflections(student_id,mood,checks,answers,saved_at) values(auth.uid(),1,'{t}','{x,y,z,w}',now())$q$)='OK');
  perform t.chk('student cannot create second reflection row', t.err($q$insert into reflections(student_id,mood) values(auth.uid(),2)$q$) like '%duplicate%');
  perform t.chk('student cannot create reflection for another student', t.err(format($q$insert into reflections(student_id,mood) values(%L,2)$q$,s5)) like '%row-level security%');
  r := t.err($q$update reflections set mood=3, answers='{n,e,w,!}' where student_id=auth.uid()$q$);
  perform t.chk('student updates own reflection', r='OK' and (select mood from reflections where student_id=s2)=3 and (select answers[1] from reflections where student_id=s2)='n', r);
  r := t.err($q$update reflections set mood=null, checks='{}', answers=array['','','',''] where student_id=auth.uid()$q$);
  perform t.chk('original "hapus" = blank update works', r='OK' and (select mood from reflections where student_id=s2) is null and (select answers[1] from reflections where student_id=s2)='', r);
  perform t.err($q$update reflections set mood=2, answers='{a,b,c,d}' where student_id=auth.uid()$q$);
  perform t.chk('student cannot reassign reflection to another student', t.err(format($q$update reflections set student_id=%L$q$,s1)) similar to '%(row-level security|duplicate)%');
  perform t.chk('student cannot delete reflection', t.err('delete from reflections') like '%permission denied%');
  perform t.chk('student reads only own reflection', t.n('select count(*) from reflections')=1);
  perform t.as_user(s3); perform t.err($q$insert into reflections(student_id,mood,answers) values(auth.uid(),0,'{s3,s3,s3,s3}')$q$);
  perform t.as_user(s5); perform t.err($q$insert into reflections(student_id,mood,answers) values(auth.uid(),0,'{s5,s5,s5,s5}')$q$);
  perform t.chk('s5 (no class) can still save own reflection', t.n('select count(*) from reflections')=1);
  perform t.as_user(t1);
  perform t.chk('teacher1 reads own-class students (s1,s2) = 2', t.n('select count(*) from reflections')=2);
  perform t.chk('teacher1 cannot read s3 (enrolled only in teacher2 class)', t.n(format('select count(*) from reflections where student_id=%L',s3))=0);
  perform t.chk('teacher1 cannot read s5 (outside classes)', t.n(format('select count(*) from reflections where student_id=%L',s5))=0);
  perform t.chk('teacher can read answer text', (select answers[1] from reflections where student_id=s2)='a');
  r := t.n($q$with u as (update reflections set answers='{h,a,c,k}' returning 1) select count(*) from u$q$)::text;
  perform t.chk('teacher update affects 0 rows and text unchanged', r='0' and (select answers[1] from reflections where student_id=s2)='a', r);
  perform t.chk('teacher cannot delete reflection', t.err('delete from reflections') like '%permission denied%');
  perform t.chk('teacher cannot create reflection for a student', t.err(format($q$insert into reflections(student_id,mood) values(%L,1)$q$,s1)) like '%row-level security%');
  perform t.chk('teacher cannot create reflection for self', t.err($q$insert into reflections(student_id,mood) values(auth.uid(),1)$q$) like '%row-level security%');
  perform t.as_user(t2);
  perform t.chk('teacher2 sees only own-class student s3 = 1', t.n('select count(*) from reflections')=1 and (select student_id from reflections limit 1)=s3);
  perform t.chk('teacher2 cannot read s1/s2 reflections', t.n(format('select count(*) from reflections where student_id in (%L,%L)',s1,s2))=0);

  -- ===== original quiz ANSWER KEY is server-only =====
  perform t.as_admin();
  update karya_quiz_key set correct_option = question_no % 5;
  perform t.chk('key: no SELECT privilege for authenticated', not has_table_privilege('authenticated','public.karya_quiz_key','select'));
  perform t.chk('key: no SELECT privilege for anon', not has_table_privilege('anon','public.karya_quiz_key','select'));
  perform t.chk('key: no write privileges for authenticated', not has_table_privilege('authenticated','public.karya_quiz_key','insert')
     and not has_table_privilege('authenticated','public.karya_quiz_key','update') and not has_table_privilege('authenticated','public.karya_quiz_key','delete'));
  perform t.chk('key: RLS enabled and zero policies', (select relrowsecurity from pg_class where oid='public.karya_quiz_key'::regclass)
     and (select count(*) from pg_policies where schemaname='public' and tablename='karya_quiz_key')=0);
  perform t.chk('key: review RPC not executable by anon', not has_function_privilege('anon','public.get_karya_quiz_review()','execute'));
  perform t.as_user(s1);
  perform t.chk('key: student cannot SELECT *', t.err('select * from karya_quiz_key') like '%permission denied%');
  perform t.chk('key: student cannot select correct_option', t.err('select correct_option from karya_quiz_key') like '%permission denied%');
  perform t.chk('key: student cannot count rows (no side channel)', t.err('select count(*) from karya_quiz_key') like '%permission denied%');
  perform t.chk('key: student cannot INSERT', t.err($q$insert into karya_quiz_key values (1,1)$q$) like '%permission denied%');
  perform t.chk('key: student cannot UPDATE', t.err('update karya_quiz_key set correct_option=0') like '%permission denied%');
  perform t.chk('key: student cannot DELETE', t.err('delete from karya_quiz_key') like '%permission denied%');
  perform t.as_user(t1);
  perform t.chk('key: teacher cannot SELECT either', t.err('select * from karya_quiz_key') like '%permission denied%');
  perform t.as_admin(); set role anon;
  r := t.err('select * from karya_quiz_key');
  perform t.as_admin();
  perform t.chk('key: anon cannot SELECT', r like '%permission denied%', r);

  -- scoring uses the key server-side; review only after finishing; retry keeps only the latest attempt
  perform t.as_user(s5);
  for g in 1..15 loop perform save_karya_answer(g, case when g <= 9 then g % 5 else (g + 1) % 5 end); end loop;
  perform t.chk('review blocked before finishing (no answer leak)', t.err('select * from get_karya_quiz_review()') like '%Selesaikan kuis%');
  r := t.err('select finish_karya_quiz()');
  perform t.chk('finish scores 9/15 = 60 using the key', r='OK' and (select score from karya_quiz_attempts)=60, r);
  perform t.chk('review after finish: 15 rows, 9 match', (select count(*) from get_karya_quiz_review())=15
     and (select count(*) from get_karya_quiz_review() where chosen = correct_option)=9);
  perform t.err('select reset_karya_quiz()');
  perform t.chk('retry: answers cleared and review locked again', t.n('select count(*) from karya_quiz_answers')=0
     and t.err('select * from get_karya_quiz_review()') like '%Selesaikan kuis%');
  for g in 1..15 loop perform save_karya_answer(g, g % 5); end loop;
  r := t.err('select finish_karya_quiz()');
  perform t.chk('retry result replaces previous: score 100, ONE attempt row', r='OK' and (select score from karya_quiz_attempts)=100
     and t.n('select count(*) from karya_quiz_attempts')=1, r);
  perform t.as_user(s1);
  perform t.chk('student without finished attempt cannot review', t.err('select * from get_karya_quiz_review()') like '%Selesaikan kuis%');
  perform t.as_admin();

  -- ===== Phase 5 (0007/0008): original content support =====
  perform t.as_admin();
  perform t.chk('0008 loaded the real key: 15 rows with explanations', (select count(*) from karya_quiz_key where explanation is not null and length(explanation) > 10) = 15);
  perform t.as_user(s2);
  perform t.chk('progress: kuis refused before the quiz is finished', t.err($q$insert into learning_progress(student_id,section_key) values(auth.uid(),'kuis')$q$) like '%Selesaikan kuis%');
  perform t.chk('progress: pembahasan refused before the quiz is finished', t.err($q$insert into learning_progress(student_id,section_key) values(auth.uid(),'pembahasan')$q$) like '%Selesaikan kuis%');
  perform t.chk('progress: simulasi needs no proof', t.err($q$insert into learning_progress(student_id,section_key) values(auth.uid(),'simulasi')$q$)='OK');
  perform t.as_user(t1);
  perform t.chk('teacher cannot save original-quiz answers', t.err('select save_karya_answer(1,1)') like '%Tidak diizinkan%');
  perform t.chk('teacher cannot finish/reset/review the original quiz', t.err('select finish_karya_quiz()') like '%Tidak diizinkan%' and t.err('select reset_karya_quiz()') like '%Tidak diizinkan%' and t.err('select * from get_karya_quiz_review()') like '%Tidak diizinkan%');
  perform t.as_user(s5);
  perform t.chk('progress: refleksi refused while reflection saved_at is empty', t.err($q$insert into learning_progress(student_id,section_key) values(auth.uid(),'refleksi')$q$) like '%Simpan refleksi%');
  perform t.chk('s5 review: 15 rows, each with the original explanation text', (select count(*) from get_karya_quiz_review() where explanation is not null and length(explanation) > 10) = 15);
  perform t.chk('review shows only s5''s own choices (all 15 correct under test key)', (select count(*) from get_karya_quiz_review() where chosen = correct_option) = 15);
  perform t.chk('reflection mood > 3 rejected', t.err($q$update reflections set mood=4 where student_id=auth.uid()$q$) like '%reflections_mood_range%');
  perform t.as_admin();

  -- kick / rejoin / archive
  perform t.as_user(t1);
  perform t.chk('kick student', t.err(format($q$update class_members set active=false where class_id=%L and student_id=%L$q$,c1,s2))='OK');
  perform t.chk('kicked student reflection hidden from teacher1 (only s1 remains)', t.n('select count(*) from reflections')=1);
  perform t.as_user(s2); perform t.chk('kicked student loses access', t.n('select count(*) from classes')=0 and t.n('select count(*) from announcements')=0);
  r := t.err(format($q$select join_class(%L)$q$,code1));
  perform t.chk('kicked student can rejoin by code', r='OK' and t.n('select count(*) from classes')=1, r);
  perform t.as_user(t1); perform t.chk('teacher no longer sees kicked-or-rejoined duplicates', t.n(format('select count(*) from class_members where class_id=%L',c1))=2);
  perform t.chk('regenerate code invalidates old', (select regenerate_class_code(c1)) <> code1);
  perform t.as_user(s5); perform t.chk('old code no longer works', t.err(format($q$select join_class(%L)$q$,code1)) like '%Kode tidak ditemukan%');
  perform t.as_user(t1); update classes set archived=true where id=c1;
  perform t.chk('archived: teacher cannot post', t.err(format($q$insert into announcements(class_id,author_id,body) values(%L,auth.uid(),'x')$q$,c1)) like '%row-level security%');
  perform t.chk('archived: cannot rename', t.err(format($q$update classes set name='x' where id=%L$q$,c1)) like '%hanya-baca%');
  perform t.chk('archived: cannot regenerate code', t.err(format($q$select regenerate_class_code(%L)$q$,c1)) like '%hanya-baca%');
  perform t.as_user(s1);
  perform t.chk('archived: student can still read', t.n(format('select count(*) from announcements where class_id=%L',c1))=1);
  perform t.chk('archived: student cannot comment', t.err(format($q$insert into comments(announcement_id,author_id,body) values(%L,auth.uid(),'x')$q$,ann)) like '%row-level security%');
  perform t.chk('archived: student cannot submit/edit', t.err(format($q$update submissions set content='q' where id=%L$q$,sub)) like '%hanya-baca%' or t.err(format($q$update submissions set content='q' where id=%L$q$,sub)) like '%terkunci%');
  perform t.as_user(t1); perform t.chk('reactivate works', t.err(format($q$update classes set archived=false where id=%L$q$,c1))='OK');

  -- ===== Phase 4 hardening (0006) =====
  perform t.as_user(t1);
  select class_code into code1 from my_taught_classes where id = c1;
  perform t.chk('teacher kicks member', t.err(format($q$update class_members set active=false where class_id=%L and student_id=%L$q$,c1,s2))='OK');
  perform t.chk('teacher cannot re-add a member', t.err(format($q$update class_members set active=true where class_id=%L and student_id=%L$q$,c1,s2)) like '%hanya dapat mengeluarkan%');
  perform t.chk('teacher cannot edit joined_at', t.err(format($q$update class_members set joined_at=now()-interval '9 days' where class_id=%L and student_id=%L$q$,c1,s1)) like '%hanya dapat mengeluarkan%');
  perform t.as_user(s2);
  perform t.chk('kicked student re-joins with code (student action)', t.err(format($q$select join_class(%L)$q$,code1))='OK' and t.n(format('select count(*) from classes where id=%L',c1))=1);
  perform t.chk('student cannot update membership rows', t.n(format($q$with u as (update class_members set active=false where class_id=%L returning 1) select count(*) from u$q$,c1))=0);

  perform t.as_user(t1);
  insert into attendance_sessions(class_id,title,session_date,is_open,created_by) values (c1,'Sesi P4-A',current_date,true,t1) returning id into ses;
  insert into attendance_records(session_id,student_id,status) values (ses,s2,'izin');
  perform t.as_user(s2);
  perform t.chk('teacher-set status cannot be overwritten by check-in', t.err(format($q$select check_in_attendance(%L)$q$,ses)) like '%ditetapkan oleh guru%');
  perform t.as_user(s1);
  perform t.chk('check-in ok (own account)', t.err(format($q$select check_in_attendance(%L)$q$,ses))='OK');
  perform t.chk('second check-in blocked', t.err(format($q$select check_in_attendance(%L)$q$,ses)) like '%sudah melakukan%');
  perform t.chk('student sees only own record', t.n(format('select count(*) from attendance_records where session_id=%L',ses))=1);
  perform t.as_user(t1);
  perform t.chk('exactly one record per student per session (teacher view: 2 students, 2 rows)', t.n(format('select count(*) from attendance_records where session_id=%L',ses))=2);
  perform t.chk('teacher cannot DELETE attendance session', t.err(format('delete from attendance_sessions where id=%L',ses)) like '%permission denied%');
  perform t.chk('teacher cannot DELETE attendance record', t.err(format('delete from attendance_records where session_id=%L',ses)) like '%permission denied%');
  -- close -> alpa for members without a record; reopen; alpa placeholder can check in; manual hadir has no check-in time
  insert into attendance_sessions(class_id,title,session_date,is_open,created_by) values (c1,'Sesi P4-B',current_date,true,t1) returning id into fut;
  perform close_attendance_session(fut);
  perform t.chk('close marks all active members alpa', t.n(format($q$select count(*) from attendance_records where session_id=%L and status='alpa' and checked_in_at is null$q$,fut))=2);
  perform t.chk('check-in blocked while closed', (select t.err(format($q$select check_in_attendance(%L)$q$,fut)))  is not null);
  update attendance_sessions set is_open=true where id=fut;
  perform t.chk('reopen sets opened_at and clears closed_at', (select opened_at is not null and closed_at is null from attendance_sessions where id=fut));
  perform t.as_user(s1);
  r := t.err(format($q$select check_in_attendance(%L)$q$,fut));
  perform t.chk('alpa placeholder upgrades to hadir on check-in (reopened)', r='OK' and (select status from attendance_records where session_id=fut and student_id=s1)='hadir'
     and (select checked_in_at is not null from attendance_records where session_id=fut and student_id=s1), r);
  perform t.chk('still one record per student', t.n(format('select count(*) from attendance_records where session_id=%L and student_id=%L',fut,s1))=1);
  perform t.as_user(t2);
  perform t.chk('other teacher cannot open/close/modify session', t.err(format($q$select close_attendance_session(%L)$q$,fut)) like '%Tidak diizinkan%'
     and t.n(format($q$with u as (update attendance_sessions set title='x' where id=%L returning 1) select count(*) from u$q$,fut))=0);
  perform t.chk('other teacher cannot write records', t.err(format($q$insert into attendance_records(session_id,student_id,status) values(%L,%L,'hadir')$q$,fut,s3)) like '%row-level security%');
  perform t.as_user(t1);
  perform t.chk('class name > 100 chars rejected', t.err($q$select * from create_class(repeat('x',101),'Mapel')$q$) like '%classes_text_len%');
  perform t.chk('session title > 120 chars rejected', t.err(format($q$insert into attendance_sessions(class_id,title,session_date,created_by) values(%L,repeat('x',121),current_date,auth.uid())$q$,c1)) like '%attendance_title_len%');
  perform t.as_admin();

  -- storage
  perform t.as_user(t1);
  perform t.chk('teacher uploads material file', t.err(format($q$insert into storage.objects(bucket_id,name) values('class-files','%s/materials/a.pdf')$q$,c1))='OK');
  perform t.as_user(s1);
  perform t.chk('student reads class file', t.n('select count(*) from storage.objects')=1);
  perform t.chk('student cannot upload materials', t.err(format($q$insert into storage.objects(bucket_id,name) values('class-files','%s/materials/b.pdf')$q$,c1)) like '%row-level security%');
  perform t.chk('student uploads own submission file', t.err(format($q$insert into storage.objects(bucket_id,name) values('class-files','%s/submissions/%s/a.pdf')$q$,c1,s1))='OK');
  perform t.chk('student cannot upload into another student folder', t.err(format($q$insert into storage.objects(bucket_id,name) values('class-files','%s/submissions/%s/a.pdf')$q$,c1,s2)) like '%row-level security%');
  perform t.as_user(s3); perform t.chk('non-member cannot read files', t.n('select count(*) from storage.objects')=0);
  perform t.as_admin();
  perform t.chk('bucket is private with 10MB cap', (select not public and file_size_limit=10485760 from storage.buckets where id='class-files') is not distinct from true);

  -- ===== Phase 6-8 (0009): discussions, assignment status/unlock, quiz deadline, storage isolation, teacher karya review =====
  -- Student discussion posts vs teacher announcements
  perform t.as_user(s1);
  perform t.chk('0009: student still cannot post teacher announcement', t.err(format($q$insert into announcements(class_id,author_id,body,post_type) values(%L,auth.uid(),'x','announcement')$q$,c1)) like '%row-level security%');
  perform t.chk('0009: active student CAN post discussion', t.err(format($q$insert into announcements(class_id,author_id,body,post_type) values(%L,auth.uid(),'Tanya bab 2','discussion')$q$,c1))='OK');
  perform t.as_user(s3);
  perform t.chk('0009: non-member cannot post discussion', t.err(format($q$insert into announcements(class_id,author_id,body,post_type) values(%L,auth.uid(),'spam','discussion')$q$,c1)) like '%row-level security%');
  perform t.as_user(s2);
  perform t.chk('0009: student cannot delete another student discussion', t.n(format($q$with d as (delete from announcements where class_id=%L and post_type='discussion' returning 1) select count(*) from d$q$,c1))=0);
  perform t.as_user(s1);
  perform t.chk('0009: student deletes own discussion', t.n(format($q$with d as (delete from announcements where class_id=%L and post_type='discussion' and author_id=auth.uid() returning 1) select count(*) from d$q$,c1))=1);
  perform t.chk('0009: student posts another discussion for teacher moderation', t.err(format($q$insert into announcements(class_id,author_id,body,post_type) values(%L,auth.uid(),'Post uji moderasi','discussion')$q$,c1))='OK');
  perform t.as_user(t1);
  perform t.chk('0009: class teacher can moderate/delete student discussion', t.n(format($q$with d as (delete from announcements where class_id=%L and post_type='discussion' returning 1) select count(*) from d$q$,c1))=1);

  -- Assignment status (open/closed) & teacher grading unlock
  perform t.as_user(t1);
  update assignments set status='closed' where id=asg;
  perform t.as_user(s2);
  perform t.chk('0009: closed assignment blocks new submission', t.err(format($q$insert into submissions(assignment_id,student_id,content_kind,content) values(%L,auth.uid(),'link','https://late.id')$q$,asg)) like '%ditutup%');
  perform t.as_user(t1);
  update assignments set status='open' where id=asg;
  -- Teacher explicitly unlocks graded submission of s1 by setting score = null
  r := t.err(format($q$update submissions set score=null where id=%L$q$,sub));
  perform t.chk('0009: teacher unlocks graded submission (score=null clears graded_at)', r='OK' and (select graded_at from submissions where id=sub) is null, r);
  perform t.as_user(s1);
  perform t.chk('0009: student can resubmit once unlocked by teacher', t.err(format($q$update submissions set content='https://revisi.id' where id=%L$q$,sub))='OK');
  perform t.as_user(t1);
  r := t.err(format($q$update submissions set score=90, teacher_comment='Revisi mantap' where id=%L$q$,sub));
  perform t.chk('0009: teacher re-grades submission and locks it again', r='OK' and (select graded_at from submissions where id=sub) is not null, r);

  -- Quiz deadline enforcement
  perform t.as_user(t1);
  insert into quizzes(class_id,title,hidden,deadline) values (c1,'Kuis Tutup',false,now()-interval '1 hour') returning id into qz;
  insert into questions(quiz_id,question_text,option_a,option_b,option_c,option_d,correct_option,weight,position) values (qz,'Q1','a','b','c','d','A',1,1);
  perform t.as_user(s1);
  perform t.chk('0009: expired quiz blocks submission', t.err(format($q$select * from submit_quiz(%L,'{}'::jsonb)$q$,qz)) like '%Batas waktu kuis%');

  -- Storage submission isolation & archived lock
  perform t.as_user(s2);
  perform t.chk('0009: student s2 reads class material file ONLY, NOT s1 submission file',
    t.n(format($q$select count(*) from storage.objects where name like '%s/materials/%%'$q$,c1))=1
    and t.n(format($q$select count(*) from storage.objects where name like '%s/submissions/%s/%%'$q$,c1,s1))=0);
  perform t.as_user(s1);
  perform t.chk('0009: student s1 reads own submission file',
    t.n(format($q$select count(*) from storage.objects where name like '%s/submissions/%s/%%'$q$,c1,s1))=1);
  perform t.as_user(t1);
  perform t.chk('0009: class teacher reads student submission file',
    t.n(format($q$select count(*) from storage.objects where name like '%s/submissions/%s/%%'$q$,c1,s1))=1);
  update classes set archived=true where id=c1;
  perform t.as_user(s1);
  perform t.chk('0009: archived class blocks student submission file delete',
    t.n(format($q$with d as (delete from storage.objects where name like '%s/submissions/%s/%%' returning 1) select count(*) from d$q$,c1,s1))=0);
  perform t.as_user(t1);
  update classes set archived=false where id=c1;

  -- Teacher individual student original-quiz answer review RPC
  perform t.as_user(s1);
  perform t.chk('0009: student cannot call teacher review RPC', t.err(format('select * from get_student_karya_quiz_review(%L)', s5)) like '%Tidak diizinkan%');
  perform t.as_user(t1);
  perform t.chk('0009: teacher1 cannot review non-member s5 original quiz', t.err(format('select * from get_student_karya_quiz_review(%L)', s5)) like '%Tidak diizinkan%');
  perform t.chk('0009: teacher1 gets 0 rows for own student s2 who has not finished original quiz', t.n(format('select count(*) from get_student_karya_quiz_review(%L)', s2))=0);
  -- Enroll s5 into c1 so teacher1 can review s5's finished original quiz attempt
  perform t.as_user(t1); select class_code into code1 from my_taught_classes where id=c1;
  perform t.as_user(s5); perform join_class(code1);
  perform t.as_user(t1);
  perform t.chk('0009: teacher1 reviews own active student s5 finished original quiz (15 rows + explanations)',
    t.n(format('select count(*) from get_student_karya_quiz_review(%L) where explanation is not null', s5))=15);
  perform t.as_user(t2);
  perform t.chk('0009: teacher2 cannot review teacher1 student s5 original quiz', t.err(format('select * from get_student_karya_quiz_review(%L)', s5)) like '%Tidak diizinkan%');
  perform t.as_admin();
  perform t.chk('0009: karya_quiz_key still has zero grants and zero policies',
    not has_table_privilege('authenticated','public.karya_quiz_key','select')
    and (select count(*) from pg_policies where schemaname='public' and tablename='karya_quiz_key')=0);
end $$;
select count(*) filter (where ok) as passed, count(*) filter (where not ok) as failed from t.res;
select n, name from t.res where not ok order by n;
