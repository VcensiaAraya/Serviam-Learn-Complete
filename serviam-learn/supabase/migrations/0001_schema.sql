-- SERVIAM LEARN — Phase 2 / 0001: tables, constraints, indexes
-- Table names follow the master prompt (English); columns map 1:1 to the PDF "Struktur data".

create type public.user_role as enum ('teacher', 'student');
create type public.attendance_status as enum ('hadir', 'izin', 'sakit', 'alpa');

-- pengguna -> profiles (passwords live in Supabase Auth, bcrypt-hashed; never here)
create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text not null check (length(trim(full_name)) > 0),
  email       text not null unique,
  role        public.user_role not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- kelas
create table public.classes (
  id           uuid primary key default gen_random_uuid(),
  teacher_id   uuid not null references public.profiles(id) on delete restrict,
  name         text not null check (length(trim(name)) > 0),
  subject      text not null check (length(trim(subject)) > 0),
  description  text,
  class_code   text not null unique check (class_code ~ '^[A-Z0-9]{6}$'),
  archived     boolean not null default false,
  created_at   timestamptz not null default now()
);
create index on public.classes (teacher_id);

-- keanggotaan
create table public.class_members (
  id         uuid primary key default gen_random_uuid(),
  class_id   uuid not null references public.classes(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  active     boolean not null default true,
  joined_at  timestamptz not null default now(),
  unique (class_id, student_id)
);
create index on public.class_members (student_id);

-- postingan (forum)
create table public.announcements (
  id              uuid primary key default gen_random_uuid(),
  class_id        uuid not null references public.classes(id) on delete cascade,
  author_id       uuid not null references public.profiles(id),
  body            text not null check (length(trim(body)) > 0),
  attachment_kind text check (attachment_kind in ('file','link')),
  attachment_ref  text,
  attachment_name text,
  created_at      timestamptz not null default now(),
  check ((attachment_kind is null) = (attachment_ref is null))
);
create index on public.announcements (class_id, created_at desc);

-- komentar
create table public.comments (
  id              uuid primary key default gen_random_uuid(),
  announcement_id uuid not null references public.announcements(id) on delete cascade,
  author_id       uuid not null references public.profiles(id),
  body            text not null check (length(trim(body)) > 0),
  created_at      timestamptz not null default now()
);
create index on public.comments (announcement_id, created_at);

-- topik
create table public.topics (
  id       uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  name     text not null check (length(trim(name)) > 0),
  position int  not null default 0
);
create index on public.topics (class_id, position);

-- materi (topic is mandatory)
create table public.materials (
  id              uuid primary key default gen_random_uuid(),
  topic_id        uuid not null references public.topics(id) on delete cascade,
  title           text not null check (length(trim(title)) > 0),
  description     text,
  kind            text not null check (kind in ('file','link')),
  content         text not null,                     -- storage path or URL (YouTube = link)
  file_size_bytes bigint check (file_size_bytes is null or file_size_bytes <= 10485760),
  created_at      timestamptz not null default now()
);
create index on public.materials (topic_id);

-- tugas
create table public.assignments (
  id              uuid primary key default gen_random_uuid(),
  class_id        uuid not null references public.classes(id) on delete cascade,
  topic_id        uuid references public.topics(id) on delete set null,
  title           text not null check (length(trim(title)) > 0),
  instructions    text not null,
  deadline        timestamptz not null,
  max_points      numeric not null default 100 check (max_points > 0),
  attachment_kind text check (attachment_kind in ('file','link')),
  attachment_ref  text,
  attachment_name text,
  created_at      timestamptz not null default now(),
  check ((attachment_kind is null) = (attachment_ref is null))
);
create index on public.assignments (class_id, deadline);

-- pengumpulan (one per student per assignment; resubmission overwrites)
create table public.submissions (
  id             uuid primary key default gen_random_uuid(),
  assignment_id  uuid not null references public.assignments(id) on delete cascade,
  student_id     uuid not null references public.profiles(id) on delete cascade,
  content_kind   text not null check (content_kind in ('file','link')),
  content        text not null,
  file_size_bytes bigint check (file_size_bytes is null or file_size_bytes <= 10485760),
  submitted_at   timestamptz not null default now(),
  is_late        boolean not null default false,     -- set by trigger
  score          numeric check (score is null or score >= 0),
  teacher_comment text,
  graded_at      timestamptz,
  unique (assignment_id, student_id)
);
create index on public.submissions (student_id);

-- kuis (teacher quizzes: 4 options A-D)
create table public.quizzes (
  id           uuid primary key default gen_random_uuid(),
  class_id     uuid not null references public.classes(id) on delete cascade,
  title        text not null check (length(trim(title)) > 0),
  description  text,
  visible_from timestamptz,
  hidden       boolean not null default false,
  created_at   timestamptz not null default now()
);
create index on public.quizzes (class_id);

-- soal
create table public.questions (
  id             uuid primary key default gen_random_uuid(),
  quiz_id        uuid not null references public.quizzes(id) on delete cascade,
  question_text  text not null check (length(trim(question_text)) > 0),
  option_a       text not null,
  option_b       text not null,
  option_c       text not null,
  option_d       text not null,
  correct_option text not null check (correct_option in ('A','B','C','D')),
  weight         numeric not null default 1 check (weight > 0),
  position       int not null default 0
);
create index on public.questions (quiz_id, position);

-- hasil_kuis (one per student per quiz)
create table public.quiz_results (
  id           uuid primary key default gen_random_uuid(),
  quiz_id      uuid not null references public.quizzes(id) on delete cascade,
  student_id   uuid not null references public.profiles(id) on delete cascade,
  score        numeric not null check (score between 0 and 100),
  submitted_at timestamptz not null default now(),
  unique (quiz_id, student_id)
);
create index on public.quiz_results (student_id);

-- jawaban
create table public.quiz_answers (
  id             uuid primary key default gen_random_uuid(),
  quiz_result_id uuid not null references public.quiz_results(id) on delete cascade,
  question_id    uuid not null references public.questions(id) on delete cascade,
  choice         text check (choice in ('A','B','C','D')),   -- null = unanswered
  unique (quiz_result_id, question_id)
);

-- ===== Attendance (extra requirement) =====
create table public.attendance_sessions (
  id           uuid primary key default gen_random_uuid(),
  class_id     uuid not null references public.classes(id) on delete cascade,
  title        text not null check (length(trim(title)) > 0),
  session_date date not null,
  is_open      boolean not null default false,
  opened_at    timestamptz,
  closed_at    timestamptz,
  created_by   uuid not null references public.profiles(id),
  created_at   timestamptz not null default now()
);
create index on public.attendance_sessions (class_id, session_date desc);

create table public.attendance_records (
  id            uuid primary key default gen_random_uuid(),
  session_id    uuid not null references public.attendance_sessions(id) on delete cascade,
  student_id    uuid not null references public.profiles(id) on delete cascade,
  status        public.attendance_status not null,
  checked_in_at timestamptz,
  updated_by    uuid references public.profiles(id),
  updated_at    timestamptz not null default now(),
  unique (session_id, student_id)               -- no duplicate attendance
);
create index on public.attendance_records (student_id);

-- ===== Original Karya Ilmiah site state (was localStorage: done, ans, fin, ref) =====
-- localStorage 'done'  -> learning_progress (one row per completed section)
create table public.learning_progress (
  id           uuid primary key default gen_random_uuid(),
  student_id   uuid not null references public.profiles(id) on delete cascade,
  section_key  text not null check (section_key in
                 ('materi','video','simulasi','latihan','kuis','pembahasan','refleksi')),
  completed_at timestamptz not null default now(),
  unique (student_id, section_key)
);

-- Answer key for the ORIGINAL 15-question quiz (5 options, index 0-4). Filled in Phase 5
-- straight from the original HTML. SERVER-ONLY: no client role has any privilege on this table;
-- only SECURITY DEFINER functions (finish_karya_quiz, get_karya_quiz_review) read it.
create table public.karya_quiz_key (
  question_no    smallint primary key check (question_no between 1 and 15),
  correct_option smallint not null check (correct_option between 0 and 4)
);

-- localStorage 'ans' + 'fin' -> attempt (fin/score) + per-question answers (ans)
create table public.karya_quiz_attempts (
  id          uuid primary key default gen_random_uuid(),
  student_id  uuid not null unique references public.profiles(id) on delete cascade,
  finished    boolean not null default false,
  score       numeric check (score between 0 and 100),
  started_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  finished_at timestamptz
);
create table public.karya_quiz_answers (
  attempt_id  uuid not null references public.karya_quiz_attempts(id) on delete cascade,
  question_no smallint not null check (question_no between 1 and 15),
  choice      smallint check (choice between 0 and 4),       -- null = unanswered
  answered_at timestamptz not null default now(),
  primary key (attempt_id, question_no)
);

-- localStorage 'ref' {m, c[], t[4]} -> reflections
create table public.reflections (
  id         uuid primary key default gen_random_uuid(),
  student_id uuid not null unique references public.profiles(id) on delete cascade,
  mood       smallint check (mood is null or mood >= 0),      -- original: m (-1 = none -> null)
  checks     boolean[] not null default '{}',                 -- original: c
  answers    text[]    not null default array['','','',''],   -- original: t (4 texts)
  saved_at   timestamptz,
  updated_at timestamptz not null default now()
);
