import type { NextRequest } from 'next/server';
import { explain, fail, handle, UUID } from '@/lib/actions';

const OPTS = new Set(['A', 'B', 'C', 'D']);

export const POST = (req: NextRequest, { params }: { params: Promise<{ id: string; qid: string }> }) => handle(req, async ({ sb, form }) => {
  const { id, qid } = await params;
  if (!UUID.test(id) || !UUID.test(qid)) return { to: '/', error: 'forbidden' };
  const to = `/kelas/${id}/kuis/${qid}`;

  // Verify quiz belongs to this class
  const { data: qz } = await sb.from('quizzes').select('id').eq('id', qid).eq('class_id', id).maybeSingle();
  if (!qz) return { to, error: 'forbidden' };

  // Collect answers from form entries named `q_<question_uuid>`
  const answers: Record<string, string> = {};
  for (const [k, v] of form.entries()) {
    if (k.startsWith('q_')) {
      const questionId = k.slice(2);
      const val = String(v ?? '').trim().toUpperCase();
      if (UUID.test(questionId) && OPTS.has(val)) {
        answers[questionId] = val;
      }
    }
  }

  const { error } = await sb.rpc('submit_quiz', { p_quiz_id: qid, p_answers: answers });
  if (error) return explain(sb, id, fail(to, error.message));
  return { to, ok: 'kuis_kirim' };
});
