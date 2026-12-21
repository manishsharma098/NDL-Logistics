import { Suspense } from "react";
import { AppFrame } from "@/components/layout/app-frame";
import { ownerNav } from "@/components/layout/sidebar-nav";
import { requireOwner } from "@/lib/auth";

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <OwnerLayout>{children}</OwnerLayout>
    </Suspense>
  );
}

async function OwnerLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await requireOwner();
  return (
    <AppFrame title={profile.companyName} subtitle={profile.fullName} items={ownerNav}>
      {children}
    </AppFrame>
  );
}
