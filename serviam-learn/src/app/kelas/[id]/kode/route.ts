import type { NextRequest } from 'next/server';
import { explain, fail, handle, UUID } from '@/lib/actions';

export const POST = (req: NextRequest, { params }: { params: Promise<{ id: string }> }) => handle(req, async ({ sb }) => {
  const { id } = await params; if (!UUID.test(id)) return { to: '/', error: 'forbidden' };
  const to = `/kelas/${id}/pengaturan`;
  const { error } = await sb.rpc('regenerate_class_code', { cid: id });
  return error ? explain(sb, id, fail(to, error.message)) : { to, ok: 'kode' };
});
