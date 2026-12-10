/** Speed-lines mark used next to the wordmark. */
export function LogoMark({ className = "h-6 w-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 54 30" fill="none" className={className} aria-hidden="true">
      <defs><linearGradient id="lm" x1="0" y1="0" x2="54" y2="0" gradientUnits="userSpaceOnUse"><stop stopColor="#5cc9d6" stopOpacity=".3" /><stop offset="1" stopColor="#0d8a99" /></linearGradient></defs>
      <path d="M6 6h38c5 0 8 2 8 5s-3 5-8 5H14M2 15h40M8 24h32c4 0 6-1.6 6-4" stroke="url(#lm)" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ size = "md" }: { size?: "md" | "lg"; dark?: boolean }) {
  return (
    <div dir="ltr" className="flex items-center gap-1.5 select-none">
      <span className={`font-black italic tracking-tight text-slate-900 ${size === "lg" ? "text-4xl" : "text-[26px]"}`} style={{ textShadow: "none" }}>RailHunter</span>
      <LogoMark />
    </div>
  );
}
