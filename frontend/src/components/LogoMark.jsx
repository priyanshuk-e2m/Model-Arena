import { useMemo } from "react";

export default function LogoMark({ className = "brand-logo" }) {
  const rays = useMemo(() => {
    const count = 24;
    const cx = 26;
    const cy = 26;
    const rInner = 10.4;
    const rOuter = 22.6;
    return Array.from({ length: count }, (_, i) => {
      const angle = -Math.PI / 2 + (i * Math.PI * 2) / count;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      return {
        x1: (cx + rInner * cos).toFixed(2),
        y1: (cy + rInner * sin).toFixed(2),
        x2: (cx + rOuter * cos).toFixed(2),
        y2: (cy + rOuter * sin).toFixed(2),
      };
    });
  }, []);

  return (
    <svg
      className={className}
      viewBox="0 0 52 52"
      fill="none"
      aria-hidden="true"
    >
      <g className="rays" stroke="#f4f4f4" strokeWidth="1.4" strokeLinecap="round">
        {rays.map((ray, idx) => (
          <line key={idx} x1={ray.x1} y1={ray.y1} x2={ray.x2} y2={ray.y2} />
        ))}
      </g>
      <circle cx="26" cy="26" r="7.4" fill="#fbfbfb" />
    </svg>
  );
}
