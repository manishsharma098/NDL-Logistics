"use client";

export default function DriverError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="rounded-xl border border-border bg-white p-6">
      <h2 className="text-base font-semibold">This page could not be loaded</h2>
      <p className="mt-2 text-sm text-muted-foreground">Check the connection and try again.</p>
      <button type="button" onClick={reset} className="mt-4 text-sm font-medium text-primary">
        Try again
      </button>
    </div>
  );
}
