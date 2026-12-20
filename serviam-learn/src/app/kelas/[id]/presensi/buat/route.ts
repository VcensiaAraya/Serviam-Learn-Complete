import type { NextRequest } from 'next/server';
import { bad, explain, fail, field, handle, UUID } from '@/lib/actions';

const validDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().startsWith(s);

export const POST = (req: NextRequest, { params }: { params: Promise<{ id: string }> }) => handle(req, async ({ sb, user, form }) => {
  const { id } = await params; if (!UUID.test(id)) return { to: '/', error: 'forbidden' };
  const to = `/kelas/${id}/presensi`;
  const title = field(form, 'title'), date = String(form.get('date') ?? '');
  if (!title || title.length > 120 || !validDate(date)) return bad(to);
  const { data, error } = await sb.from('attendance_sessions')
    .insert({ class_id: id, title, session_date: date, is_open: form.get('open') === 'on', created_by: user.id }).select('id');
  if (error) return explain(sb, id, fail(to, error.message));
  const sid = data?.[0]?.id as string | undefined;
  return sid ? { to: `${to}/${sid}`, ok: 'sesi' } : { to, error: 'forbidden' };
});
