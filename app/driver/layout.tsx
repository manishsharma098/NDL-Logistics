import { Suspense } from "react";
import { AppFrame } from "@/components/layout/app-frame";
import { driverNav } from "@/components/layout/sidebar-nav";
import { requireDriver } from "@/lib/auth";

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <DriverLayout>{children}</DriverLayout>
    </Suspense>
  );
}

async function DriverLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await requireDriver();
  return (
    <AppFrame title="Your trips" subtitle={profile.fullName} items={driverNav}>
      {children}
    </AppFrame>
  );
}
