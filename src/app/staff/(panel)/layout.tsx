import { BackofficeShell } from "@/components/layout/backoffice-shell";
import { requirePageRole } from "@/lib/auth/guard";

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePageRole(["STAFF", "ADMIN"], "/staff/login");
  return (
    <BackofficeShell panel="staff" user={{ name: user.name, email: user.email, role: user.role }}>
      {children}
    </BackofficeShell>
  );
}
