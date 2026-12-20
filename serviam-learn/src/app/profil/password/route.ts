import type { NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { forbidden, go, sameOrigin } from '@/lib/http';

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return forbidden();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || !user.email) return go(req, '/login');
  const f = await req.formData();
  const current = String(f.get('current') ?? ''), next = String(f.get('next') ?? ''), confirm = String(f.get('confirm') ?? '');
  if (next.length < 8 || next.length > 72) return go(req, '/profil?error=pendek');
  if (next !== confirm) return go(req, '/profil?error=beda');
  if (next === current) return go(req, '/profil?error=sama');
  // re-authenticate with the current password before changing it
  const check = await supabase.auth.signInWithPassword({ email: user.email, password: current });
  if (check.error) return go(req, '/profil?error=lama');
  const { error } = await supabase.auth.updateUser({ password: next });
  if (error) return go(req, '/profil?error=gagal');
  return go(req, '/profil?ok=password');
}
