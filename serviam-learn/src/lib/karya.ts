import type { SupabaseClient } from '@supabase/supabase-js';
import { KARYA_PAGE } from '@/content/generated/karya-page';
import { must, one } from '@/lib/data/util';

export const SECTION_KEYS = ['materi', 'video', 'simulasi', 'latihan', 'kuis', 'pembahasan', 'refleksi'] as const;
export type ReviewRow = { k: number; a: number | null; e: string };   // correct index, chosen index, original explanation
export type KaryaState = {
  preview?: boolean;
  done: Record<string, 1>; ans: (number | null)[]; fin: boolean;
  ref: { m: number; c: boolean[]; t: string[] }; rev: ReviewRow[] | null;
};

/** Clean read-only state for teacher preview of /belajar — never touches student records or answer keys. */
export const previewKaryaState = (): KaryaState => ({
  preview: true,
  done: {},
  ans: Array(15).fill(null),
  fin: false,
  ref: { m: -1, c: [], t: ['', '', '', ''] },
  rev: null,
});

/** The student's own saved state (RLS: own rows only). Answers + explanations are included ONLY once the quiz is finished. */
export async function loadKaryaState(sb: SupabaseClient, uid: string): Promise<KaryaState> {
  const [prog, attempt, refl] = await Promise.all([
    sb.from('learning_progress').select('section_key').eq('student_id', uid),
    sb.from('karya_quiz_attempts').select('id, finished').eq('student_id', uid).maybeSingle(),
    sb.from('reflections').select('mood, checks, answers, saved_at').eq('student_id', uid).maybeSingle(),
  ]);
  const done: Record<string, 1> = {};
  must<{ section_key: string }>(prog, 'progress').forEach((p) => { done[p.section_key] = 1; });
  const a = one<{ id: string; finished: boolean }>(attempt, 'attempt');
  const ans: (number | null)[] = Array(15).fill(null);
  if (a) {
    must<{ question_no: number; choice: number | null }>(await sb.from('karya_quiz_answers').select('question_no, choice').eq('attempt_id', a.id), 'answers')
      .forEach((x) => { if (x.question_no >= 1 && x.question_no <= 15) ans[x.question_no - 1] = x.choice; });
  }
  let rev: ReviewRow[] | null = null;
  if (a?.finished) {
    const r = await sb.rpc('get_karya_quiz_review');
    if (r.error) throw new Error(`review: ${r.error.message}`);
    rev = ((r.data ?? []) as { question_no: number; correct_option: number; chosen: number | null; explanation: string }[])
      .map((x) => ({ k: x.correct_option, a: x.chosen, e: x.explanation }));
    if (rev.length !== 15) throw new Error('review incomplete');
  }
  const rr = one<{ mood: number | null; checks: boolean[]; answers: string[]; saved_at: string | null }>(refl, 'reflection');
  const ref = rr?.saved_at
    ? { m: rr.mood ?? -1, c: [0, 1, 2, 3, 4].map((i) => !!rr.checks?.[i]), t: [0, 1, 2, 3].map((i) => rr.answers?.[i] ?? '') }
    : { m: -1, c: [] as boolean[], t: ['', '', '', ''] };
  return { done, ans, fin: !!a?.finished, ref, rev };
}

/** Original page + this student's state. The only runtime edit is replacing the state placeholder with JSON. */
export function renderKaryaPage(state: KaryaState): string {
  const json = JSON.stringify(state).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  return KARYA_PAGE.replace('/*__SERVIAM_STATE__*/{}', () => json);
}
