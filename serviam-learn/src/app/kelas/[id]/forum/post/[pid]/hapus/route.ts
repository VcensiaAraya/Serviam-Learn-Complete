import type { NextRequest } from 'next/server';
import { explain, fail, handle, UUID } from '@/lib/actions';

export const POST = (req: NextRequest, { params }: { params: Promise<{ id: string; pid: string }> }) => handle(req, async ({ sb }) => {
  const { id, pid } = await params;
  if (!UUID.test(id) || !UUID.test(pid)) return { to: '/', error: 'forbidden' };
  const to = `/kelas/${id}/forum`;

  const { data, error } = await sb.from('announcements').delete().eq('id', pid).eq('class_id', id).select('id, attachment_kind, attachment_ref');
  if (error) return explain(sb, id, fail(to, error.message));
  if (!data?.length) return explain(sb, id, { to, error: 'forbidden' });

  const row = data[0] as { attachment_kind?: string | null; attachment_ref?: string | null };
  if (row.attachment_kind === 'file' && row.attachment_ref) {
    await sb.storage.from('class-files').remove([row.attachment_ref]).catch(() => {});
  }
  return { to, ok: 'post_hapus' };
});
