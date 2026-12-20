export default function AnalyticsLoading() {
  return (
    <div className="space-y-4 p-6">
      <div className="h-10 w-64 animate-pulse rounded-xl bg-sky-light" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => <div key={i} className="h-24 animate-pulse rounded-card bg-white shadow-card" />)}
      </div>
      <div className="h-72 animate-pulse rounded-card bg-white shadow-card" />
    </div>
  );
}
