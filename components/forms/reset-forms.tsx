"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { requestOwnerReset, updatePassword } from "@/lib/actions/auth";
import { forgotSchema, resetSchema } from "@/lib/validations";
import { Alert, Field, Input } from "@/components/ui/field";
import { Button } from "@/components/ui/button";

export function ForgotForm() {
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const form = useForm({ resolver: zodResolver(forgotSchema), defaultValues: { email: "" } });
  return (
    <form
      className="space-y-4 rounded-xl border border-border bg-card p-5 text-foreground"
      onSubmit={form.handleSubmit((values) => {
        setError(null);
        startTransition(async () => {
          const result = await requestOwnerReset(values);
          if (!result.ok) setError(result.error);
          else setMessage(result.message ?? "Check your email.");
        });
      })}
    >
      {error ? <Alert>{error}</Alert> : null}
      {message ? <Alert tone="success">{message}</Alert> : null}
      <Field label="Owner email" error={form.formState.errors.email?.message}>
        <Input type="email" autoComplete="username" {...form.register("email")} />
      </Field>
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Sending…" : "Send reset link"}
      </Button>
    </form>
  );
}

export function ResetForm() {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const form = useForm({ resolver: zodResolver(resetSchema), defaultValues: { password: "" } });
  return (
    <form
      className="space-y-4 rounded-xl border border-border bg-card p-5 text-foreground"
      onSubmit={form.handleSubmit((values) => {
        setError(null);
        startTransition(async () => {
          const result = await updatePassword(values);
          if (result && !result.ok) setError(result.error);
        });
      })}
    >
      {error ? <Alert>{error}</Alert> : null}
      <Field label="New password" error={form.formState.errors.password?.message}>
        <Input type="password" autoComplete="new-password" {...form.register("password")} />
      </Field>
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Saving…" : "Save password"}
      </Button>
    </form>
  );
}
