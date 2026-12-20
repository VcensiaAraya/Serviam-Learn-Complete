# Development phases

| Phase | Scope | Status |
|---|---|---|
| 1 | Audit of original HTML + PDF, backup | **Done** |
| 2 | Next.js scaffold, full schema, RLS, storage policies, seed script, README | **Done** |
| 3 | Login (email/password), session, role redirects, route protection, student & teacher dashboards (real DB data), teacher read-only student page incl. reflections, profile (name/password), logout, responsive UI | **Done** |
| 4 | Classroom management (create/join/edit/archive, members, kick, code regenerate) and the full attendance system | **Done** |
| 5 | Original Karya Ilmiah content integrated unchanged (served from the original file with reversible documented patches), DB-backed progress/quiz/reflection, server-side scoring, answer key loaded server-only | **Done** |
| 6 | Forum (teacher announcements + student discussions + comments), Learning Materials (topics, PDF/PPT/DOC/DOCX <= 10 MB uploads, external links, inline YouTube embeds), Assignments (CRUD, status, late detection, grading, feedback, lock/unlock), Teacher Quizzes (A–D, weights, single-attempt, server scoring, question lock), Gradebook (`Nilai`) | **Done** |
| 7 | Teacher Analytics (`/guru/analitik` with class filter, visual charts, learning progress breakdown, quiz distribution, assignment completion, individual student performance), Individual Student Original-Quiz Answer Review (`/guru/siswa/[id]` via secure RPC), Teacher Read-Only Preview of `/belajar` | **Done** |
| 8 | UI/UX polish, eliminated duplicate header & nested scroll in `/belajar`, Storage RLS hardening (per-student submission file isolation + archived lock), full regression + security + real-browser responsive verification (`390px` / `820px` / `1280px`), final documentation & complete ZIP package | **Done** |
