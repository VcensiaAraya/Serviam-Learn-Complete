import type { NextRequest } from 'next/server';
import { bad, explain, fail, handle, UUID } from '@/lib/actions';

export const POST = (req: NextRequest, { params }: { params: Promise<{ id: string; aid: string }> }) => handle(req, async ({ sb, form }) => {
  const { id, aid } = await params;
  if (!UUID.test(id) || !UUID.test(aid)) return { to: '/', error: 'forbidden' };
  const to = `/kelas/${id}/tugas/${aid}`;

  const subId = String(form.get('submission_id') ?? '');
  if (!UUID.test(subId)) return bad(to);

  // Verify caller is the owning teacher of this class (defence in depth on top of RLS & submissions_guard)
  const { data: owned } = await sb.from('my_taught_classes').select('id').eq('id', id).maybeSingle();
  if (!owned) return { to, error: 'forbidden' };

  // Verify assignment belongs to this class
  const { data: asg } = await sb.from('assignments').select('id, max_points').eq('id', aid).eq('class_id', id).maybeSingle();
  if (!asg) return { to, error: 'forbidden' };
  const maxPoints = Number((asg as { max_points: number }).max_points);

  const action = String(form.get('action') ?? 'grade');
  if (action === 'unlock') {
    const { data, error } = await sb.from('submissions')
      .update({ score: null })
      .eq('id', subId)
      .eq('assignment_id', aid)
      .select('id');
    if (error) return explain(sb, id, fail(to, error.message));
    return data?.length ? { to, ok: 'buka_nilai' } : explain(sb, id, { to, error: 'forbidden' });
  }

  const scoreRaw = String(form.get('score') ?? '').trim();
  const score = Number(scoreRaw);
  const comment = String(form.get('teacher_comment') ?? '').trim();
  if (scoreRaw === '' || !Number.isFinite(score) || score < 0) return bad(to);
  if (score > maxPoints) return { to, error: 'nilai_max' };
  if (comment.length > 2000) return bad(to);

  const { data, error } = await sb.from('submissions')
    .update({ score, teacher_comment: comment || null })
    .eq('id', subId)
    .eq('assignment_id', aid)
    .select('id');
  if (error) return explain(sb, id, fail(to, error.message));
  return data?.length ? { to, ok: 'nilai' } : explain(sb, id, { to, error: 'forbidden' });
});
