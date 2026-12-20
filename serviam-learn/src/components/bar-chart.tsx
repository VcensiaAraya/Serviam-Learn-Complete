// Server-rendered SVG bar chart (0–100 %). Data comes from the database; no hard-coded values.
export default function BarChart({ data, label }: { data: { label: string; value: number | null }[]; label: string }) {
  const W = 560, H = 190, pad = { l: 34, r: 8, t: 10, b: 38 }, iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;
  const bw = Math.min(46, iw / Math.max(1, data.length) - 8);
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`${label}: ${data.map((d) => `${d.label} ${d.value ?? 0}%`).join(', ')}`}>
        {[0, 50, 100].map((g) => { const y = pad.t + ih - (ih * g) / 100;
          return <g key={g}><line x1={pad.l} x2={W - pad.r} y1={y} y2={y} stroke="#e3f2fd" /><text x={pad.l - 6} y={y + 4} textAnchor="end" fontSize="10" fill="#143b84">{g}%</text></g>; })}
        {data.map((d, i) => { const step = iw / data.length, x = pad.l + step * i + (step - bw) / 2, h = (ih * (d.value ?? 0)) / 100;
          return (<g key={i}><rect x={x} y={pad.t + ih - h} width={bw} height={Math.max(h, 1)} rx="6" fill="#19a862" />
            <text x={x + bw / 2} y={pad.t + ih - h - 4} textAnchor="middle" fontSize="10" fontWeight="700" fill="#0b2559">{d.value === null ? '—' : `${d.value}%`}</text>
            <text x={x + bw / 2} y={H - 18} textAnchor="middle" fontSize="10" fill="#143b84">{d.label}</text></g>); })}
      </svg>
    </figure>
  );
}
