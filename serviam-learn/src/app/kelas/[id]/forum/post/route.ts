import type { NextRequest } from 'next/server';
import { bad, explain, fail, handle, UUID } from '@/lib/actions';
import { safeHttpUrl, uploadClassFile } from '@/lib/storage';

export const POST = (req: NextRequest, { params }: { params: Promise<{ id: string }> }) => handle(req, async ({ sb, user, form }) => {
  const { id } = await params;
  if (!UUID.test(id)) return { to: '/', error: 'forbidden' };
  const to = `/kelas/${id}/forum`;

  const body = String(form.get('body') ?? '').trim();
  if (!body || body.length > 5000) return bad(to);

  const rawType = String(form.get('post_type') ?? 'announcement');
  const postType: 'announcement' | 'discussion' = rawType === 'discussion' ? 'discussion' : 'announcement';

  // Attachment (optional: file or link)
  let attachmentKind: 'file' | 'link' | null = null;
  let attachmentRef: string | null = null;
  let attachmentName: string | null = null;

  const rawLink = String(form.get('link') ?? '').trim();
  const file = form.get('file');
  const hasFile = file instanceof File && file.size > 0;

  if (hasFile && rawLink) return bad(to);

  if (hasFile) {
    // Only class teachers may upload forum files (enforced by storage RLS too)
    const up = await uploadClassFile(sb, { classId: id, folder: 'forum', file, mode: 'general' });
    if (!up.ok) return explain(sb, id, { to, error: up.error });
    attachmentKind = 'file';
    attachmentRef = up.path;
    attachmentName = up.name;
  } else if (rawLink) {
    const u = safeHttpUrl(rawLink);
    if (!u) return { to, error: 'url_invalid' };
    attachmentKind = 'link';
    attachmentRef = u;
    attachmentName = String(form.get('link_name') ?? '').trim().slice(0, 255) || null;
  }

  const { data, error } = await sb.from('announcements')
    .insert({
      class_id: id,
      author_id: user.id,
      post_type: postType,
      body,
      attachment_kind: attachmentKind,
      attachment_ref: attachmentRef,
      attachment_name: attachmentName,
    })
    .select('id');

  if (error) return explain(sb, id, fail(to, error.message));
  return data?.length ? { to, ok: 'post' } : { to, error: 'forbidden' };
});
