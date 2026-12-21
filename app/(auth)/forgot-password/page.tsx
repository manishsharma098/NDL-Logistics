import Link from "next/link";
import { ForgotForm } from "@/components/forms/reset-forms";

export const metadata = { title: "Reset password" };

export default function ForgotPasswordPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <h1 className="mb-4 text-3xl font-semibold tracking-tight">Reset owner password</h1>
        <ForgotForm />
        <Link href="/login" className="mt-4 block text-center text-sm text-white/60">
          Back to sign in
        </Link>
      </div>
    </main>
  );
}
