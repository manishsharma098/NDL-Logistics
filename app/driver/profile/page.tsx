import { Suspense } from "react";
import { PasswordForm } from "@/components/forms/entity-forms";
import { PageHeader, PageSkeleton, Panel } from "@/components/ui/page";
import { requireDriver } from "@/lib/auth";
import { signedUrlMap } from "@/lib/storage";
import { formatDate, formatPhone } from "@/lib/format";

export const metadata = { title: "Profile" };

export default function ProfilePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ProfileContent />
    </Suspense>
  );
}

async function ProfileContent() {
  const { profile, driver } = await requireDriver();
  const urls = driver.photo_path ? await signedUrlMap("documents", [driver.photo_path]) : new Map();
  const photo = driver.photo_path ? urls.get(driver.photo_path) : null;
  return (
    <>
      <PageHeader title="Profile" description="Ask the owner to change your licence, address, or vehicle." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel className="p-5 text-sm">
          <div className="flex items-center gap-3">
            {photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo} alt="" className="size-14 rounded-full object-cover" />
            ) : (
              <div className="flex size-14 items-center justify-center rounded-full bg-secondary font-medium text-primary">
                {profile.fullName.slice(0, 1)}
              </div>
            )}
            <div>
              <p className="text-base font-medium">{profile.fullName}</p>
              <p className="text-muted-foreground">{formatPhone(profile.phone)}</p>
            </div>
          </div>
          <dl className="mt-5 space-y-3">
            <div>
              <dt className="text-muted-foreground">Address</dt>
              <dd>{driver.address}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Licence</dt>
              <dd>
                {driver.licence_number} · expires {formatDate(driver.licence_expiry)}
              </dd>
            </div>
          </dl>
        </Panel>
        <Panel className="p-5">
          <h2 className="mb-4 text-sm font-medium">Change password</h2>
          <PasswordForm mode="driver" />
        </Panel>
      </div>
    </>
  );
}
