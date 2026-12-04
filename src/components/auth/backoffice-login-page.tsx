import { Logo } from "@/components/layout/logo";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { BackofficeLoginForm } from "@/components/auth/auth-forms";

export function BackofficeLoginPage({ panel, notice }: { panel: "staff" | "admin"; notice?: string }) {
  return (
    <main id="main" className="bg-muted/40 flex min-h-dvh items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center justify-between">
          <Logo suffix={panel === "admin" ? "Admin" : "Staff"} />
          <ThemeToggle className="size-8" />
        </div>
        <div className="border-border bg-card rounded-2xl border p-6 shadow-sm">
          <h1 className="mb-1 text-lg font-semibold">{panel === "admin" ? "Admin sign in" : "Staff sign in"}</h1>
          <p className="text-muted-foreground mb-5 text-sm">
            {panel === "admin"
              ? "Manage users, staff, elections and settings."
              : "Review campaigns waiting for approval."}
          </p>
          <BackofficeLoginForm panel={panel} notice={notice} />
        </div>
      </div>
    </main>
  );
}
