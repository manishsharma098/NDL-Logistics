export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-dvh overflow-hidden bg-[#101412] text-white">
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            "radial-gradient(circle at 12% 18%, rgba(61,220,132,0.16), transparent 26%), radial-gradient(circle at 88% 80%, rgba(61,220,132,0.08), transparent 24%), linear-gradient(rgba(255,255,255,0.045) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.045) 1px, transparent 1px)",
          backgroundSize: "auto, auto, 88px 88px, 88px 88px",
        }}
      />
      <div className="relative z-10">{children}</div>
    </div>
  );
}
