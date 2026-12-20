import type { NextRequest } from 'next/server';
import { explain, fail, handle, UUID } from '@/lib/actions';

export const POST = (req: NextRequest, { params }: { params: Promise<{ id: string; cid: string }> }) => handle(req, async ({ sb }) => {
  const { id, cid } = await params;
  if (!UUID.test(id) || !UUID.test(cid)) return { to: '/', error: 'forbidden' };
  const to = `/kelas/${id}/forum`;

  // Verify comment belongs to an announcement in this class
  const { data: com } = await sb.from('comments').select('id, announcement_id').eq('id', cid).maybeSingle();
  if (!com) return { to, error: 'forbidden' };
  const { data: post } = await sb.from('announcements').select('id').eq('id', (com as { announcement_id: string }).announcement_id).eq('class_id', id).maybeSingle();
  if (!post) return { to, error: 'forbidden' };

  const { data, error } = await sb.from('comments').delete().eq('id', cid).select('id');
  if (error) return explain(sb, id, fail(to, error.message));
  return data?.length ? { to, ok: 'komentar_hapus' } : explain(sb, id, { to, error: 'forbidden' });
});
