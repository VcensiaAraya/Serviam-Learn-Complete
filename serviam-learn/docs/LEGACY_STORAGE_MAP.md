# Original site → database map (localStorage migration) — implemented in Phase 5
> See `docs/CONTENT_INTEGRATION.md`. `karya_quiz_key` is filled by migration `0008`; the `done`/`ans`/`fin`/`ref` keys are now served/saved through `/belajar/konten` and `/belajar/api/*`.


The original `Website_Belajar_Karya_Ilmiah.html` writes exactly **four** keys through one helper,
`store.get/set` (prefix `serviam_ki_`). Verified by reading the source (`store.set` call sites:
`mark()`, `saveQ()`, the reflection save/reset handlers).

| localStorage key | Original shape | Database replacement | How the app writes it |
|---|---|---|---|
| `done` | `{materi:1, video:1, simulasi:1, latihan:1, kuis:1, pembahasan:1, refleksi:1}` set by `mark(k)` | `learning_progress` — one row per `(student_id, section_key)`, unique, never deleted | direct insert (RLS: own rows only) |
| `ans` | array of 15 entries, `null` or option index `0–4` | `karya_quiz_answers` — `(attempt_id, question_no 1–15, choice 0–4 or null)` | RPC `save_karya_answer(q, choice)` |
| `fin` | boolean, set when quiz finished; cleared by the "retry" button | `karya_quiz_attempts.finished` (+ `score`, `finished_at`) | RPC `finish_karya_quiz()` / `reset_karya_quiz()` |
| `ref` | `{m: mood index or -1, c: boolean[] checklist, t: string[4]}` | `reflections` — `mood` (null = −1), `checks boolean[]`, `answers text[4]`, `saved_at` | direct insert/update (RLS: student own row; teacher read-only for own classes) |

Notes
* The original quiz keeps its **5 answer options (index 0–4)**; teacher-created quizzes use A–D.
* `karya_quiz_key` (15 rows) holds the answer key so the server can score. It is **server-only**: no client role has any
  privilege on it and there is no RLS policy. It is loaded in **Phase 5** by an admin (SQL Editor / service role) from the
  original `Q` array (`Q[i][2]` is the correct index). Until then `finish_karya_quiz()` stores `score = NULL` (tested).
* **Phase 5 constraint:** the original page embeds the key in its JS (`Q[i][2]`). The React port must ship questions and
  options only; correct indices, the "Pembahasan" explanations that reveal them, and per-question right/wrong feedback are
  shown only after `finish_karya_quiz()`, using `get_karya_quiz_review()` (returns answers only for a finished attempt).
* Retry ("Ulangi"): `reset_karya_quiz()` clears the answers; the single attempt row is reused, so only the **latest** attempt exists.
* The original "Hapus refleksi" button never deleted anything — it saved a blank reflection. It maps to an **update**
  to blank values (tested); reflections have no DELETE privilege for anyone.
* The 6 videos, 3 simulations, drills and all text are static content and stay in the app code, unchanged.
  The drill state (`dok`) was never persisted by the original, so it is not persisted now.
* Reflections: the student creates/reads/updates their own; the teacher has **read-only** access to students actively
  enrolled in a class they own (`refl_teacher_select`). Nobody can delete.
