import { Alert } from '@/components/ui';
import { isSupabaseConfigured } from '@/lib/env';

const ERRORS: Record<string, string> = {
  salah: 'Email atau password salah',
  kosong: 'Email dan password wajib diisi',
  layanan: 'Layanan sedang tidak tersedia. Coba lagi sebentar lagi.',
  profil: 'Akun ini belum memiliki profil. Hubungi administrator.',
};

export const metadata = { title: 'Masuk — Serviam Learn' };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; info?: string }> }) {
  const { error, info } = await searchParams;
  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <section className="relative hidden overflow-hidden bg-gradient-to-br from-navy via-navy to-navy-2 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-sky/20 blur-3xl" aria-hidden />
        <div className="absolute -bottom-32 -left-16 h-96 w-96 rounded-full bg-brand-green/20 blur-3xl" aria-hidden />
        <div className="relative flex items-center gap-3"><span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 text-2xl" aria-hidden>🎓</span>
          <span className="text-2xl font-extrabold">Serviam <span className="text-brand-green">Learn</span></span></div>
        <div className="relative max-w-md">
          <p className="text-sm font-bold uppercase tracking-widest text-sky">Karya Ilmiah</p>
          <h1 className="mt-3 text-4xl font-extrabold leading-tight">Belajar, berlatih, dan berkarya dalam satu ruang kelas.</h1>
          <p className="mt-4 text-white/75">Masuk untuk melanjutkan belajarmu atau memantau perkembangan kelasmu.</p>
        </div>
        <p className="relative text-xs text-white/50">Serviam Learn</p>
      </section>

      <section className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-3 lg:hidden"><span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-navy text-xl" aria-hidden>🎓</span>
            <span className="text-2xl font-extrabold text-navy">Serviam <span className="text-brand-green">Learn</span></span></div>
          <h2 className="text-3xl font-extrabold text-navy">Masuk</h2>
          <p className="mt-1 text-navy-2/80">Gunakan email dan password akunmu.</p>

          <div className="mt-6 space-y-3">
            {error && <Alert kind="error">{ERRORS[error] ?? ERRORS.salah}</Alert>}
            {info === 'keluar' && <Alert kind="ok">Kamu sudah keluar.</Alert>}
            {!isSupabaseConfigured && <Alert kind="info">Supabase belum dikonfigurasi (lihat README).</Alert>}
          </div>

          <form method="post" action="/auth/login" className="mt-6 space-y-5">
            <label className="block">
              <span className="mb-1 block text-sm font-semibold text-navy">Email</span>
              <input name="email" type="email" required autoComplete="username" autoFocus maxLength={254} placeholder="nama@email.com"
                className="w-full rounded-xl border border-navy/15 bg-white px-4 py-3 text-navy outline-none transition focus:border-navy-2 focus:ring-4 focus:ring-sky/30" />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-semibold text-navy">Password</span>
              <input name="password" type="password" required autoComplete="current-password" maxLength={200}
                className="w-full rounded-xl border border-navy/15 bg-white px-4 py-3 text-navy outline-none transition focus:border-navy-2 focus:ring-4 focus:ring-sky/30" />
            </label>
            <button type="submit" className="w-full rounded-xl bg-brand-green px-4 py-3 font-bold text-white shadow transition hover:brightness-110 focus:outline-none focus:ring-4 focus:ring-brand-green/30">Masuk</button>
          </form>
          <p className="mt-6 text-center text-sm text-navy-2/70">Belum punya akun? Akun dibuat oleh pengelola kelas.</p>
        </div>
      </section>
    </main>
  );
}
