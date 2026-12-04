"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { motion } from "framer-motion";
import {
  BarChart3,
  ClipboardCheck,
  FileClock,
  LogOut,
  Mail,
  Map as MapIcon,
  Menu,
  Settings,
  ShieldCheck,
  Users,
  Vote,
} from "lucide-react";
import { Logo } from "@/components/layout/logo";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { api } from "@/lib/api-client";
import { cn, initials } from "@/lib/utils";

type Panel = "staff" | "admin";

const NAV: Record<Panel, { href: string; label: string; icon: React.ComponentType<{ className?: string }> }[]> = {
  staff: [{ href: "/staff/queue", label: "Review queue", icon: ClipboardCheck }],
  admin: [
    { href: "/admin", label: "Overview", icon: BarChart3 },
    { href: "/admin/queue", label: "Review queue", icon: ClipboardCheck },
    { href: "/admin/elections", label: "Elections", icon: Vote },
    { href: "/admin/states", label: "States & freeze", icon: MapIcon },
    { href: "/admin/users", label: "Users", icon: Users },
    { href: "/admin/staff", label: "Staff", icon: ShieldCheck },
    { href: "/admin/audit", label: "Audit log", icon: FileClock },
    { href: "/admin/email-templates", label: "Email templates", icon: Mail },
    { href: "/admin/settings", label: "Settings", icon: Settings },
  ],
};

function NavList({ panel, onNavigate }: { panel: Panel; onNavigate?: () => void }) {
  const pathname = usePathname();
  const root = `/${panel}`;
  return (
    <nav aria-label={`${panel} navigation`} className="flex flex-col gap-0.5">
      {NAV[panel].map(({ href, label, icon: Icon }) => {
        const active = href === root ? pathname === root : pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors",
              active ? "text-sidebar-accent-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {active ? (
              <motion.span
                layoutId={`${panel}-nav-active`}
                className="bg-sidebar-accent absolute inset-0 -z-10 rounded-md"
                transition={{ type: "spring", stiffness: 500, damping: 40 }}
              />
            ) : null}
            <Icon className="size-4" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

export function BackofficeShell({
  panel,
  user,
  children,
}: {
  panel: Panel;
  user: { name: string; email: string; role: string };
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  async function logout() {
    await api("/api/backoffice/logout", { method: "POST" }).catch(() => undefined);
    router.push(`/${panel}/login`);
    router.refresh();
  }

  const sidebar = (
    <div className="flex h-full flex-col gap-6 p-4">
      <Logo href={`/${panel}`} suffix={panel === "admin" ? "Admin" : "Staff"} />
      <NavList panel={panel} onNavigate={() => setOpen(false)} />
      <div className="border-sidebar-border mt-auto flex items-center gap-2.5 rounded-lg border p-2.5">
        <span className="bg-primary text-primary-foreground flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-bold">
          {initials(user.name)}
        </span>
        <div className="min-w-0 flex-1 text-xs">
          <p className="truncate font-semibold">{user.name}</p>
          <p className="text-muted-foreground truncate">{user.email}</p>
        </div>
        <button
          type="button"
          onClick={logout}
          aria-label="Sign out"
          className="text-muted-foreground hover:bg-sidebar-accent hover:text-foreground rounded-md p-1.5"
        >
          <LogOut className="size-4" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-dvh">
      <aside className="border-sidebar-border bg-sidebar sticky top-0 hidden h-dvh w-60 shrink-0 border-r lg:block">
        {sidebar}
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="border-border bg-background/85 sticky top-0 z-30 flex h-14 items-center gap-3 border-b px-4 backdrop-blur lg:px-6">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger
              aria-label="Open navigation"
              className="border-border inline-flex size-8 items-center justify-center rounded-md border lg:hidden"
            >
              <Menu className="size-4" />
            </SheetTrigger>
            <SheetContent side="left" className="bg-sidebar w-64 p-0">
              <SheetTitle className="sr-only">Navigation</SheetTitle>
              {sidebar}
            </SheetContent>
          </Sheet>
          <p className="text-muted-foreground text-sm">
            Signed in as <span className="text-foreground font-medium">{user.role.toLowerCase()}</span>
          </p>
          <ThemeToggle className="ml-auto size-8" />
        </header>
        <main id="main" className="flex-1 px-4 py-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
