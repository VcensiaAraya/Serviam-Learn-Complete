# Karya Ilmiah content integration

## How the original content is integrated
The learning experience at `/belajar` **is the original `Website_Belajar_Karya_Ilmiah.html`**, embedded seamlessly in the app shell (`<KaryaFrame />` wrapping `<iframe src="/belajar/konten">`).
Nothing was retyped, summarized, paraphrased, translated, or replaced by hand: `scripts/build-karya.mjs` reads `legacy/Website_Belajar_Karya_Ilmiah.original.html`, applies a **fixed list of 17 reversible string patches** (stored in `src/content/generated/karya-patches.json`), and writes:
- `src/content/generated/karya-page.ts` (the shipped HTML page — **zero answer keys, zero explanations**)
- `src/content/generated/karya-questions.ts` (the 15 question texts and 5 options ONLY, used by the teacher answer-review UI alongside the server-side RPC)
- `supabase/migrations/0008_karya_quiz_key_data.sql` (the 15 correct indices + explanations into server-only table `karya_quiz_key`)

At request time `GET /belajar/konten` injects either:
- the signed-in **student's** own DB-backed state, or
- a clean read-only **teacher preview** state (`preview: true`, empty progress/answers/reflections, zero student data, zero answer keys).

**Proof of fidelity (`npm run test:content`, 63 checks, also part of `npm run test:e2e`):**
* regenerating from the original reproduces all committed generated files exactly (no drift);
* **reversing all 17 patches on the shipped page reproduces the original file byte-for-byte** — proving nothing else was changed;
* the `<main>…</main>` markup (all 6 lessons, tables, examples, prompts, 6 drills, 3 simulations, 6 videos, reflection) is byte-identical to the original except one documented note sentence;
* the 6 YouTube video IDs, 7-step sort game, 8 fact/opinion cases, 6 drills, 15 questions × 5 options, and reflection prompts are present verbatim.

## The 17 documented patches (everything that is not byte-identical)
| id | what changed | why |
|---|---|---|
| `embed-style` | hides duplicate `.logo` / `.burger` inside embedded `<header>` and makes the section nav bar sleek & horizontally scrollable | removes duplicate header & integrates visually with the LMS shell (Requirement 6) |
| `storage` | `localStorage` helper → state injected by the server + `api()` helper + `submitQuiz()` + `SV.preview` guard | progress lives in the DB; teachers in preview mode cannot mutate |
| `progress` | `mark(k)` → also POSTs the completed section (no-op in preview mode) | save progress per student account |
| `quiz-data` | `Q` entries lose the correct-index and explanation fields | **answer key must never reach the browser before finishing** |
| `quiz-state`, `quiz-save` | answers are sent to the server one by one (`save_karya_answer`; no-op in preview) | answers stored per student |
| `quiz-submit`, `quiz-score` | "Kumpulkan" calls the server, which scores (`finish_karya_quiz`); result card uses the server's review | server-side scoring |
| `quiz-retry` | "Ulangi" resets the server attempt first | latest-attempt-only |
| `review-ok`, `review-right`, `review-mine`, `review-exp` | Pembahasan reads correct index / explanation from the server review instead of `Q[i][2]`, `Q[i][3]` | explanations are server-only until finished |
| `reflection-save`, `reflection-clear` | reflection save/"Hapus" go to the database (blocked in preview) | per-student, teacher read-only |
| `reflection-note` | "Catatanmu tersimpan di perangkat ini." → "Catatanmu tersimpan di akunmu dan dapat dibaca gurumu." | accuracy |
| `embed-resize` | posts document height via same-origin `postMessage` (`ResizeObserver` + `MutationObserver`) | auto-resizes `<KaryaFrame />` to eliminate nested scrolling (Requirement 6) |

## Resolved items from Phase 5 review
* **Duplicate header & nested scroll — RESOLVED:** The embedded `<header>` hides the duplicate SERVIAM Learn logo/burger while keeping the 8 original section tabs seamlessly integrated, and `KaryaFrame` auto-resizes to full content height via same-origin `postMessage` so scrolling happens naturally on the main page.
* **Teacher read-only preview of `/belajar` — IMPLEMENTED:** Teachers can open `/belajar` via sidebar "Pratinjau Belajar" or the Teacher Dashboard. A read-only banner is shown, client-side saves/submissions are disabled, and server-side `/belajar/api/*` + DB RPCs/RLS strictly reject teacher writes with `403`.
* **Individual student original-quiz answer review — IMPLEMENTED:** Teachers can inspect any active student's finished 15-question attempt (chosen answer, correct key, right/wrong badge, original explanation) on `/guru/siswa/[id]` via the SECURITY DEFINER RPC `get_student_karya_quiz_review(p_student_id)`, keeping `karya_quiz_key` strictly server-only.
