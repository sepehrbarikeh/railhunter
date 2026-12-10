
export function TrainIllustration() {
  return (
    <svg
      viewBox="0 0 520 260"
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      role="img"
      aria-label="قطار سریع‌السیر مدرن RailHunter"
      className="float mx-auto block h-auto w-full max-w-lg overflow-visible"
    >
      <defs>
        <linearGradient id="train-body" x1="90" y1="60" x2="390" y2="190" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset=".38" stopColor="#E2E8F0" />
          <stop offset=".72" stopColor="#CBD5E1" />
          <stop offset="1" stopColor="#94A3B8" />
        </linearGradient>

        <linearGradient id="train-front" x1="330" y1="70" x2="460" y2="175" gradientUnits="userSpaceOnUse">
          <stop stopColor="#F8FAFC" />
          <stop offset=".55" stopColor="#CBD5E1" />
          <stop offset="1" stopColor="#64748B" />
        </linearGradient>

        <linearGradient id="train-glass" x1="150" y1="78" x2="350" y2="125" gradientUnits="userSpaceOnUse">
          <stop stopColor="#334155" />
          <stop offset=".4" stopColor="#0F172A" />
          <stop offset=".75" stopColor="#1E293B" />
          <stop offset="1" stopColor="#475569" />
        </linearGradient>

        <linearGradient id="train-gold" x1="70" y1="155" x2="450" y2="155" gradientUnits="userSpaceOnUse">
          <stop stopColor="#B45309" />
          <stop offset=".25" stopColor="#FDE68A" />
          <stop offset=".55" stopColor="#FBBF24" />
          <stop offset="1" stopColor="#D97706" />
        </linearGradient>

        <linearGradient id="train-underbody" x1="100" y1="175" x2="400" y2="210" gradientUnits="userSpaceOnUse">
          <stop stopColor="#334155" />
          <stop offset=".5" stopColor="#0F172A" />
          <stop offset="1" stopColor="#475569" />
        </linearGradient>

        <linearGradient id="train-wheel" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#64748B" />
          <stop offset=".45" stopColor="#0F172A" />
          <stop offset="1" stopColor="#475569" />
        </linearGradient>

        <radialGradient id="train-light">
          <stop stopColor="#FEF3C7" />
          <stop offset=".35" stopColor="#FBBF24" />
          <stop offset="1" stopColor="#F59E0B" stopOpacity="0" />
        </radialGradient>

        <linearGradient id="train-reflection" x1="120" y1="60" x2="290" y2="145" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" stopOpacity=".8" />
          <stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>

        <filter id="train-shadow" x="20" y="20" width="480" height="230" filterUnits="userSpaceOnUse">
          <feGaussianBlur stdDeviation="9" />
        </filter>

        <filter id="train-glow" x="390" y="120" width="100" height="80" filterUnits="userSpaceOnUse">
          <feGaussianBlur stdDeviation="8" />
        </filter>

        <clipPath id="train-window-clip">
          <path d="M105 88 Q111 77 130 77 H337 Q365 79 390 119 H105 Z" />
        </clipPath>
      </defs>

      {/* Ambient shadow */}
      <ellipse
        cx="265"
        cy="215"
        rx="190"
        ry="15"
        fill="#020617"
        fillOpacity=".65"
        filter="url(#train-shadow)"
      />

      {/* Rail */}
      <path
        d="M45 220 H480"
        stroke="#64748B"
        strokeWidth="3"
        strokeLinecap="round"
        strokeOpacity=".65"
      />
      <path
        d="M58 227 H465"
        stroke="#334155"
        strokeWidth="2"
        strokeDasharray="3 12"
        strokeLinecap="round"
      />

      {/* Rail sleepers */}
      {Array.from({ length: 15 }, (_, i) => (
        <path
          key={i}
          d={`M${65 + i * 27} 220 l-5 8`}
          stroke="#475569"
          strokeWidth="3"
          strokeLinecap="round"
          opacity=".6"
        />
      ))}

      {/* Train undercarriage */}
      <path
        d="M94 167 H394 L419 187 Q425 193 408 199 H113 Q96 198 94 184 Z"
        fill="url(#train-underbody)"
      />

      <path
        d="M113 178 H390"
        stroke="#94A3B8"
        strokeWidth="2"
        strokeOpacity=".6"
      />

      {/* Bogies */}
      <g>
        {[137, 190, 333, 382].map((x) => (
          <g key={x}>
            <rect
              x={x - 17}
              y="181"
              width="34"
              height="13"
              rx="3"
              fill="#1E293B"
              stroke="#64748B"
              strokeWidth="1.5"
            />
            <circle cx={x} cy="198" r="12" fill="#020617" />
            <circle
              cx={x}
              cy="198"
              r="8"
              fill="url(#train-wheel)"
              stroke="#94A3B8"
              strokeWidth="1.5"
            />
            <circle cx={x} cy="198" r="3" fill="#CBD5E1" />
            <circle cx={x} cy="198" r="1" fill="#475569" />
          </g>
        ))}
      </g>

      {/* Main body */}
      <path
        d="M64 168 V111 Q65 78 100 66 Q113 61 140 61 H326 Q369 62 402 100 L443 147 Q456 160 456 174 L454 181 H65 Z"
        fill="url(#train-body)"
        stroke="#94A3B8"
        strokeWidth="1.5"
      />

      {/* Lower body side panel */}
      <path
        d="M67 151 H436 Q450 160 454 174 L453 181 H65 Z"
        fill="#CBD5E1"
      />

      {/* Gold signature stripe */}
      <path
        d="M66 153 H435 Q447 162 451 170 H66 Z"
        fill="url(#train-gold)"
      />
      <path
        d="M67 152 H433"
        stroke="#FFF7D6"
        strokeWidth="1.2"
        strokeOpacity=".8"
      />

      {/* Front nose */}
      <path
        d="M326 62 Q367 64 402 101 L443 147 Q456 160 456 174 L453 181 H397 L388 145 Q379 117 350 100 L326 89 Z"
        fill="url(#train-front)"
        stroke="#94A3B8"
        strokeWidth="1"
      />

      {/* Windshield */}
      <path
        d="M332 76 Q362 78 388 109 L414 139 H378 Q371 118 345 104 L332 99 Z"
        fill="url(#train-glass)"
        stroke="#64748B"
        strokeWidth="2"
      />

      {/* Windshield reflections */}
      <path
        d="M341 81 Q362 84 378 104 L386 115 H378 Q363 94 345 91 Z"
        fill="#E0F2FE"
        fillOpacity=".3"
      />
      <path
        d="M357 88 L384 117"
        stroke="#FFFFFF"
        strokeWidth="1.5"
        strokeOpacity=".25"
      />

      {/* Passenger windows */}
      <path
        d="M105 88 Q111 77 130 77 H337 Q350 78 365 91 L377 108 H105 Z"
        fill="url(#train-glass)"
      />

      <g clipPath="url(#train-window-clip)">
        {[130, 176, 222, 268, 314].map((x) => (
          <g key={x}>
            <rect
              x={x}
              y="78"
              width="37"
              height="33"
              rx="4"
              fill="#0F172A"
              stroke="#64748B"
              strokeWidth="1"
            />
            <path
              d={`M${x + 5} 81 H${x + 10} L${x + 4} 105 H${x - 1} Z`}
              fill="#E0F2FE"
              fillOpacity=".13"
            />
          </g>
        ))}

        <path
          d="M100 78 H370"
          stroke="#E2E8F0"
          strokeWidth="2"
          strokeOpacity=".3"
        />
      </g>

      {/* Roof highlight */}
      <path
        d="M107 66 Q124 62 146 62 H324 Q359 63 386 91"
        stroke="#FFFFFF"
        strokeWidth="2"
        strokeLinecap="round"
        strokeOpacity=".9"
      />

      {/* Side body reflection */}
      <path
        d="M82 121 H332 Q358 123 375 140 H83 Z"
        fill="url(#train-reflection)"
        opacity=".5"
      />

      {/* Door */}
      <path
        d="M91 119 V151 M123 119 V151"
        stroke="#94A3B8"
        strokeWidth="1.5"
        strokeOpacity=".75"
      />
      <rect
        x="94"
        y="123"
        width="26"
        height="26"
        rx="3"
        stroke="#94A3B8"
        strokeWidth="1"
        fill="#E2E8F0"
        fillOpacity=".3"
      />
      <path
        d="M107 126 V146"
        stroke="#64748B"
        strokeWidth="1"
      />

      {/* Body panel details */}
      <path
        d="M143 163 H265"
        stroke="#64748B"
        strokeWidth="1"
        strokeOpacity=".55"
      />
      <path
        d="M278 163 H303"
        stroke="#64748B"
        strokeWidth="1"
        strokeOpacity=".55"
      />

      {/* Headlight glow */}
      <ellipse
        cx="435"
        cy="161"
        rx="28"
        ry="20"
        fill="url(#train-light)"
        filter="url(#train-glow)"
      />

      {/* Headlights */}
      <path
        d="M435 153 Q445 157 446 165 L435 165 Z"
        fill="#FBBF24"
      />
      <path
        d="M435 153 Q440 157 440 162"
        stroke="#FFF7D6"
        strokeWidth="2"
        strokeLinecap="round"
      />

      <ellipse
        cx="447"
        cy="174"
        rx="4"
        ry="2.5"
        fill="#F8FAFC"
      />

      {/* Front bumper */}
      <path
        d="M402 181 H452 L447 188 H408 Z"
        fill="#475569"
      />
      <path
        d="M413 184 H442"
        stroke="#CBD5E1"
        strokeWidth="1"
        strokeLinecap="round"
      />

      {/* Decorative speed lines */}
      <g
        stroke="#FBBF24"
        strokeWidth="2"
        strokeLinecap="round"
        opacity=".5"
      >
        <path d="M39 112 H65" />
        <path d="M27 124 H56" />
        <path d="M45 136 H62" />
      </g>
    </svg>
  );
}
