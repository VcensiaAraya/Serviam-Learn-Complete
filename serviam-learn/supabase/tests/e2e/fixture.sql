-- E2E fixture (TEST ONLY, local Postgres). Mirrors scripts/seed-data.mjs plus sample activity so dashboards have real data.
-- Password for every account: Demo12345!
insert into auth.users (id,email,encrypted_password,raw_user_meta_data,raw_app_meta_data)
select id, email, crypt('Demo12345!', gen_salt('bf')), jsonb_build_object('full_name', nm), jsonb_build_object('role', rl)
from (values
 ('00000000-0000-0000-0000-0000000000a1'::uuid,'guru1@demo.com','Guru Demo 1','teacher'),
 ('00000000-0000-0000-0000-0000000000a2','guru2@demo.com','Guru Demo 2','teacher'),
 ('00000000-0000-0000-0000-0000000000b1','siswa1@demo.com','Siswa Demo 1','student'),
 ('00000000-0000-0000-0000-0000000000b2','siswa2@demo.com','Siswa Demo 2','student'),
 ('00000000-0000-0000-0000-0000000000b3','siswa3@demo.com','Siswa Demo 3','student'),
 ('00000000-0000-0000-0000-0000000000b4','siswa4@demo.com','Siswa Demo 4','student'),
 ('00000000-0000-0000-0000-0000000000b5','siswa5@demo.com','Siswa Demo 5','student')) v(id,email,nm,rl);

do $$
declare
  t1 uuid:='00000000-0000-0000-0000-0000000000a1'; t2 uuid:='00000000-0000-0000-0000-0000000000a2';
  s1 uuid:='00000000-0000-0000-0000-0000000000b1'; s2 uuid:='00000000-0000-0000-0000-0000000000b2';
  s3 uuid:='00000000-0000-0000-0000-0000000000b3'; s4 uuid:='00000000-0000-0000-0000-0000000000b4';
  ca uuid; cb uuid; se1 uuid; se2 uuid; se3 uuid; seb uuid; a1 uuid; a2 uuid; qz uuid;
begin
  insert into classes(teacher_id,name,subject) values (t1,'Karya Ilmiah — Kelas Demo A','Bahasa Indonesia') returning id into ca;
  insert into classes(teacher_id,name,subject) values (t2,'Karya Ilmiah — Kelas Demo B','Bahasa Indonesia') returning id into cb;
  insert into class_members(class_id,student_id) values (ca,s1),(ca,s2),(ca,s3),(cb,s3),(cb,s4);

  insert into attendance_sessions(class_id,title,session_date,is_open,created_by) values (ca,'Pertemuan 1',current_date-7,false,t1) returning id into se1;
  insert into attendance_sessions(class_id,title,session_date,is_open,created_by) values (ca,'Pertemuan 2',current_date-1,false,t1) returning id into se2;
  insert into attendance_sessions(class_id,title,session_date,is_open,created_by) values (ca,'Pertemuan 3',current_date,true,t1) returning id into se3;
  insert into attendance_sessions(class_id,title,session_date,is_open,created_by) values (cb,'Sesi B1',current_date-1,false,t2) returning id into seb;
  insert into attendance_records(session_id,student_id,status,checked_in_at) values
    (se1,s1,'hadir',now()-interval '7 days'),(se1,s2,'hadir',now()-interval '7 days'),(se1,s3,'alpa',null),
    (se2,s1,'hadir',now()-interval '1 day'),(se2,s2,'sakit',null),(se2,s3,'hadir',now()-interval '1 day'),
    (seb,s3,'hadir',now()-interval '1 day'),(seb,s4,'alpa',null);

  insert into assignments(class_id,title,instructions,deadline) values (ca,'Tugas Demo 1','Tulis ringkasan',now()-interval '3 days') returning id into a1;
  insert into assignments(class_id,title,instructions,deadline) values (ca,'Tugas Demo 2','Tulis abstrak',now()+interval '5 days') returning id into a2;
  insert into submissions(assignment_id,student_id,content_kind,content,submitted_at,is_late,score,teacher_comment,graded_at) values
    (a1,s1,'link','https://contoh.id/s1',now()-interval '4 days',false,85,'Bagus sekali',now()-interval '2 days'),
    (a1,s2,'link','https://contoh.id/s2',now()-interval '1 day',true,null,null,null);

  insert into quizzes(class_id,title) values (ca,'Kuis Demo A') returning id into qz;
  insert into questions(quiz_id,question_text,option_a,option_b,option_c,option_d,correct_option,position) values (qz,'Q1','a','b','c','d','A',1);
  insert into quiz_results(quiz_id,student_id,score) values (qz,s1,80),(qz,s2,60);

  insert into learning_progress(student_id,section_key) values (s1,'materi'),(s1,'video'),(s1,'simulasi'),(s2,'materi');
  insert into karya_quiz_attempts(student_id,finished,score,finished_at) values (s1,true,73.33,now());
  insert into reflections(student_id,mood,checks,answers,saved_at) values
    (s1,1,'{t,f,t,f,f}',array['Ternyata karya ilmiah itu sistematis','Cara menulis kutipan','Bahasa baku di sekolah','Membantu teman belajar'],now()),
    (s3,0,'{t,t,t,t,t}',array['jawaban s3 satu','dua','tiga','empat'],now());
end $$;
