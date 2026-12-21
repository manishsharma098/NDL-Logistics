"use client";

export default function OwnerError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="rounded-xl border border-border bg-white p-6">
      <h2 className="text-base font-semibold">This page could not be loaded</h2>
      <p className="mt-2 text-sm text-muted-foreground">Refresh and try again. If it continues, sign in once more.</p>
      <button type="button" onClick={reset} className="mt-4 text-sm font-medium text-primary">
        Try again
      </button>
    </div>
  );
}
