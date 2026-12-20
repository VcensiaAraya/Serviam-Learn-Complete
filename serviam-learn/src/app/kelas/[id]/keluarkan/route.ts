import type { NextRequest } from 'next/server';
import { explain, fail, handle, UUID } from '@/lib/actions';

export const POST = (req: NextRequest, { params }: { params: Promise<{ id: string }> }) => handle(req, async ({ sb, form }) => {
  const { id } = await params; if (!UUID.test(id)) return { to: '/', error: 'forbidden' };
  const to = `/kelas/${id}/anggota`; const sid = String(form.get('student_id') ?? '');
  if (!UUID.test(sid)) return { to, error: 'invalid' };
  // soft removal: active=false (row and the student's data are kept). RLS + trigger: owner teacher only, remove-only.
  const { data, error } = await sb.from('class_members').update({ active: false }).eq('class_id', id).eq('student_id', sid).eq('active', true).select('id');
  if (error) return explain(sb, id, fail(to, error.message));
  return data?.length ? { to, ok: 'keluar' } : explain(sb, id, { to, error: 'forbidden' });
});
