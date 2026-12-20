import type { NextRequest } from 'next/server';
import { fromError, ok, studentApi } from '@/lib/api';

// Scores on the server (finish_karya_quiz) and only then returns the review (correct index + original explanation).
export const POST = (req: NextRequest) => studentApi(req, async ({ sb }) => {
  const f = await sb.rpc('finish_karya_quiz'); if (f.error) return fromError(f.error.message);
  const r = await sb.rpc('get_karya_quiz_review'); if (r.error) return fromError(r.error.message);
  const review = ((r.data ?? []) as { correct_option: number; chosen: number | null; explanation: string }[]).map((x) => ({ k: x.correct_option, a: x.chosen, e: x.explanation }));
  return ok({ score: f.data, review });
});
