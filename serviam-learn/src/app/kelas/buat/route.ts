import type { NextRequest } from 'next/server';
import { bad, fail, field, handle } from '@/lib/actions';

export const POST = (req: NextRequest) => handle(req, async ({ sb, form }) => {
  const name = field(form, 'name'), subject = field(form, 'subject'), description = String(form.get('description') ?? '').trim();
  if (!name || name.length > 100 || !subject || subject.length > 100 || description.length > 1000) return bad('/guru');
  const { data, error } = await sb.rpc('create_class', { p_name: name, p_subject: subject, p_description: description || null });
  if (error) return fail('/guru', error.message);
  const id = (data as { id: string }[] | null)?.[0]?.id;
  return id ? { to: `/kelas/${id}/pengaturan`, ok: 'dibuat' } : { to: '/guru', error: 'failed' };
});
