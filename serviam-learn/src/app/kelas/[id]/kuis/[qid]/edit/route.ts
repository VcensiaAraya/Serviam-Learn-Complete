import type { NextRequest } from 'next/server';
import { bad, explain, fail, field, handle, UUID } from '@/lib/actions';

function parseOptionalDateTime(raw: string): string | null | 'invalid' {
  const s = raw.trim();
  if (!s) return null;
  const iso = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(s) ? `${s}+07:00` : s;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? 'invalid' : d.toISOString();
}

export const POST = (req: NextRequest, { params }: { params: Promise<{ id: string; qid: string }> }) => handle(req, async ({ sb, form }) => {
  const { id, qid } = await params;
  if (!UUID.test(id) || !UUID.test(qid)) return { to: '/', error: 'forbidden' };
  const listTo = `/kelas/${id}/kuis`;
  const detailTo = `${listTo}/${qid}`;
  const action = String(form.get('action') ?? 'edit');

  if (action === 'delete') {
    const { data, error } = await sb.from('quizzes').delete().eq('id', qid).eq('class_id', id).select('id');
    if (error) return explain(sb, id, fail(detailTo, error.message));
    return data?.length ? { to: listTo, ok: 'kuis_hapus' } : explain(sb, id, { to: detailTo, error: 'forbidden' });
  }

  // PDF rule 4: Manual "Tampilkan" clears visible_from and sets hidden = false
  if (action === 'show') {
    const { data, error } = await sb.from('quizzes').update({ hidden: false, visible_from: null }).eq('id', qid).eq('class_id', id).select('id');
    if (error) return explain(sb, id, fail(detailTo, error.message));
    return data?.length ? { to: detailTo, ok: 'kuis_edit' } : explain(sb, id, { to: detailTo, error: 'forbidden' });
  }

  if (action === 'hide') {
    const { data, error } = await sb.from('quizzes').update({ hidden: true }).eq('id', qid).eq('class_id', id).select('id');
    if (error) return explain(sb, id, fail(detailTo, error.message));
    return data?.length ? { to: detailTo, ok: 'kuis_edit' } : explain(sb, id, { to: detailTo, error: 'forbidden' });
  }

  const title = field(form, 'title');
  const description = String(form.get('description') ?? '').trim().slice(0, 1000) || null;
  const visibleFrom = parseOptionalDateTime(String(form.get('visible_from') ?? ''));
  const deadline = parseOptionalDateTime(String(form.get('deadline') ?? ''));
  const hidden = form.get('hidden') === 'on';

  if (!title || title.length > 150 || visibleFrom === 'invalid' || deadline === 'invalid') return bad(detailTo);
  if (visibleFrom && deadline && new Date(deadline) <= new Date(visibleFrom)) return bad(detailTo);

  const { data, error } = await sb.from('quizzes')
    .update({ title, description, visible_from: visibleFrom, deadline, hidden })
    .eq('id', qid)
    .eq('class_id', id)
    .select('id');
  if (error) return explain(sb, id, fail(detailTo, error.message));
  return data?.length ? { to: detailTo, ok: 'kuis_edit' } : explain(sb, id, { to: detailTo, error: 'forbidden' });
});
