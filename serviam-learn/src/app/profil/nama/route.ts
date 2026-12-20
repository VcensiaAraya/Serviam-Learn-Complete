import type { NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { forbidden, go, sameOrigin } from '@/lib/http';

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return forbidden();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return go(req, '/login');
  const name = String((await req.formData()).get('full_name') ?? '').replace(/\s+/g, ' ').trim();
  if (name.length < 2 || name.length > 80) return go(req, '/profil?error=nama');
  const { data, error } = await supabase.from('profiles').update({ full_name: name }).eq('id', user.id).select('id');
  if (error || !data?.length) return go(req, '/profil?error=gagal');
  return go(req, '/profil?ok=nama');
}
