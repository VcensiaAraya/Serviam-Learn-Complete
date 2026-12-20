'use client';
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto max-w-lg p-8"><div className="rounded-card bg-white p-8 text-center shadow-card">
      <div className="text-4xl" aria-hidden>⚠️</div><h1 className="mt-3 text-xl font-extrabold text-navy">Data belum bisa dimuat</h1>
      <p className="mt-2 text-sm text-navy-2/80">Terjadi gangguan saat mengambil data. Periksa koneksi, lalu coba lagi.</p>
      <div className="mt-5 flex justify-center gap-3"><button onClick={reset} className="rounded-xl bg-navy px-4 py-2 font-bold text-white">Coba lagi</button>
        <form method="post" action="/auth/logout"><button className="rounded-xl bg-sky-light px-4 py-2 font-bold text-navy">Keluar</button></form></div>
    </div></main>
  );
}
