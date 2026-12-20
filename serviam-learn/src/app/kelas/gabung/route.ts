import type { NextRequest } from 'next/server';
import { fail, handle, UUID } from '@/lib/actions';

export const POST = (req: NextRequest) => handle(req, async ({ sb, form }) => {
  const code = String(form.get('code') ?? '').trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(code)) return { to: '/siswa', error: 'notfound' };
  const { data, error } = await sb.rpc('join_class', { p_code: code });
  if (error) return fail('/siswa', error.message);
  return typeof data === 'string' && UUID.test(data) ? { to: `/kelas/${data}/forum`, ok: 'gabung' } : { to: '/siswa', error: 'failed' };
});
