export default function Loading() {
  return (
    <div className="p-6 sm:p-10" role="status" aria-label="Memuat">
      <div className="mx-auto max-w-6xl animate-pulse space-y-4">
        <div className="h-28 rounded-card bg-sky-light" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="h-20 rounded-card bg-sky-light/70" />)}</div>
        <div className="h-64 rounded-card bg-sky-light/60" />
      </div>
    </div>
  );
}
