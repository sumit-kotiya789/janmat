import { SiteHeader } from "@/components/layout/site-header";
import { SkipLink } from "@/components/layout/skip-link";
import { requirePageRole } from "@/lib/auth/guard";

export default async function CreatorLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePageRole("CREATOR", "/login");
  return (
    <>
      <SkipLink />
      <SiteHeader user={{ name: user.name }} />
      <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 pt-6 pb-20 sm:px-6">
        {children}
      </main>
    </>
  );
}
