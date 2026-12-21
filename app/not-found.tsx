import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-full max-w-md flex-col justify-center px-6 py-16">
      <p className="text-sm font-medium text-primary">NDL Logistics</p>
      <h1 className="mt-3 text-xl font-semibold">This page is not available</h1>
      <p className="mt-2 text-sm text-muted-foreground">The link may be old, or you may not have access to it.</p>
      <Link href="/" className="mt-6 text-sm font-medium text-primary">
        Go to sign in
      </Link>
    </main>
  );
}
