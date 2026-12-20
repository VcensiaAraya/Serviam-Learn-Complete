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

export const POST = (req: NextRequest, { params }: { params: Promise<{ id: string }> }) => handle(req, async ({ sb, form }) => {
  const { id } = await params;
  if (!UUID.test(id)) return { to: '/', error: 'forbidden' };
  const to = `/kelas/${id}/tugas`;

  const title = field(form, 'title');
  const instructions = String(form.get('instructions') ?? '').trim();
  const deadline = parseDateTime(String(form.get('deadline') ?? ''));
  const maxRaw = String(form.get('max_points') ?? '100').trim();
  const maxPoints = Number(maxRaw);
  const rawTopic = String(form.get('topic_id') ?? '').trim();
  const topicId = rawTopic ? (UUID.test(rawTopic) ? rawTopic : null) : null;

  if (!title || title.length > 150 || !instructions || instructions.length > 5000 || !deadline) return bad(to);
  if (!Number.isFinite(maxPoints) || maxPoints <= 0 || maxPoints > 1000) return bad(to);
  if (rawTopic && !topicId) return bad(to);

  if (topicId) {
    const { data: t } = await sb.from('topics').select('id').eq('id', topicId).eq('class_id', id).maybeSingle();
    if (!t) return bad(to);
  }

  let attachmentKind: 'file' | 'link' | null = null;
  let attachmentRef: string | null = null;
  let attachmentName: string | null = null;

  const rawLink = String(form.get('link') ?? '').trim();
  const file = form.get('file');
  const hasFile = file instanceof File && file.size > 0;
  if (hasFile && rawLink) return bad(to);

  if (hasFile) {
    const up = await uploadClassFile(sb, { classId: id, folder: 'assignments', file, mode: 'general' });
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

  const { data, error } = await sb.from('assignments')
    .insert({
      class_id: id,
      topic_id: topicId,
      title,
      instructions,
      deadline,
      max_points: maxPoints,
      status: 'open',
      attachment_kind: attachmentKind,
      attachment_ref: attachmentRef,
      attachment_name: attachmentName,
    })
    .select('id');

  if (error) return explain(sb, id, fail(to, error.message));
  const aid = (data?.[0] as { id?: string } | undefined)?.id;
  return aid ? { to: `${to}/${aid}`, ok: 'tugas_buat' } : explain(sb, id, { to, error: 'forbidden' });
});
