import { Suspense } from "react";
import { CompanyForm, PasswordForm } from "@/components/forms/entity-forms";
import { PageHeader, PageSkeleton, Panel } from "@/components/ui/page";
import { requireOwner } from "@/lib/auth";

export const metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SettingsContent />
    </Suspense>
  );
}

async function SettingsContent() {
  const { profile } = await requireOwner();
  return (
    <>
      <PageHeader title="Settings" description="Company defaults used for times, distance review, and meter confidence." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel className="p-5">
          <CompanyForm
            name={profile.companyName}
            timezone={profile.timezone}
            suspiciousKm={profile.suspiciousKm}
            threshold={profile.ocrConfidenceThreshold}
          />
        </Panel>
        <Panel className="p-5">
          <h2 className="mb-4 text-sm font-medium">Owner password</h2>
          <PasswordForm mode="owner" />
        </Panel>
      </div>
    </>
  );
}
