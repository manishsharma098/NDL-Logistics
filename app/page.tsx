import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSessionContext } from "@/lib/auth";

export default function HomePage() {
  return (
    <Suspense fallback={<p className="p-8 text-sm text-muted-foreground">Loading…</p>}>
      <HomeGate />
    </Suspense>
  );
}

async function HomeGate() {
  const session = await getSessionContext();
  if (session?.profile?.status === "active") {
    redirect(session.profile.role === "owner" ? "/owner/dashboard" : "/driver/dashboard");
  } else {
    redirect("/login");
  }
  return null;
}
