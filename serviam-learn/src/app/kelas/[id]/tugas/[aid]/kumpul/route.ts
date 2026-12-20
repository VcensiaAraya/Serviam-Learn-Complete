import type { NextRequest } from 'next/server';
import { bad, explain, fail, handle, UUID } from '@/lib/actions';
import { safeHttpUrl, uploadClassFile } from '@/lib/storage';

export const POST = (req: NextRequest, { params }: { params: Promise<{ id: string; aid: string }> }) => handle(req, async ({ sb, user, form }) => {
  const { id, aid } = await params;
  if (!UUID.test(id) || !UUID.test(aid)) return { to: '/', error: 'forbidden' };
  const to = `/kelas/${id}/tugas/${aid}`;

  // Verify assignment belongs to this class
  const { data: asg } = await sb.from('assignments').select('id, status').eq('id', aid).eq('class_id', id).maybeSingle();
  if (!asg) return { to, error: 'forbidden' };
  if ((asg as { status?: string }).status === 'closed') return { to, error: 'tugas_tutup' };

  // Check existing submission (so we know whether it's insert or update and can clean up replaced file)
  const { data: existing } = await sb.from('submissions')
    .select('id, content_kind, content, graded_at')
    .eq('assignment_id', aid)
    .eq('student_id', user.id)
    .maybeSingle();
  const ex = existing as { id: string; content_kind: 'file' | 'link'; content: string; graded_at: string | null } | null;
  if (ex?.graded_at) return { to, error: 'locked' };

  const kind = String(form.get('content_kind') ?? 'file') === 'link' ? 'link' : 'file';
  let content = '';
  let fileName: string | null = null;
  let fileSizeBytes: number | null = null;

  if (kind === 'file') {
    const file = form.get('file');
    if (!(file instanceof File) || file.size <= 0) return bad(to);
    const up = await uploadClassFile(sb, { classId: id, folder: `submissions/${user.id}`, file, mode: 'general' });
    if (!up.ok) return explain(sb, id, { to, error: up.error });
    content = up.path;
    fileName = up.name;
    fileSizeBytes = up.size;
  } else {
    const u = safeHttpUrl(String(form.get('link') ?? ''));
    if (!u) return { to, error: 'url_invalid' };
    content = u;
  }

  let error: { message: string } | null = null;
  let savedCount = 0;

  if (ex) {
    const res = await sb.from('submissions')
      .update({ content_kind: kind, content, file_name: fileName, file_size_bytes: fileSizeBytes })
      .eq('id', ex.id)
      .select('id');
    error = res.error;
    savedCount = res.data?.length ?? 0;
  } else {
    const res = await sb.from('submissions')
      .insert({ assignment_id: aid, student_id: user.id, content_kind: kind, content, file_name: fileName, file_size_bytes: fileSizeBytes })
      .select('id');
    error = res.error;
    savedCount = res.data?.length ?? 0;
  }

  if (error) {
    if (kind === 'file') await sb.storage.from('class-files').remove([content]).catch(() => {});
    return explain(sb, id, fail(to, error.message));
  }
  if (!savedCount) {
    if (kind === 'file') await sb.storage.from('class-files').remove([content]).catch(() => {});
    return explain(sb, id, { to, error: 'forbidden' });
  }

  // Clean up old replaced submission file after DB update succeeds
  if (ex && ex.content_kind === 'file' && ex.content && ex.content !== content) {
    await sb.storage.from('class-files').remove([ex.content]).catch(() => {});
  }

  return { to, ok: 'kumpul' };
});
