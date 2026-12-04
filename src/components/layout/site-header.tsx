"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { motion, useMotionValueEvent, useScroll } from "framer-motion";
import { Menu } from "lucide-react";
import { Logo } from "@/components/layout/logo";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/seats", label: "Find your seat" },
  { href: "/elections", label: "Polls" },
  { href: "/about", label: "How it works" },
];

export function SiteHeader({ user }: { user: { name: string } | null }) {
  const pathname = usePathname();
  const { scrollY } = useScroll();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  useMotionValueEvent(scrollY, "change", (y) => setScrolled(y > 12));

  const cta = user ? { href: "/dashboard", label: "My polls" } : { href: "/register", label: "Start a poll" };

  return (
    <motion.header
      className={cn(
        "sticky top-0 z-40 w-full transition-[background-color,border-color,backdrop-filter] duration-300",
        scrolled ? "border-border/70 bg-background/75 border-b backdrop-blur-xl" : "border-b border-transparent",
      )}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-4 sm:px-6">
        <Logo />
        <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
          {NAV.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors",
                  active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {active ? (
                  <motion.span
                    layoutId="nav-pill"
                    className="bg-secondary absolute inset-0 -z-10 rounded-full"
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  />
                ) : null}
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <ThemeToggle />
          {!user ? (
            <Link
              href="/login"
              className={cn(buttonVariants({ variant: "ghost" }), "hidden h-9 rounded-full px-4 sm:inline-flex")}
            >
              Sign in
            </Link>
          ) : null}
          <Link
            href={cta.href}
            className={cn(
              buttonVariants(),
              "hidden h-9 rounded-full px-4 shadow-[0_6px_20px_-6px_var(--primary)] transition-transform hover:-translate-y-0.5 active:translate-y-0 sm:inline-flex",
            )}
          >
            {cta.label}
          </Link>
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger
              className="border-border inline-flex size-9 items-center justify-center rounded-full border md:hidden"
              aria-label="Open menu"
            >
              <Menu className="size-4" />
            </SheetTrigger>
            <SheetContent side="right" className="w-72">
              <SheetTitle className="sr-only">Menu</SheetTitle>
              <nav aria-label="Mobile" className="mt-10 flex flex-col gap-1 px-4">
                {[...NAV, ...(user ? [] : [{ href: "/login", label: "Sign in" }]), cta].map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className="font-display hover:bg-secondary rounded-lg px-3 py-3 text-2xl font-bold"
                  >
                    {item.label}
                  </Link>
                ))}
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </motion.header>
  );
}
