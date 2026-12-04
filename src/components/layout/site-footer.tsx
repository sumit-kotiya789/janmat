import Link from "next/link";
import { Logo } from "@/components/layout/logo";
import { DISCLAIMER, SITE_NAME } from "@/lib/constants";

export function SiteFooter() {
  return (
    <footer className="border-border/70 mt-24 border-t">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
        <div className="max-w-sm space-y-3">
          <Logo />
          <p className="text-muted-foreground text-sm">{DISCLAIMER}</p>
        </div>
        <nav aria-label="Voters" className="space-y-2 text-sm">
          <p className="font-semibold">Voters</p>
          <Link className="text-muted-foreground hover:text-foreground block" href="/seats">
            Find your seat
          </Link>
          <Link className="text-muted-foreground hover:text-foreground block" href="/elections">
            Browse polls
          </Link>
          <Link className="text-muted-foreground hover:text-foreground block" href="/about">
            How voting works
          </Link>
        </nav>
        <nav aria-label="Organisers" className="space-y-2 text-sm">
          <p className="font-semibold">Organisers</p>
          <Link className="text-muted-foreground hover:text-foreground block" href="/register">
            Start a poll for your seat
          </Link>
          <Link className="text-muted-foreground hover:text-foreground block" href="/dashboard">
            Your polls
          </Link>
          <Link className="text-muted-foreground hover:text-foreground block" href="/staff/login">
            Staff sign in
          </Link>
        </nav>
      </div>
      <p className="border-border/70 text-muted-foreground border-t py-5 text-center text-xs">
        © {new Date().getFullYear()} {SITE_NAME}. Unofficial public opinion polls, not connected with the Election
        Commission of India.
      </p>
    </footer>
  );
}
