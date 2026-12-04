import { SiteHeader } from "@/components/layout/site-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { SmoothScroll } from "@/components/animation/smooth-scroll";
import { PageTransition } from "@/components/animation/page-transition";
import { SkipLink } from "@/components/layout/skip-link";
import { getCreatorUser } from "@/lib/auth/session";

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const user = await getCreatorUser();
  return (
    <>
      <SkipLink />
      <SmoothScroll />
      <SiteHeader user={user ? { name: user.name } : null} />
      <main id="main" className="flex flex-1 flex-col">
        <PageTransition>{children}</PageTransition>
      </main>
      <SiteFooter />
    </>
  );
}
