"use client";

import { useState, useTransition } from "react";
import { setDriverStatus } from "@/lib/actions/drivers";
import { Alert } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import type { AccountStatus } from "@/types/domain";

export function DriverStatusButton({ id, status }: { id: string; status: AccountStatus }) {
  const next = status === "active" ? "inactive" : "active";
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div>
      {error ? (
        <div className="mb-3">
          <Alert>{error}</Alert>
        </div>
      ) : null}
      <Button
        type="button"
        variant={next === "inactive" ? "outline" : "default"}
        disabled={pending}
        onClick={() => {
          setError(null);
          startTransition(async () => {
            const result = await setDriverStatus({ id, status: next });
            if (!result.ok) setError(result.error);
          });
        }}
      >
        {pending ? "Saving…" : next === "inactive" ? "Deactivate driver" : "Activate driver"}
      </Button>
    </div>
  );
}
