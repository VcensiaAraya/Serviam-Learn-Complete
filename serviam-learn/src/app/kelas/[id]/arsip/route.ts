import type { NextRequest } from 'next/server';
import { fail, handle, UUID } from '@/lib/actions';

export const POST = (req: NextRequest, { params }: { params: Promise<{ id: string }> }) => handle(req, async ({ sb, form }) => {
  const { id } = await params; if (!UUID.test(id)) return { to: '/', error: 'forbidden' };
  const to = `/kelas/${id}/pengaturan`;
  const archived = form.get('archived') === 'true';
  const { data, error } = await sb.from('classes').update({ archived }).eq('id', id).select('id');
  if (error) return fail(to, error.message);
  return data?.length ? { to, ok: archived ? 'diarsipkan' : 'diaktifkan' } : { to, error: 'forbidden' };
});
