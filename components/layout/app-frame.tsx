import { signOut } from "@/lib/actions/auth";
import { MobileNav } from "@/components/layout/mobile-nav";
import { PageTransition } from "@/components/layout/page-transition";
import { SidebarNav, type NavItem } from "@/components/layout/sidebar-nav";

export function AppFrame({
  title,
  subtitle,
  items,
  children,
}: {
  title: string;
  subtitle: string;
  items: NavItem[];
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-background">
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col border-r border-border bg-background md:flex">
        <div className="px-6 py-5">
          <p className="text-sm font-semibold tracking-tight">NDL Logistics</p>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">{title}</p>
        </div>
        <SidebarNav items={items} />
        <div className="mt-auto border-t border-border p-3">
          <p className="truncate px-2 text-sm font-medium">{subtitle}</p>
          <form action={signOut}>
            <button className="mt-1 w-full rounded-lg px-2 py-2 text-left text-sm text-muted-foreground hover:bg-muted">
              Sign out
            </button>
          </form>
        </div>
      </aside>
      <div className="md:pl-60">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border bg-background/95 px-4 backdrop-blur md:hidden">
          <MobileNav title="NDL Logistics">
            <SidebarNav items={items} />
            <form action={signOut} className="px-3 pt-4">
              <button className="h-10 w-full rounded-lg border border-border text-sm">Sign out</button>
            </form>
          </MobileNav>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">NDL Logistics</p>
            <p className="truncate text-xs text-muted-foreground">{subtitle}</p>
          </div>
        </header>
        <main className="px-4 py-6 md:px-8 md:py-8">
          <div className="mx-auto w-full max-w-6xl">
            <PageTransition>{children}</PageTransition>
          </div>
        </main>
      </div>
    </div>
  );
}
