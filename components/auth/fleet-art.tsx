export function FleetArt() {
  return (
    <div className="relative">
      <svg viewBox="0 0 640 280" className="h-36 w-full drop-shadow-[0_30px_40px_rgba(0,0,0,0.45)] sm:h-auto" aria-hidden>
        <ellipse cx="330" cy="246" rx="210" ry="16" fill="rgba(0,0,0,0.45)" />
        <path d="M78 168h286c18 0 28-10 36-28l38-62c6-10 16-16 28-16h86c16 0 28 12 30 28l8 46c2 14-8 26-22 26H78c-14 0-22-10-22-24v6c0 14 8 24 22 24Z" fill="#f4f7f5" />
        <path d="M392 78h42l34 54H392V78Z" fill="#d7e4dc" />
        <rect x="118" y="96" width="92" height="58" rx="8" fill="#1b2420" />
        <rect x="222" y="96" width="78" height="58" rx="8" fill="#24302b" />
        <rect x="312" y="104" width="52" height="42" rx="6" fill="#2c3b34" />
        <circle cx="168" cy="214" r="34" fill="#1a1a1a" />
        <circle cx="168" cy="214" r="16" fill="#cfd8d3" />
        <circle cx="430" cy="214" r="34" fill="#1a1a1a" />
        <circle cx="430" cy="214" r="16" fill="#cfd8d3" />
        <rect x="96" y="176" width="64" height="10" rx="5" fill="#111111" />
      </svg>
      <div className="mt-6 flex items-center gap-3">
        <span className="h-1.5 w-16 rounded-full bg-[#e51e31]" />
        <span className="h-1.5 w-8 rounded-full bg-white/25" />
      </div>
    </div>
  );
}
