import { useId } from "react";

/** Smooth neon sparkline (Catmull-Rom → Bézier) with a soft area fill. */
export function Sparkline({ data, color, w = 120, h = 52 }: { data: number[]; color: string; w?: number; h?: number }) {
  const id = useId().replace(/:/g, "");
  if (data.length < 2) return <div style={{ width: w, height: h }} aria-hidden="true" />;
  const pts = data;
  const min = Math.min(...pts), max = Math.max(...pts), span = max - min || 1;
  const pad = 5;
  const flat = max === min;
  const xy = pts.map((v, i) => [pad + (i * (w - pad * 2)) / (pts.length - 1), flat ? h / 2 : h - pad - ((v - min) / span) * (h - pad * 2)] as const);
  const d = xy.reduce((acc, [x, y], i, a) => {
    if (i === 0) return `M${x.toFixed(1)} ${y.toFixed(1)}`;
    const [x0, y0] = a[i - 2] ?? a[i - 1], [x1, y1] = a[i - 1], [x3, y3] = a[i + 1] ?? [x, y];
    const c1x = x1 + (x - x0) / 6, c1y = y1 + (y - y0) / 6, c2x = x - (x3 - x1) / 6, c2y = y - (y3 - y1) / 6;
    return `${acc} C${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`;
  }, "");
  const last = xy[xy.length - 1];
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} className="overflow-visible" aria-hidden="true">
      <defs>
        <linearGradient id={`a${id}`} x1="0" y1="0" x2="0" y2="1"><stop stopColor={color} stopOpacity=".35" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient>
        <filter id={`g${id}`} x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="2.2" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
      </defs>
      <path d={`${d} L${last[0]} ${h} L${xy[0][0]} ${h} Z`} fill={`url(#a${id})`} />
      <path d={d} fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" filter={`url(#g${id})`} className="spark-line" pathLength={400} style={{ "--len": 400 } as React.CSSProperties} />
    </svg>
  );
}
