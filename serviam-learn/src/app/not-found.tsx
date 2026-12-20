import Link from 'next/link';
export default function NotFound() {
  return (
    <main className="mx-auto max-w-lg p-8"><div className="rounded-card bg-white p-8 text-center shadow-card">
      <div className="text-4xl" aria-hidden>🔎</div><h1 className="mt-3 text-xl font-extrabold text-navy">Halaman tidak ditemukan</h1>
      <p className="mt-2 text-sm text-navy-2/80">Halaman yang kamu cari tidak ada atau kamu tidak memiliki akses.</p>
      <Link href="/" className="mt-5 inline-block rounded-xl bg-navy px-4 py-2 font-bold text-white">Ke beranda</Link></div></main>
  );
}
