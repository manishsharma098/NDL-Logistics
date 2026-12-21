"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Eye, EyeOff, Truck } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { signInDriver, signInOwner } from "@/lib/actions/auth";
import { driverLoginSchema, ownerLoginSchema } from "@/lib/validations";
import { Alert } from "@/components/ui/field";
import { cn } from "@/lib/utils";

const fieldClass =
  "h-14 w-full rounded-2xl border border-white/10 bg-white/6 px-4 text-base text-white outline-none placeholder:text-white/35 focus:border-[#3ddc84] focus:ring-4 focus:ring-[#3ddc84]/15";

export function LoginForm({ nextPath, notice }: { nextPath?: string; notice?: string }) {
  const [role, setRole] = useState<"owner" | "driver">("owner");

  return (
    <div>
      <div className="grid h-14 grid-cols-2 rounded-full bg-black/40 p-1">
        {(["owner", "driver"] as const).map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setRole(item)}
            className={cn(
              "rounded-full text-base font-medium",
              role === item ? "bg-white text-[#14211b]" : "text-white/70",
            )}
          >
            {item === "owner" ? "Owner" : "Driver"}
          </button>
        ))}
      </div>
      {notice ? (
        <div className="mt-5">
          <Alert>{notice}</Alert>
        </div>
      ) : null}
      {role === "owner" ? <OwnerFields nextPath={nextPath} /> : <DriverFields nextPath={nextPath} />}
    </div>
  );
}

function OwnerFields({ nextPath }: { nextPath?: string }) {
  const [error, setError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [pending, startTransition] = useTransition();
  const form = useForm({
    resolver: zodResolver(ownerLoginSchema),
    defaultValues: { email: "", password: "", next: nextPath },
  });

  return (
    <form
      className="mt-7 space-y-5"
      onSubmit={form.handleSubmit((values) => {
        setError(null);
        startTransition(async () => {
          const result = await signInOwner(values);
          if (result && !result.ok) setError(result.error);
        });
      })}
    >
      {error ? <Alert>{error}</Alert> : null}
      <label className="block">
        <span className="mb-2 block text-sm font-medium text-white/80">Email</span>
        <input type="email" autoComplete="username" className={fieldClass} {...form.register("email")} />
        {form.formState.errors.email?.message ? (
          <span className="mt-2 block text-sm text-[#ffb4ae]">{form.formState.errors.email.message}</span>
        ) : null}
      </label>
      <label className="block">
        <span className="mb-2 block text-sm font-medium text-white/80">Password</span>
        <span className="relative block">
          <input
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            className={`${fieldClass} pr-14`}
            {...form.register("password")}
          />
          <button
            type="button"
            className="absolute top-1/2 right-4 -translate-y-1/2 text-white/60"
            onClick={() => setShowPassword((value) => !value)}
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
          </button>
        </span>
        {form.formState.errors.password?.message ? (
          <span className="mt-2 block text-sm text-[#ffb4ae]">{form.formState.errors.password.message}</span>
        ) : null}
      </label>
      <button
        type="submit"
        disabled={pending}
        className="flex h-14 w-full items-center justify-center gap-2 rounded-full bg-[#3ddc84] text-base font-semibold text-[#102117] disabled:opacity-70"
      >
        <Truck className="size-5" />
        {pending ? "Signing in…" : "Sign in"}
      </button>
      <Link href="/forgot-password" className="block text-center text-sm text-white/60">
        Forgot password
      </Link>
    </form>
  );
}

function DriverFields({ nextPath }: { nextPath?: string }) {
  const [error, setError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [pending, startTransition] = useTransition();
  const form = useForm({
    resolver: zodResolver(driverLoginSchema),
    defaultValues: { phone: "", password: "", next: nextPath },
  });

  return (
    <form
      className="mt-7 space-y-5"
      onSubmit={form.handleSubmit((values) => {
        setError(null);
        startTransition(async () => {
          const result = await signInDriver(values);
          if (result && !result.ok) setError(result.error);
        });
      })}
    >
      {error ? <Alert>{error}</Alert> : null}
      <label className="block">
        <span className="mb-2 block text-sm font-medium text-white/80">Mobile number</span>
        <input
          inputMode="numeric"
          autoComplete="tel"
          placeholder="9876543210"
          className={fieldClass}
          {...form.register("phone")}
        />
        {form.formState.errors.phone?.message ? (
          <span className="mt-2 block text-sm text-[#ffb4ae]">{form.formState.errors.phone.message}</span>
        ) : null}
      </label>
      <label className="block">
        <span className="mb-2 block text-sm font-medium text-white/80">Password</span>
        <span className="relative block">
          <input
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            className={`${fieldClass} pr-14`}
            {...form.register("password")}
          />
          <button
            type="button"
            className="absolute top-1/2 right-4 -translate-y-1/2 text-white/60"
            onClick={() => setShowPassword((value) => !value)}
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
          </button>
        </span>
        {form.formState.errors.password?.message ? (
          <span className="mt-2 block text-sm text-[#ffb4ae]">{form.formState.errors.password.message}</span>
        ) : null}
      </label>
      <p className="text-sm leading-6 text-white/55">Use the password your fleet owner gave you.</p>
      <button
        type="submit"
        disabled={pending}
        className="flex h-14 w-full items-center justify-center gap-2 rounded-full bg-[#3ddc84] text-base font-semibold text-[#102117] disabled:opacity-70"
      >
        <Truck className="size-5" />
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
