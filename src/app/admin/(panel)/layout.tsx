import { BackofficeShell } from "@/components/layout/backoffice-shell";
import { requirePageRole } from "@/lib/auth/guard";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePageRole("ADMIN", "/admin/login");
  return (
    <BackofficeShell panel="admin" user={{ name: user.name, email: user.email, role: user.role }}>
      {children}
    </BackofficeShell>
  );
}
