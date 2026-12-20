import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export type Role = 'teacher' | 'student';
export type Profile = { id: string; full_name: string; email: string; role: Role };

export const homeFor = (role: Role) => (role === 'teacher' ? '/guru' : '/siswa');

/** Current signed-in profile (validated with the Auth server) or null. RLS applies: a user only ever reads their own row here. */
export async function getCurrentProfile(): Promise<Profile | null> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from('profiles').select('id, full_name, email, role').eq('id', user.id).maybeSingle();
  return (data as Profile | null) ?? null;
}

/** Server-side guard used by every protected page (defence in depth on top of middleware). */
export async function requireProfile(role?: Role): Promise<Profile> {
  const profile = await getCurrentProfile();
  if (!profile) redirect('/login');
  if (role && profile.role !== role) redirect(homeFor(profile.role));
  return profile;
}
