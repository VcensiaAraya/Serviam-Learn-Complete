import type { NextRequest } from 'next/server';
import { bad, explain, fail, handle, UUID } from '@/lib/actions';

export const POST = (req: NextRequest, { params }: { params: Promise<{ id: string; pid: string }> }) => handle(req, async ({ sb, user, form }) => {
  const { id, pid } = await params;
  if (!UUID.test(id) || !UUID.test(pid)) return { to: '/', error: 'forbidden' };
  const to = `/kelas/${id}/forum`;

  const body = String(form.get('body') ?? '').trim();
  if (!body || body.length > 2000) return bad(to);

  // Verify announcement belongs to this class
  const { data: post } = await sb.from('announcements').select('id').eq('id', pid).eq('class_id', id).maybeSingle();
  if (!post) return { to, error: 'forbidden' };

  const { data, error } = await sb.from('comments')
    .insert({ announcement_id: pid, author_id: user.id, body })
    .select('id');
  if (error) return explain(sb, id, fail(to, error.message));
  return data?.length ? { to, ok: 'komentar' } : { to, error: 'forbidden' };
});
