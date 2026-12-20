import type { NextRequest } from 'next/server';
import { bad, explain, fail, field, handle, UUID } from '@/lib/actions';

function parseOptionalDateTime(raw: string): string | null | 'invalid' {
  const s = raw.trim();
  if (!s) return null;
  const iso = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(s) ? `${s}+07:00` : s;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? 'invalid' : d.toISOString();
}

export const POST = (req: NextRequest, { params }: { params: Promise<{ id: string }> }) => handle(req, async ({ sb, form }) => {
  const { id } = await params;
  if (!UUID.test(id)) return { to: '/', error: 'forbidden' };
  const to = `/kelas/${id}/kuis`;

  const title = field(form, 'title');
  const description = String(form.get('description') ?? '').trim().slice(0, 1000) || null;
  const visibleFrom = parseOptionalDateTime(String(form.get('visible_from') ?? ''));
  const deadline = parseOptionalDateTime(String(form.get('deadline') ?? ''));
  const hidden = form.get('hidden') === 'on';

  if (!title || title.length > 150 || visibleFrom === 'invalid' || deadline === 'invalid') return bad(to);
  if (visibleFrom && deadline && new Date(deadline) <= new Date(visibleFrom)) return bad(to);

  const { data, error } = await sb.from('quizzes')
    .insert({ class_id: id, title, description, visible_from: visibleFrom, deadline, hidden })
    .select('id');
  if (error) return explain(sb, id, fail(to, error.message));
  const qid = (data?.[0] as { id?: string } | undefined)?.id;
  return qid ? { to: `${to}/${qid}`, ok: 'kuis_buat' } : explain(sb, id, { to, error: 'forbidden' });
});
