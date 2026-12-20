import type { NextRequest } from 'next/server';
import { bad, explain, fail, field, handle, UUID } from '@/lib/actions';

export const POST = (req: NextRequest, { params }: { params: Promise<{ id: string }> }) => handle(req, async ({ sb, form }) => {
  const { id } = await params;
  if (!UUID.test(id)) return { to: '/', error: 'forbidden' };
  const to = `/kelas/${id}/materi`;
  const action = String(form.get('action') ?? 'create');

  if (action === 'create') {
    const name = field(form, 'name');
    if (!name || name.length > 120) return bad(to);
    const { data: existing } = await sb.from('topics').select('position').eq('class_id', id).order('position', { ascending: false }).limit(1);
    const nextPos = ((existing?.[0] as { position?: number } | undefined)?.position ?? 0) + 1;
    const { data, error } = await sb.from('topics').insert({ class_id: id, name, position: nextPos }).select('id');
    if (error) return explain(sb, id, fail(to, error.message));
    return data?.length ? { to, ok: 'topik_buat' } : explain(sb, id, { to, error: 'forbidden' });
  }

  const tid = String(form.get('topic_id') ?? '');
  if (!UUID.test(tid)) return bad(to);

  if (action === 'edit') {
    const name = field(form, 'name');
    if (!name || name.length > 120) return bad(to);
    const { data, error } = await sb.from('topics').update({ name }).eq('id', tid).eq('class_id', id).select('id');
    if (error) return explain(sb, id, fail(to, error.message));
    return data?.length ? { to, ok: 'topik_edit' } : explain(sb, id, { to, error: 'forbidden' });
  }

  if (action === 'delete') {
    const { data: mats } = await sb.from('materials').select('kind, content').eq('topic_id', tid);
    const { data, error } = await sb.from('topics').delete().eq('id', tid).eq('class_id', id).select('id');
    if (error) return explain(sb, id, fail(to, error.message));
    if (!data?.length) return explain(sb, id, { to, error: 'forbidden' });
    const paths = ((mats ?? []) as { kind: string; content: string }[]).filter((m) => m.kind === 'file').map((m) => m.content);
    if (paths.length) await sb.storage.from('class-files').remove(paths).catch(() => {});
    return { to, ok: 'topik_hapus' };
  }

  return bad(to);
});
