import { cn } from "@/lib/utils";

export function Input(props: React.ComponentProps<"input">) {
  return (
    <input
      {...props}
      className={cn(
        "h-11 w-full rounded-lg border border-border bg-card px-3 text-foreground outline-none placeholder:text-muted-foreground focus:border-[#e51e31] focus:ring-2 focus:ring-[#e51e31]/20",
        props.className,
      )}
    />
  );
}

export function Textarea(props: React.ComponentProps<"textarea">) {
  return (
    <textarea
      {...props}
      className={cn(
        "min-h-24 w-full rounded-lg border border-border bg-card px-3 py-2 text-foreground outline-none placeholder:text-muted-foreground focus:border-[#e51e31] focus:ring-2 focus:ring-[#e51e31]/20",
        props.className,
      )}
    />
  );
}

export function Select(props: React.ComponentProps<"select">) {
  return (
    <select
      {...props}
      className={cn(
        "h-11 w-full rounded-lg border border-border bg-card px-3 text-foreground outline-none focus:border-[#e51e31] focus:ring-2 focus:ring-[#e51e31]/20",
        props.className,
      )}
    />
  );
}

export function Label({ className, ...props }: React.ComponentProps<"label">) {
  return <label className={cn("mb-1.5 block text-sm font-medium text-foreground", className)} {...props} />;
}

export function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <Label>{label}</Label>
      {children}
      {error ? <p className="mt-1 text-sm text-destructive">{error}</p> : null}
    </div>
  );
}

export function Alert({
  tone = "error",
  children,
}: {
  tone?: "error" | "success" | "warning";
  children: React.ReactNode;
}) {
  const styles = {
    error: "border-[#e51e31]/30 bg-transparent text-[#e51e31]",
    success: "border-border bg-transparent text-foreground",
    warning: "border-[#e51e31]/30 bg-transparent text-[#e51e31]",
  };
  return <div className={cn("rounded-lg border px-3 py-2 text-sm", styles[tone])}>{children}</div>;
}
