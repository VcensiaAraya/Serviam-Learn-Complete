import type { NextRequest } from 'next/server';
import { bad, explain, fail, field, handle, UUID } from '@/lib/actions';
import { safeHttpUrl, uploadClassFile } from '@/lib/storage';

export const POST = (req: NextRequest, { params }: { params: Promise<{ id: string }> }) => handle(req, async ({ sb, form }) => {
  const { id } = await params;
  if (!UUID.test(id)) return { to: '/', error: 'forbidden' };
  const to = `/kelas/${id}/materi`;
  const action = String(form.get('action') ?? 'create');

  if (action === 'delete') {
    const mid = String(form.get('material_id') ?? '');
    if (!UUID.test(mid)) return bad(to);
    const { data: m } = await sb.from('materials').select('id, topic_id, kind, content').eq('id', mid).maybeSingle();
    if (!m) return { to, error: 'forbidden' };
    const { data: t } = await sb.from('topics').select('id').eq('id', (m as { topic_id: string }).topic_id).eq('class_id', id).maybeSingle();
    if (!t) return { to, error: 'forbidden' };

    const { data, error } = await sb.from('materials').delete().eq('id', mid).select('id');
    if (error) return explain(sb, id, fail(to, error.message));
    if (!data?.length) return explain(sb, id, { to, error: 'forbidden' });
    const row = m as { kind: string; content: string };
    if (row.kind === 'file' && row.content) {
      await sb.storage.from('class-files').remove([row.content]).catch(() => {});
    }
    return { to, ok: 'materi_hapus' };
  }

  const topicId = String(form.get('topic_id') ?? '');
  const title = field(form, 'title');
  const description = String(form.get('description') ?? '').trim().slice(0, 1000) || null;
  if (!UUID.test(topicId) || !title || title.length > 150) return bad(to);

  // Verify topic belongs to this class
  const { data: topic } = await sb.from('topics').select('id').eq('id', topicId).eq('class_id', id).maybeSingle();
  if (!topic) return { to, error: 'forbidden' };

  const kind = String(form.get('kind') ?? 'link') === 'file' ? 'file' : 'link';

  if (action === 'create') {
    if (kind === 'file') {
      const file = form.get('file');
      if (!(file instanceof File) || file.size <= 0) return bad(to);
      const up = await uploadClassFile(sb, { classId: id, folder: 'materials', file, mode: 'material' });
      if (!up.ok) return explain(sb, id, { to, error: up.error });
      const { data, error } = await sb.from('materials')
        .insert({ topic_id: topicId, title, description, kind: 'file', content: up.path, file_name: up.name, file_size_bytes: up.size })
        .select('id');
      if (error) return explain(sb, id, fail(to, error.message));
      return data?.length ? { to, ok: 'materi_buat' } : explain(sb, id, { to, error: 'forbidden' });
    }
    const url = safeHttpUrl(String(form.get('url') ?? ''));
    if (!url) return { to, error: 'url_invalid' };
    const { data, error } = await sb.from('materials')
      .insert({ topic_id: topicId, title, description, kind: 'link', content: url, file_name: null, file_size_bytes: null })
      .select('id');
    if (error) return explain(sb, id, fail(to, error.message));
    return data?.length ? { to, ok: 'materi_buat' } : explain(sb, id, { to, error: 'forbidden' });
  }

  if (action === 'edit') {
    const mid = String(form.get('material_id') ?? '');
    if (!UUID.test(mid)) return bad(to);
    const { data: existing } = await sb.from('materials').select('id, topic_id, kind, content, file_name, file_size_bytes').eq('id', mid).maybeSingle();
    if (!existing) return { to, error: 'forbidden' };
    const ex = existing as { topic_id: string; kind: 'file' | 'link'; content: string; file_name: string | null; file_size_bytes: number | null };
    const { data: oldTopic } = await sb.from('topics').select('id').eq('id', ex.topic_id).eq('class_id', id).maybeSingle();
    if (!oldTopic) return { to, error: 'forbidden' };

    let nextKind: 'file' | 'link' = kind;
    let nextContent = ex.content;
    let nextName = ex.file_name;
    let nextSize = ex.file_size_bytes;
    let oldPathToDelete: string | null = null;

    if (kind === 'file') {
      const file = form.get('file');
      if (file instanceof File && file.size > 0) {
        const up = await uploadClassFile(sb, { classId: id, folder: 'materials', file, mode: 'material' });
        if (!up.ok) return explain(sb, id, { to, error: up.error });
        if (ex.kind === 'file') oldPathToDelete = ex.content;
        nextKind = 'file';
        nextContent = up.path;
        nextName = up.name;
        nextSize = up.size;
      } else if (ex.kind !== 'file') {
        return bad(to);
      }
    } else {
      const url = safeHttpUrl(String(form.get('url') ?? ''));
      if (!url) return { to, error: 'url_invalid' };
      if (ex.kind === 'file') oldPathToDelete = ex.content;
      nextKind = 'link';
      nextContent = url;
      nextName = null;
      nextSize = null;
    }

    const { data, error } = await sb.from('materials')
      .update({ topic_id: topicId, title, description, kind: nextKind, content: nextContent, file_name: nextName, file_size_bytes: nextSize })
      .eq('id', mid)
      .select('id');
    if (error) return explain(sb, id, fail(to, error.message));
    if (!data?.length) return explain(sb, id, { to, error: 'forbidden' });
    if (oldPathToDelete) await sb.storage.from('class-files').remove([oldPathToDelete]).catch(() => {});
    return { to, ok: 'materi_edit' };
  }

  return bad(to);
});
