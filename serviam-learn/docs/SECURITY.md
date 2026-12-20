# Security Architecture & Verification (SERVIAM LEARN)

## 1. Trust Model & Authentication
* Browser → Next.js App Router → Supabase with the **anon key + authenticated user JWT**.
* Every database table has **Row Level Security (RLS)** enabled.
* The **service-role key** is used exclusively by the offline seeding script (`scripts/seed.mjs`) and is strictly forbidden under `src/` (enforced automatically by `npm run check:secrets`). Never expose it in any `NEXT_PUBLIC_*` variable.
* Roles (`teacher` / `student`) originate solely from admin-only `auth.users.raw_app_meta_data` via trigger `handle_new_user()`, and `profiles_guard()` prevents users from mutating `role`, `email`, or `id`.
* Public sign-ups must be disabled in Supabase Auth settings (accounts are provisioned via seed/admin).
* All mutating routes enforce same-origin **CSRF (`Origin` / `Referer`)** validation (`sameOrigin()`), session validation, input validation, and database-level RLS/RPC authorization.
* Security headers (`X-Frame-Options`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, strict CSP on `/belajar/konten` and sandbox CSP on `/api/files`) are sent on every response.

## 2. Original Karya Ilmiah Quiz Answer Key (`karya_quiz_key`)
* `authenticated` and `anon` have **zero privileges** (not even `SELECT` or `COUNT`); RLS is enabled with **zero policies**.
* Only `SECURITY DEFINER` functions read `karya_quiz_key`:
  * `finish_karya_quiz()` — student-only, requires all 15 answers, computes score server-side.
  * `get_karya_quiz_review()` — student-only, returns key + explanations **only** after the caller's own attempt is finished.
  * `get_student_karya_quiz_review(p_student_id)` — teacher-only (`is_teacher() AND teacher_sees_student(p_student_id)`), returns 0 rows if the student has not finished, and denies non-teachers or unrelated teachers (`Tidak diizinkan`).
* `reset_karya_quiz()` clears answers and locks student review again until re-finished (latest attempt only).
* `npm run check:secrets` fails if any file in `src/` references `karya_quiz_key`; `npm run test:content` verifies zero answer keys or explanations exist in `karya-page.ts` or `karya-questions.ts`.

## 3. Teacher Preview of `/belajar`
* Teachers can open `/belajar` and `/belajar/konten` in read-only preview mode (`SV.preview = true`).
* No student records and no answer keys/explanations are ever loaded into the teacher preview response.
* All write endpoints under `/belajar/api/*` re-verify `profiles.role === 'student'` and return `403` to teachers.
* Database triggers, RLS policies (`lp_insert`, `refl_student_insert/update`), and RPCs (`save_karya_answer`, `finish_karya_quiz`, `reset_karya_quiz`) independently reject teachers even if called directly via PostgREST.

## 4. Reflections Privacy Matrix
| Actor | Create | Read | Update | Delete |
|---|---|---|---|---|
| Student (own row) | ✅ | ✅ | ✅ | ❌ |
| Teacher of active class containing student | ❌ | ✅ read-only | ❌ | ❌ |
| Other teachers / other students / anon | ❌ | ❌ | ❌ | ❌ |

Enforced by `refl_student_select/insert/update`, `refl_teacher_select` (`teacher_sees_student()`), and `REVOKE DELETE`. Removing a student from a class immediately removes them from that teacher's reflection & analytics views.

## 5. Classroom, Forum, Materials, Assignments, Quizzes & Grades
* **Class isolation:** Teachers only manage classes they own (`is_class_teacher()`); students only see classes where they are an active member (`is_class_member()`). Removed students (`active = false`) immediately lose access to all class tabs, files, forum posts, materials, assignments, quizzes, attendance, and grades.
* **Class-code secrecy:** Column-level `REVOKE SELECT` on `classes.class_code` for `authenticated`; only owning teachers read it through `my_taught_classes`.
* **Archived classes read-only:** `class_writable(class_id)` is checked across RLS policies, triggers, RPCs, and storage policies. Every write (forum, materials, assignments, submissions, quizzes, attendance, member removal, edits, code regeneration, storage writes) is rejected at the database layer while read access remains intact.
* **Forum & discussions (migration 0009):**
  * `post_type = 'announcement'`: insertable only by the owning teacher.
  * `post_type = 'discussion'`: insertable by the owning teacher or active class members (`author_id = auth.uid()`).
  * Deletion: class teacher can delete any post or comment in their class; students can delete only their own discussion posts and own comments.
* **Learning materials & file uploads:**
  * Server-side validation enforces **10 MB maximum** (`10,485,760` bytes), strict extension allow-lists (`.pdf`, `.ppt`, `.pptx`, `.doc`, `.docx` for learning materials; safe document/image/archive types for forum/assignments/submissions; executable/HTML/SVG/script types rejected), and `http://`/`https://` URL validation (rejecting `javascript:`, `data:`, etc.).
  * Private bucket `class-files` enforces `file_size_limit = 10485760` at the storage layer too.
* **Storage RLS hardening (migration 0009):**
  * `class_files_read` isolates `<class_id>/submissions/<student_id>/...` so **only the owning teacher and that specific student** can read a student's submission files — classmates are blocked at the Storage RLS layer.
  * `class_files_student_replace` and `class_files_student_delete` also enforce `class_writable()`, preventing storage tampering in archived classes.
  * `/api/files` validates path format (blocks `..` traversal), requires authentication (`401`), uses the caller's own Supabase JWT to download (enforcing Storage RLS), and returns `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`, and `Content-Security-Policy: default-src 'none'; sandbox`.
* **Assignments & submissions:**
  * `submissions_guard()` enforces automatic late flagging (`now() > deadline`), blocks student self-grading, blocks scores `> max_points` or `< 0`, blocks student edits to graded submissions (`Pengumpulan sudah dinilai dan terkunci`), blocks submissions when assignment `status = 'closed'`, and prevents teachers from altering student submission content/files.
  * Explicitly authorized class teachers may unlock a graded submission (`score = null`, clearing `graded_at`), which allows student resubmission until re-graded.
  * `/kelas/[id]/tugas/[aid]/nilai` independently checks `my_taught_classes` ownership before executing any grading update.
* **Teacher-created quizzes:**
  * Students cannot `SELECT` from `questions` directly (RLS restricts table reads to the class teacher).
  * Students load questions via `get_quiz_questions(p_quiz_id)`, which returns `correct_option = NULL` until the caller has a `quiz_results` row.
  * Hidden, scheduled (`visible_from > now()`), and expired (`deadline < now()`) quizzes cannot be submitted.
  * `submit_quiz()` computes weighted scores server-side and enforces the single-attempt rule (`unique (quiz_id, student_id)`).
  * `questions_lock` trigger locks quiz questions from insert/update/delete once any student has submitted a result.

## 6. Migration Order
Apply migrations strictly in numerical order (`0001` through `0009`):
1. `0001_schema.sql`
2. `0002_functions.sql`
3. `0003_rls.sql`
4. `0004_storage.sql`
5. `0005_phase2_security_fixes.sql` (idempotent)
6. `0006_phase4_classroom_attendance.sql` (idempotent)
7. `0007_phase5_karya_content.sql` (idempotent)
8. `0008_karya_quiz_key_data.sql` (idempotent)
9. `0009_complete_lms.sql` (idempotent)

Upgrading from Phase 5 (`0001`–`0008` already applied): run **only `0009_complete_lms.sql`**. All Phase 1–5 data is preserved without breaking existing rows.
