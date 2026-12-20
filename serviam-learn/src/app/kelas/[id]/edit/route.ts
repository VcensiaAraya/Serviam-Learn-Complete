import type { NextRequest } from 'next/server';
import { bad, explain, fail, field, handle, UUID } from '@/lib/actions';

export const POST = (req: NextRequest, { params }: { params: Promise<{ id: string }> }) => handle(req, async ({ sb, form }) => {
  const { id } = await params; if (!UUID.test(id)) return { to: '/', error: 'forbidden' };
  const to = `/kelas/${id}/pengaturan`;
  const name = field(form, 'name'), subject = field(form, 'subject'), description = String(form.get('description') ?? '').trim();
  if (!name || name.length > 100 || !subject || subject.length > 100 || description.length > 1000) return bad(to);
  const { data, error } = await sb.from('classes').update({ name, subject, description: description || null }).eq('id', id).select('id');
  if (error) return explain(sb, id, fail(to, error.message));
  return data?.length ? { to, ok: 'diperbarui' } : explain(sb, id, { to, error: 'forbidden' });
});
