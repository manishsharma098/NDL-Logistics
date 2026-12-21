import { Suspense } from "react";
import { ResetForm } from "@/components/forms/reset-forms";
import { getSessionContext } from "@/lib/auth";

export const metadata = { title: "Choose a password" };

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
      <ResetContent />
    </Suspense>
  );
}

async function ResetContent() {
  const session = await getSessionContext();
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <h1 className="mb-4 text-3xl font-semibold tracking-tight">Choose a new password</h1>
        {session?.user ? (
          <ResetForm />
        ) : (
          <p className="rounded-3xl border border-white/10 bg-white p-6 text-sm text-[#3d4742]">
            Open the reset link from your email again.
          </p>
        )}
      </div>
    </main>
  );
}
