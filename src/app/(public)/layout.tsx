import { SiteHeader } from "@/components/layout/site-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { SmoothScroll } from "@/components/animation/smooth-scroll";
import { PageTransition } from "@/components/animation/page-transition";
import { SkipLink } from "@/components/layout/skip-link";
import { getCreatorUser } from "@/lib/auth/session";
import { getSettings } from "@/lib/settings";

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const [user, { announcement }] = await Promise.all([getCreatorUser(), getSettings()]);
  return (
    <>
      <SkipLink />
      {announcement ? (
        <div role="note" className="bg-ink px-4 py-2 text-center text-sm font-medium text-white">
          {announcement}
        </div>
      ) : null}
      <SmoothScroll />
      <SiteHeader user={user ? { name: user.name } : null} />
      <main id="main" className="flex flex-1 flex-col">
        <PageTransition>{children}</PageTransition>
      </main>
      <SiteFooter />
    </>
  );
}
