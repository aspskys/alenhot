import { SITE } from "../site.ts";

export function Wordmark({ size = 24, className = "", title = SITE.name }: { size?: number; className?: string; title?: string }) {
  const width = Math.round(size * 1452 / 360);
  return (
    <span className={`inline-flex items-center ${className}`} aria-label={title} role="img">
      <img src="/wordmark.svg" width={width} height={size} alt="" className="dark:hidden" />
      <img src="/wordmark-dark.svg" width={width} height={size} alt="" className="hidden dark:block" />
    </span>
  );
}

export function SiteIcon({ className }: { className: string }) {
  return <img src="/logo.svg?v=1.2" width={32} height={32} alt="" className={className} />;
}

/** A ring with a dot; spinning, it is the loader. */
export function RingMark({ className = "", spinning = false }: { className?: string; spinning?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <g style={spinning ? { transformOrigin: "12px 12px", animation: "spin-slow 1.1s linear infinite" } : undefined}>
        <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeDasharray="42 15" />
      </g>
      <circle cx="12" cy="12" r="2.6" fill="currentColor" />
    </svg>
  );
}
