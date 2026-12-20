import type { NextRequest } from 'next/server';
import { bad, explain, fail, field, handle, UUID } from '@/lib/actions';
import { safeHttpUrl, uploadClassFile } from '@/lib/storage';

function parseDateTime(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;
  const iso = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(s) ? `${s}+07:00` : s;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export const POST = (req: NextRequest, { params }: { params: Promise<{ id: string; aid: string }> }) => handle(req, async ({ sb, form }) => {
  const { id, aid } = await params;
  if (!UUID.test(id) || !UUID.test(aid)) return { to: '/', error: 'forbidden' };
  const listTo = `/kelas/${id}/tugas`;
  const detailTo = `${listTo}/${aid}`;
  const action = String(form.get('action') ?? 'edit');

  if (action === 'delete') {
    const { data, error } = await sb.from('assignments').delete().eq('id', aid).eq('class_id', id).select('id, attachment_kind, attachment_ref');
    if (error) return explain(sb, id, fail(detailTo, error.message));
    if (!data?.length) return explain(sb, id, { to: detailTo, error: 'forbidden' });
    const row = data[0] as { attachment_kind?: string | null; attachment_ref?: string | null };
    if (row.attachment_kind === 'file' && row.attachment_ref) {
      await sb.storage.from('class-files').remove([row.attachment_ref]).catch(() => {});
    }
    return { to: listTo, ok: 'tugas_hapus' };
  }

  if (action === 'status') {
    const status = String(form.get('status') ?? '');
    if (status !== 'open' && status !== 'closed') return bad(detailTo);
    const { data, error } = await sb.from('assignments').update({ status }).eq('id', aid).eq('class_id', id).select('id');
    if (error) return explain(sb, id, fail(detailTo, error.message));
    return data?.length ? { to: detailTo, ok: 'tugas_status' } : explain(sb, id, { to: detailTo, error: 'forbidden' });
  }

  // Edit assignment metadata & optional attachment
  const title = field(form, 'title');
  const instructions = String(form.get('instructions') ?? '').trim();
  const deadline = parseDateTime(String(form.get('deadline') ?? ''));
  const maxPoints = Number(String(form.get('max_points') ?? '100').trim());
  const rawTopic = String(form.get('topic_id') ?? '').trim();
  const topicId = rawTopic ? (UUID.test(rawTopic) ? rawTopic : null) : null;

  if (!title || title.length > 150 || !instructions || instructions.length > 5000 || !deadline) return bad(detailTo);
  if (!Number.isFinite(maxPoints) || maxPoints <= 0 || maxPoints > 1000) return bad(detailTo);
  if (rawTopic && !topicId) return bad(detailTo);

  if (topicId) {
    const { data: t } = await sb.from('topics').select('id').eq('id', topicId).eq('class_id', id).maybeSingle();
    if (!t) return bad(detailTo);
  }

  const { data: cur } = await sb.from('assignments').select('attachment_kind, attachment_ref, attachment_name').eq('id', aid).eq('class_id', id).maybeSingle();
  if (!cur) return { to: detailTo, error: 'forbidden' };
  const ex = cur as { attachment_kind: 'file' | 'link' | null; attachment_ref: string | null; attachment_name: string | null };

  let attachmentKind = ex.attachment_kind;
  let attachmentRef = ex.attachment_ref;
  let attachmentName = ex.attachment_name;
  let oldFile: string | null = null;

  const clearAtt = form.get('clear_attachment') === 'on';
  const rawLink = String(form.get('link') ?? '').trim();
  const file = form.get('file');
  const hasFile = file instanceof File && file.size > 0;

  if (clearAtt) {
    if (ex.attachment_kind === 'file' && ex.attachment_ref) oldFile = ex.attachment_ref;
    attachmentKind = null; attachmentRef = null; attachmentName = null;
  } else if (hasFile) {
    const up = await uploadClassFile(sb, { classId: id, folder: 'assignments', file, mode: 'general' });
    if (!up.ok) return explain(sb, id, { to: detailTo, error: up.error });
    if (ex.attachment_kind === 'file' && ex.attachment_ref) oldFile = ex.attachment_ref;
    attachmentKind = 'file'; attachmentRef = up.path; attachmentName = up.name;
  } else if (rawLink) {
    const u = safeHttpUrl(rawLink);
    if (!u) return { to: detailTo, error: 'url_invalid' };
    if (ex.attachment_kind === 'file' && ex.attachment_ref) oldFile = ex.attachment_ref;
    attachmentKind = 'link'; attachmentRef = u;
    attachmentName = String(form.get('link_name') ?? '').trim().slice(0, 255) || null;
  }

  const { data, error } = await sb.from('assignments')
    .update({ title, instructions, deadline, max_points: maxPoints, topic_id: topicId, attachment_kind: attachmentKind, attachment_ref: attachmentRef, attachment_name: attachmentName })
    .eq('id', aid)
    .eq('class_id', id)
    .select('id');
  if (error) return explain(sb, id, fail(detailTo, error.message));
  if (!data?.length) return explain(sb, id, { to: detailTo, error: 'forbidden' });
  if (oldFile) await sb.storage.from('class-files').remove([oldFile]).catch(() => {});
  return { to: detailTo, ok: 'tugas_edit' };
});
