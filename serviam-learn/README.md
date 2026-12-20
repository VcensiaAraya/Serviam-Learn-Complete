# SERVIAM LEARN — Complete LMS (Phases 1–8)

A complete, responsive, security-hardened Learning Management System for **SERVIAM LEARN** built with **Next.js 15 (App Router)**, **React 19**, **TypeScript**, **Tailwind CSS**, and **Supabase (Auth, PostgreSQL, Row Level Security, Storage)**.

All features across Phases 1–8 are implemented, verified, and ready for deployment.

---

## Key Features

### 1. Authentication, Roles & Profile
- Email & password login (`/login`) with uniform error message (`"Email atau password salah"`) — no registration page, no user enumeration.
- Fixed roles per account (`teacher` or `student`) sourced exclusively from admin-only `auth.users.raw_app_meta_data`.
- Profile page (`/profil`) to update full name and password (re-verifies current password); email and role are immutable.
- CSRF (`Origin` / `Referer`) protection on all mutating endpoints and role-enforced route middleware.

### 2. Classroom Management & Attendance (`/kelas/[id]`)
- Header `+` modal on every page: teachers create classes (auto-generated unique 6-character code); students join by code with inline validation (`"Kode tidak ditemukan"`, `"Kamu sudah tergabung di kelas ini"`, archived class guard).
- **Members (`Anggota`):** alphabetical student roster, teacher kick with soft-removal (`active = false`, data preserved, rejoinable by code), class code copy (teacher-only).
- **Settings (`Pengaturan`, teacher-only):** edit class info, regenerate class code, archive / reactivate class (archived classes are strictly read-only at the DB/RLS/Storage layer).
- **Attendance (`Presensi`):** create/open/close/re-open sessions, student one-click check-in (`"Hadir sekarang"`), automatic `alpa` marking on close, teacher manual status updates (preserving original check-in timestamps), eligible-session denominators, date-range history filter, trend chart, and per-student recap.

### 3. Forum & Announcements (`/kelas/[id]/forum`)
- Teachers can publish **Pengumuman** (`announcement`) or **Diskusi** (`discussion`) with optional file upload (<= 10 MB) or external/YouTube link.
- Active students can create **Diskusi** (`discussion`) posts (with optional link) and comment on any post in their enrolled classes.
- Filter by `Semua`, `Pengumuman`, `Diskusi`; author info & Jakarta timestamps; teachers can moderate/delete any post or comment in their class; students can delete only their own discussions/comments.

### 4. Learning Materials Management (`/kelas/[id]/materi`)
- Organized by mandatory **Topic** (`topik`), with full topic & material CRUD for class teachers.
- Upload **PDF, PPT, PPTX, DOC, DOCX** files with strict server-side & bucket-level **10 MB** cap.
- Add external learning links (`http://` / `https://` validated) and **YouTube video materials** (embedded inline via `youtube-nocookie.com`).
- Students view, open, and download permitted materials in their active classes through `/api/files` (enforcing Supabase Storage RLS).

### 5. Assignments & Grading (`/kelas/[id]/tugas`, `/kelas/[id]/tugas/[aid]`)
- Teachers create/edit/delete assignments with instructions, WIB deadline, configurable max points (default 100), optional topic, optional supporting file/link, and **status management** (`open` / `closed`).
- Students upload files (<= 10 MB) or submit links, replace submissions while ungraded & open, and see automatic late flags (`Terlambat`).
- Teachers review submissions, open/download student files, assign grades (`0..max_points`) and feedback comments.
- **Grading lock:** graded submissions are strictly locked against student edits at the database trigger layer (`submissions_guard`), unless an explicitly authorized class teacher clicks **Buka kunci** (clearing `score`/`graded_at`).

### 6. Teacher-Created Quizzes (`/kelas/[id]/kuis`, `/kelas/[id]/kuis/[qid]`)
- Separate from the original Karya Ilmiah 15-question quiz.
- Four answer options (`A`, `B`, `C`, `D`), one correct answer per question, configurable positive question weights.
- Availability controls: immediate publish, manual hide/show (Show clears schedule), optional scheduled start (`visible_from`), and optional deadline.
- Single-attempt policy (`unique (quiz_id, student_id)`), **server-side weighted scoring** (`submit_quiz()` RPC), and question locking once any student submits (`questions_lock` trigger).
- Answer keys are never exposed to students before submission (`get_quiz_questions()` RPC); post-submission review reveals score and right/wrong keys immediately.
- Teachers view class average, submission table, and individual student question-by-question answer review.

### 7. Centralized Grades (`/kelas/[id]/nilai`)
- Teacher gradebook matrix (`Siswa` × `Tugas` & `Kuis`) with clickable cells, per-student average, per-item average, and overall class average.
- Student grade overview displaying only their own scores, statuses, and teacher feedback comments.
- **Grading policy (per specification):** Assignment scores normalize to `score / max_points × 100`; quiz scores are already `0–100`; averages include **only graded/completed items**.

### 8. Teacher Analytics & Individual Student Review (`/guru/analitik`, `/guru/siswa/[id]`)
- Class filter across the teacher's own classes (strict teacher isolation via RLS).
- Visual charts and summaries: Attendance Trend chart, Class Performance Comparison bars, 7-section Karya Ilmiah Learning Progress breakdown, Quiz Score Distribution, Assignment Completion table, and Individual Student Performance table.
- **Individual Student Detail (`/guru/siswa/[id]`):** section progress, **read-only student reflection**, attendance history, class assignments & quizzes, and the **15-question Original Karya Ilmiah Quiz-Answer Review** (via SECURITY DEFINER RPC `get_student_karya_quiz_review`, keeping `karya_quiz_key` strictly server-only).

### 9. Original Karya Ilmiah Content & Teacher Preview (`/belajar`)
- The original `Website_Belajar_Karya_Ilmiah.html` is preserved verbatim (all 6 topics, definitions, tables, examples, 6 YouTube video IDs, 3 simulations, 6 practice drills, 15×5 quiz, original answer keys & explanations, reflection prompts) via 17 reversible patches verified by `npm run test:content`.
- **Seamless LMS integration:** duplicate brand header removed inside the embed and `<KaryaFrame />` auto-resizes via same-origin `postMessage` to eliminate nested scrolling.
- **Teacher Read-Only Preview:** teachers can open `/belajar` to preview all original learning content without modifying student progress, submitting quizzes, or altering reflections (enforced both in UI and strictly via `403`/RLS/RPCs on the server).

---

## Setup & Deployment

### Prerequisites
- Node.js 20+ (tested on Node.js 22)
- A Supabase project (`https://supabase.com`)

### 1. Configure Supabase Project
1. Create a Supabase project.
2. Disable public sign-ups: **Authentication → Sign In / Providers → turn off *Allow new users to sign up***.
3. Open **SQL Editor** and run migrations in exact numerical order:
   1. `supabase/migrations/0001_schema.sql`
   2. `supabase/migrations/0002_functions.sql`
   3. `supabase/migrations/0003_rls.sql`
   4. `supabase/migrations/0004_storage.sql`
   5. `supabase/migrations/0005_phase2_security_fixes.sql`
   6. `supabase/migrations/0006_phase4_classroom_attendance.sql`
   7. `supabase/migrations/0007_phase5_karya_content.sql`
   8. `supabase/migrations/0008_karya_quiz_key_data.sql`
   9. `supabase/migrations/0009_complete_lms.sql`

   > **Upgrading from Phase 5 (`0001`–`0008` already applied):** Run **only** `supabase/migrations/0009_complete_lms.sql`. It is idempotent and preserves all existing Phase 1–5 data.

### 2. Environment Variables
```bash
cp .env.example .env.local
```
Fill in from **Supabase → Project Settings → API**:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` *(used ONLY by `scripts/seed.mjs` locally — do NOT expose in `NEXT_PUBLIC_*` or add to production frontend env unless required)*
- `SEED_DEMO_PASSWORD` *(min 8 chars, default `Demo12345!`)*

### 3. Install, Seed & Run
```bash
npm install
npm run seed          # creates 2 teachers, 5 students, and 2 demo classes (idempotent)
npm run dev           # http://localhost:3000
```

### Demo Accounts (default password: `Demo12345!`)
| Role | Email | Initial Class |
|---|---|---|
| Teacher | `guru1@demo.com` | Owns *Karya Ilmiah — Kelas Demo A* |
| Teacher | `guru2@demo.com` | Owns *Karya Ilmiah — Kelas Demo B* |
| Student | `siswa1@demo.com`, `siswa2@demo.com` | Enrolled in Class A |
| Student | `siswa3@demo.com` | Enrolled in Class A & B |
| Student | `siswa4@demo.com` | Enrolled in Class B |
| Student | `siswa5@demo.com` | Not enrolled (for join-by-code demo) |

### 4. Production Deployment (Vercel)
1. Import the project into Vercel.
2. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` (do **not** set `SUPABASE_SERVICE_ROLE_KEY` in Vercel).
3. Ensure migrations `0001`–`0009` and `npm run seed` have been applied to the production Supabase project.

---

## Verification & Test Results

All checks below were actually executed against real PostgreSQL 16.16, real PostgREST 12.2.3, the built Next.js 15 production server, and real headless Google Chrome:

| Suite | Command | Result |
|---|---|---|
| TypeScript typecheck | `npm run typecheck` | ✅ Pass (0 errors) |
| Secret & key leak guard | `npm run check:secrets` | ✅ Pass (no service-role key or `karya_quiz_key` in `src/`) |
| Original content integrity | `npm run test:content` | ✅ **63/63 passed** (byte-for-byte patch reversibility proven) |
| Production build | `npm run build` | ✅ Pass |
| Database schema, triggers & RLS | `npm run db:test` | ✅ **195/195 passed** (real PostgreSQL 16 + idempotency verified) |
| Phase 3 E2E (Auth, Dashboards, Profile, RLS) | `npm run test:e2e` | ✅ **100/100 passed** |
| Phase 4 E2E (Classroom, Attendance, Archive) | `npm run test:e2e` | ✅ **122/122 passed** |
| Phase 5 E2E (Karya Ilmiah Content, Quiz, Reflection) | `npm run test:e2e` | ✅ **80/80 passed** |
| Phase 6–8 E2E (Forum, Materials, Uploads, Assignments, Quizzes, Grades, Analytics, Preview) | `npm run test:e2e` | ✅ **82/82 passed** |
| Real Chrome Visual & Responsive (`390px` / `820px` / `1280px`) | `complete.browser.mjs` | ✅ **58/58 passed** (zero horizontal overflow across all tested views) |

### Known Limitations & Testing Environment Distinction
- **Mocked vs. Live Supabase:** Automated E2E tests execute against **real PostgreSQL 16**, **real PostgREST**, **real migrations `0001`–`0009`**, **real RLS & Storage `storage.objects` RLS**, and the **real built Next.js app**, while using a local stand-in (`supabase/tests/e2e/mock-auth.mjs`) for Supabase GoTrue auth and the Storage HTTP transport because no live Supabase project credentials were provided in this environment.
- **Not tested against live external services:** `npm run seed` against a hosted Supabase project, live GoTrue email/cookie settings on a custom production domain, live hosted Supabase Storage signed/object transport, and live YouTube video streaming playback (the embed URLs, CSP, and iframe DOM are verified).

---

## Documentation & Screenshots
- `docs/SECURITY.md` — complete security model, RLS matrices, Storage hardening, and migration order.
- `docs/CONTENT_INTEGRATION.md` — exact list of 17 reversible patches for the original Karya Ilmiah site.
- `docs/PHASES.md` — development completion log across Phases 1–8.
- `docs/screenshots/` — captured desktop and mobile screenshots of the final application.
