import type { NextRequest } from 'next/server';
import { bad, explain, fail, field, handle, UUID } from '@/lib/actions';

const OPTS = new Set(['A', 'B', 'C', 'D']);

export const POST = (req: NextRequest, { params }: { params: Promise<{ id: string; qid: string }> }) => handle(req, async ({ sb, form }) => {
  const { id, qid } = await params;
  if (!UUID.test(id) || !UUID.test(qid)) return { to: '/', error: 'forbidden' };
  const to = `/kelas/${id}/kuis/${qid}`;

  // Verify quiz belongs to this class
  const { data: qz } = await sb.from('quizzes').select('id').eq('id', qid).eq('class_id', id).maybeSingle();
  if (!qz) return { to, error: 'forbidden' };

  const action = String(form.get('action') ?? 'create');

  if (action === 'delete') {
    const questionId = String(form.get('question_id') ?? '');
    if (!UUID.test(questionId)) return bad(to);
    const { data, error } = await sb.from('questions').delete().eq('id', questionId).eq('quiz_id', qid).select('id');
    if (error) return explain(sb, id, fail(to, error.message));
    return data?.length ? { to, ok: 'soal_hapus' } : explain(sb, id, { to, error: 'forbidden' });
  }

  const questionText = String(form.get('question_text') ?? '').trim();
  const optionA = field(form, 'option_a');
  const optionB = field(form, 'option_b');
  const optionC = field(form, 'option_c');
  const optionD = field(form, 'option_d');
  const correctOption = String(form.get('correct_option') ?? '').trim().toUpperCase();
  const weight = Number(String(form.get('weight') ?? '1').trim());

  if (
    !questionText || questionText.length > 2000 ||
    !optionA || optionA.length > 500 ||
    !optionB || optionB.length > 500 ||
    !optionC || optionC.length > 500 ||
    !optionD || optionD.length > 500 ||
    !OPTS.has(correctOption) ||
    !Number.isFinite(weight) || weight <= 0 || weight > 100
  ) {
    return bad(to);
  }

  if (action === 'create') {
    const { data: last } = await sb.from('questions').select('position').eq('quiz_id', qid).order('position', { ascending: false }).limit(1);
    const nextPos = ((last?.[0] as { position?: number } | undefined)?.position ?? 0) + 1;
    const { data, error } = await sb.from('questions')
      .insert({
        quiz_id: qid,
        question_text: questionText,
        option_a: optionA,
        option_b: optionB,
        option_c: optionC,
        option_d: optionD,
        correct_option: correctOption,
        weight,
        position: nextPos,
      })
      .select('id');
    if (error) return explain(sb, id, fail(to, error.message));
    return data?.length ? { to, ok: 'soal_tambah' } : explain(sb, id, { to, error: 'forbidden' });
  }

  if (action === 'edit') {
    const questionId = String(form.get('question_id') ?? '');
    if (!UUID.test(questionId)) return bad(to);
    const { data, error } = await sb.from('questions')
      .update({
        question_text: questionText,
        option_a: optionA,
        option_b: optionB,
        option_c: optionC,
        option_d: optionD,
        correct_option: correctOption,
        weight,
      })
      .eq('id', questionId)
      .eq('quiz_id', qid)
      .select('id');
    if (error) return explain(sb, id, fail(to, error.message));
    return data?.length ? { to, ok: 'soal_edit' } : explain(sb, id, { to, error: 'forbidden' });
  }

  return bad(to);
});
