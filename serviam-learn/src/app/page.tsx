import { redirect } from 'next/navigation';
import { isSupabaseConfigured } from '@/lib/env';
import { getCurrentProfile, homeFor } from '@/lib/auth';

// Middleware already redirects; this is the fallback + the "not configured yet" status page.
export const dynamic = 'force-dynamic';
export default async function Home() {
  if (isSupabaseConfigured) {
    const p = await getCurrentProfile();
    redirect(p ? homeFor(p.role) : '/login');
  }
  return (
    <main className="mx-auto max-w-xl p-8">
      <div className="rounded-card bg-white p-8 shadow-card">
        <h1 className="text-2xl font-extrabold">Serviam <span className="text-brand-green">Learn</span></h1>
        <p className="mt-6 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Supabase belum dikonfigurasi. Salin .env.example ke .env.local dan isi nilainya (lihat README).</p>
      </div>
    </main>
  );
}
